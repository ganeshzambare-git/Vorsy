import { marketplaceApi } from "@/lib/api/marketplace";
import type { SubmissionBannerState } from "@/components/forms/submission-status";
import type { StagedServiceFile } from "@/lib/validation/services";
import { useAuthStore } from "@/stores/use-auth-store";
import type { ProjectResponse } from "@/types/marketplace";

async function computeSha256(file: File): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle || typeof file.arrayBuffer !== "function") {
    return null;
  }
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export interface ServiceProjectSubmitParams {
  categorySlug: string;
  redirectNextPath: string;
  title: string;
  serviceMode: "onsite" | "remote" | "hybrid";
  description: string;
  scopeOfWork: string;
  additionalRequirements: string;
  requiredSkills: string[];
  budget?: {
    budgetMinMinor: number;
    budgetMaxMinor: number;
    currencyCode: string;
  };
  address: {
    addressLine: string;
    city: string;
    state: string;
    pinCode: string;
    countryCode?: string;
  };
  files: StagedServiceFile[];
  onFilesUpdate: (updater: (prev: StagedServiceFile[]) => StagedServiceFile[]) => void;
}

export async function submitServiceVerticalProject(
  params: ServiceProjectSubmitParams,
): Promise<SubmissionBannerState> {
  const user = useAuthStore.getState().user;
  if (!user) {
    return {
      kind: "blocked",
      message:
        "Sign in with a verified Client account to upload files to private quarantine and submit your project for admin review.",
      actionHref: `/login?next=${encodeURIComponent(params.redirectNextPath)}`,
      actionLabel: "Sign In as Client",
    };
  }
  if (user.account_type !== "client") {
    return {
      kind: "blocked",
      message: `Current account role (${user.account_type}) cannot create client project drafts. Switch to a Client account.`,
      actionHref: "/login",
      actionLabel: "Switch Account",
    };
  }

  let categoryId: string | null = null;
  try {
    const categories = await marketplaceApi.listCategories();
    const match = categories.find((cat) => cat.slug === params.categorySlug && cat.is_active);
    categoryId = match?.id ?? null;
  } catch (err) {
    return {
      kind: "error",
      message:
        err instanceof Error
          ? err.message
          : "Unable to query marketplace categories from backend.",
    };
  }

  if (!categoryId) {
    return {
      kind: "blocked",
      message: `Backend dependency: service category '${params.categorySlug}' is not active in /api/v1/categories, and vertical-specific brief columns require backend schema provisioning.`,
    };
  }

  let draft: ProjectResponse;
  try {
    draft = await marketplaceApi.createProjectDraft({
      title: params.title,
      category_id: categoryId,
      service_mode: params.serviceMode,
      description: params.description,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to initialize project draft.";
    if (message.toLowerCase().includes("client profile")) {
      return {
        kind: "blocked",
        message,
        actionHref: "/client/profile",
        actionLabel: "Complete Client Profile",
      };
    }
    return { kind: "error", message };
  }

  // Persist wizard Steps 2, 3, 4, and 5 against existing backend project APIs.
  let version = draft.version;
  try {
    const step2 = await marketplaceApi.patchProjectStep(draft.id, 2, {
      description: params.description,
      scope_of_work: params.scopeOfWork,
      expected_version: version,
    });
    version = step2.version;

    const step3 = await marketplaceApi.patchProjectStep(draft.id, 3, {
      country_code: params.address.countryCode ?? "IN",
      address_line: params.address.addressLine,
      city: params.address.city,
      region_state: params.address.state,
      postal_code: params.address.pinCode,
      location_confirmed: true,
      expected_version: version,
    });
    version = step3.version;

    const step4 = await marketplaceApi.patchProjectStep(draft.id, 4, {
      budget_type: "fixed",
      budget_min_minor: params.budget?.budgetMinMinor ?? 500000,
      budget_max_minor: params.budget?.budgetMaxMinor ?? 2500000,
      currency_code: params.budget?.currencyCode ?? "INR",
      expected_version: version,
    });
    version = step4.version;

    const step5 = await marketplaceApi.patchProjectStep(draft.id, 5, {
      required_skills: params.requiredSkills,
      experience_level: "intermediate",
      additional_requirements: params.additionalRequirements,
      expected_version: version,
    });
    version = step5.version;
  } catch (err) {
    return {
      kind: "error",
      message: err instanceof Error ? err.message : "Failed while saving project specifications.",
    };
  }

  // Upload files via approved presign -> S3 PUT -> complete -> scan status pipeline.
  const uploadedIds: string[] = [];
  for (const item of params.files) {
    params.onFilesUpdate((prev) =>
      prev.map((f) =>
        f.localId === item.localId ? { ...f, status: "uploading", errorMessage: null } : f,
      ),
    );

    try {
      const presign = await marketplaceApi.presignUpload({
        entity_type: "project",
        entity_id: draft.id,
        filename: item.file.name,
        mime_type: item.file.type as "image/jpeg" | "image/png" | "image/webp" | "application/pdf",
        size_bytes: item.file.size,
      });
      await marketplaceApi.uploadBytesToPresignedUrl(presign, item.file);
      const sha256 = await computeSha256(item.file);
      let scanRes = await marketplaceApi.completeUpload(presign.upload_id, sha256);

      // Briefly poll if scanner queued asynchronously.
      let attempts = 0;
      while (
        (scanRes.scan_status === "pending" || scanRes.scan_status === "scanning") &&
        attempts < 3
      ) {
        attempts += 1;
        await new Promise((resolve) => setTimeout(resolve, 600));
        scanRes = await marketplaceApi.getUploadStatus(scanRes.id);
      }

      const terminalStatus =
        scanRes.scan_status === "clean"
          ? "clean"
          : scanRes.scan_status === "infected"
            ? "infected"
            : scanRes.scan_status === "failed"
              ? "failed"
              : "quarantined";

      params.onFilesUpdate((prev) =>
        prev.map((f) =>
          f.localId === item.localId
            ? {
                ...f,
                status: terminalStatus,
                uploadId: scanRes.id,
                scanStatus: scanRes.scan_status,
                errorMessage:
                  terminalStatus === "infected"
                    ? "Rejected by malware scanner."
                    : terminalStatus === "failed"
                      ? "Scan failed (fail-closed)."
                      : null,
              }
            : f,
        ),
      );

      if (scanRes.scan_status !== "clean") {
        return {
          kind: "blocked",
          message: `Attachment "${item.file.name}" is in "${scanRes.scan_status}" status. Only malware-cleared files can be submitted to moderation.`,
        };
      }
      uploadedIds.push(scanRes.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed.";
      params.onFilesUpdate((prev) =>
        prev.map((f) =>
          f.localId === item.localId ? { ...f, status: "error", errorMessage: msg } : f,
        ),
      );
      return {
        kind: "error",
        message: `File upload failed for "${item.file.name}": ${msg}`,
      };
    }
  }

  try {
    const step7 = await marketplaceApi.patchProjectStep(draft.id, 7, {
      attachment_ids: uploadedIds,
      expected_version: version,
    });
    version = step7.version;

    const step8 = await marketplaceApi.patchProjectStep(draft.id, 8, {
      privacy_acknowledged: true,
      terms_acknowledged: true,
      expected_version: version,
    });
    version = step8.version;

    const submitted = await marketplaceApi.submitProject(draft.id, {
      privacy_acknowledged: true,
      terms_acknowledged: true,
      expected_version: version,
    });

    return {
      kind: "success",
      projectRef: submitted.project_ref,
      projectId: submitted.id,
      message:
        "All 5 constraints passed, uploaded files cleared malware scanning, and your brief is now queued for Admin Moderation (`UNDER_REVIEW`).",
    };
  } catch (err) {
    return {
      kind: "error",
      message:
        err instanceof Error
          ? err.message
          : "Project submission was rejected by the backend.",
    };
  }
}
