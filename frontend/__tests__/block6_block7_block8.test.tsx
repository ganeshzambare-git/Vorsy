import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/services/it-solutions",
  useSearchParams: () => new URLSearchParams(),
}));

import { AdminApprovalsView } from "@/components/admin/admin-approvals-view";
import { WatermarkPreview } from "@/components/media/responsive-image";
import { ItPageView } from "@/components/services/it-solutions/it-page-view";
import { marketplaceApi } from "@/lib/api/marketplace";
import {
  addressSchema,
  contactSchema,
  evaluateItForm,
  IT_SOLUTION_CATEGORIES,
  meaningfulDescriptionSchema,
} from "@/lib/validation/services";
import { useAuthStore } from "@/stores/use-auth-store";

describe("Block 6 (IT Solutions), Block 7 (Shared Zod & Admin Console) & Block 8 (Watermark Specs)", () => {
  beforeEach(() => {
    if (typeof Element !== "undefined") {
      Element.prototype.scrollIntoView = vi.fn();
    }
    if (typeof HTMLElement !== "undefined") {
      HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
      HTMLElement.prototype.releasePointerCapture = vi.fn();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
  });

  it("enforces shared Block 7 Zod schemas across contact, address, whitespace description, and IT rules", () => {
    expect(
      contactSchema.safeParse({
        whatsapp: "1234567890",
        phone: "9876543210",
        email: "bad-email",
      }).success,
    ).toBe(false);

    expect(
      addressSchema.safeParse({
        addressLine: "MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        pinCode: "012345",
      }).success,
    ).toBe(false);

    // Reject whitespace-padded text pretending to be 50 characters
    expect(meaningfulDescriptionSchema.safeParse("          ".repeat(10)).success).toBe(false);

    // Remote IT evaluation waives street address and allows blank optional techStack
    const remoteIt = evaluateItForm(
      {
        title: "Customer CRM Portal",
        solutionCategory: "CRM",
        locationMode: "remote",
        remoteRegion: "India + Global",
        description:
          "Build a multi-tenant sales CRM with lead stages, quote approvals, and CSV exports.",
        targetUsers: "Sales team, Managers",
        techStack: "",
        selectedIntegrations: [],
        customIntegrationsNote: "",
        currencyCode: "INR",
        budgetMinMajor: "50000",
        budgetMaxMajor: "150000",
        launchTimeline: "Within 1–3 months",
        address: { addressLine: "", city: "", state: "", pinCode: "" },
        contact: { whatsapp: "9876543210", phone: "9876543210", email: "cto@company.in" },
      },
      [
        {
          localId: "doc-1",
          file: new File(["%PDF-1.4"], "spec.pdf", { type: "application/pdf" }),
          previewUrl: null,
          status: "ready",
          uploadId: null,
          scanStatus: null,
          errorMessage: null,
        },
      ],
    );
    expect(remoteIt.allPassed).toBe(true);

    // Reject invalid negative/inverted budget or missing target users
    const badBudget = evaluateItForm(
      {
        title: "Bad Budget",
        solutionCategory: "Website",
        locationMode: "local",
        remoteRegion: "",
        description:
          "Corporate website redesign with interactive product catalog and inquiry workflows.",
        targetUsers: "",
        techStack: "",
        selectedIntegrations: [],
        customIntegrationsNote: "",
        currencyCode: "INR",
        budgetMinMajor: "90000",
        budgetMaxMajor: "40000",
        launchTimeline: "",
        address: { addressLine: "Indiranagar", city: "Bengaluru", state: "KA", pinCode: "560038" },
        contact: { whatsapp: "9876543210", phone: "9876543210", email: "cto@company.in" },
      },
      [],
    );
    expect(badBudget.allPassed).toBe(false);
    expect(badBudget.fieldErrors.targetUsers).toBeTruthy();
    expect(badBudget.fieldErrors.budgetMaxMajor).toBeTruthy();
    expect(badBudget.fieldErrors.launchTimeline).toBeTruthy();
  });

  it("renders IT Solutions showcases, 7 categories, Remote/Global flow, and submits via backend API", async () => {
    render(<ItPageView />);

    expect(
      screen.getByRole("heading", { name: /Build Smarter Digital Solutions for Your Business/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Vinay Electrical Parts Provider/i)).not.toBeInTheDocument();

    for (const cat of IT_SOLUTION_CATEGORIES) {
      expect(screen.getByLabelText(cat)).toBeInTheDocument();
    }

    // Preselect CRM via showcase CTA button
    const discussButtons = screen.getAllByRole("button", { name: /Discuss This Solution/i });
    fireEvent.click(discussButtons[2]!);
    expect(screen.getByText(/CRM Scope Tip:/i)).toBeInTheDocument();

    // Switch to Remote / Global mode
    fireEvent.click(screen.getByRole("button", { name: /Remote \/ Global/i }));
    expect(screen.getByText(/Remote \/ Global Mode Selected/i)).toBeInTheDocument();

    // Fill remaining IT fields
    fireEvent.change(screen.getByLabelText(/Project Title/i), {
      target: { value: "Enterprise Multi-Branch Sales CRM Platform" },
    });
    fireEvent.change(screen.getByLabelText(/Technical Project Description/i), {
      target: {
        value:
          "Design and deliver a cloud CRM for lead tracking, sales pipeline forecasting, and invoice status sync.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /\+ Customers/i }));
    fireEvent.change(screen.getByLabelText(/WhatsApp Number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Calling Phone Number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "founder@saas.in" },
    });

    fireEvent.click(screen.getByLabelText(/Launch Timeline/i));
    fireEvent.click(await screen.findByRole("option", { name: "Within 1 month" }));

    const wireframeFile = new File(["pngbytes"], "wireframe.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Choose project files/i), {
      target: { files: [wireframeFile] },
    });

    expect(screen.getByText("5/5 Complete")).toBeInTheDocument();
    const submitBtn = screen.getByRole("button", { name: /Submit IT Project for Approval/i });
    expect(submitBtn).not.toBeDisabled();

    // Set authenticated client session and mock API chain
    useAuthStore.getState().setSession({
      access_token: "tok-it",
      csrf_token: "csrf-it",
      user: {
        id: "user-client-it",
        email: "founder@saas.in",
        phone_e164: "+919876543210",
        full_name: "SaaS Founder",
        account_type: "client",
        status: "active",
        mfa_enabled: false,
        mfa_verified: false,
        admin_roles: [],
        permissions: [],
      },
    });

    vi.spyOn(marketplaceApi, "listCategories").mockResolvedValue([
      {
        id: "cat-it-1",
        slug: "it-solutions",
        name: "IT Freelancing & Enterprise Solutions",
        description: null,
        service_mode: "remote",
        is_active: true,
        sort_order: 8,
      },
    ]);
    vi.spyOn(marketplaceApi, "createProjectDraft").mockResolvedValue({
      id: "proj-it-1",
      project_ref: "VRK-2026-00903",
      version: 1,
    } as never);
    const patchSpy = vi
      .spyOn(marketplaceApi, "patchProjectStep")
      .mockImplementation(async (_id, step) => ({
        id: "proj-it-1",
        project_ref: "VRK-2026-00903",
        version: step + 1,
      } as never));
    vi.spyOn(marketplaceApi, "presignUpload").mockResolvedValue({
      upload_id: "upl-it-1",
      storage_bucket: "vorksy-private",
      object_key: "quarantine/proj-it-1/wireframe.png",
      upload_url: "https://s3.example.com/put-it",
      method: "PUT",
      required_headers: { "Content-Type": "image/png" },
      expires_in_seconds: 300,
      scan_status: "pending",
    });
    vi.spyOn(marketplaceApi, "uploadBytesToPresignedUrl").mockResolvedValue();
    vi.spyOn(marketplaceApi, "completeUpload").mockResolvedValue({
      id: "upl-it-1",
      entity_type: "project",
      entity_id: "proj-it-1",
      original_filename: "wireframe.png",
      mime_type: "image/png",
      size_bytes: 8,
      sha256_checksum: "c".repeat(64),
      scan_status: "clean",
      is_downloadable: true,
      width: 1280,
      height: 720,
      scan_details: null,
      scanned_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
    vi.spyOn(marketplaceApi, "submitProject").mockResolvedValue({
      id: "proj-it-1",
      project_ref: "VRK-2026-00903",
      lifecycle_status: "UNDER_REVIEW",
    } as never);

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Submitted for Admin Moderation \(VRK-2026-00903\)/i),
      ).toBeInTheDocument();
    });

    const step5Payload = JSON.stringify(patchSpy.mock.calls.find((c) => c[1] === 5)?.[2] ?? {});
    expect(step5Payload).toContain("Remote / Global");
    expect(step5Payload).not.toContain("9876543210");
    expect(step5Payload).not.toContain("founder@saas.in");
  }, 30000);

  it("enforces Admin RBAC, service segmentation, and empty-feedback guards on /admin/approvals", async () => {
    // 1. Unauthorized admin lacking projects:moderate is blocked
    useAuthStore.getState().setSession({
      access_token: "tok-fin",
      csrf_token: "csrf-fin",
      user: {
        id: "admin-fin",
        email: "finance@vorksy.in",
        phone_e164: null,
        full_name: "Finance Admin",
        account_type: "admin",
        status: "active",
        mfa_enabled: true,
        mfa_verified: true,
        admin_roles: ["finance_manager"],
        permissions: ["finance:manage"],
      },
    });

    const { unmount } = render(<AdminApprovalsView />);
    expect(
      screen.getByText(/Access Denied — Moderation Permission Required/i),
    ).toBeInTheDocument();
    unmount();

    // 2. Authorized project_reviewer loads queue, filters by service, and inspects/rejects
    useAuthStore.getState().setSession({
      access_token: "tok-rev",
      csrf_token: "csrf-rev",
      user: {
        id: "admin-rev",
        email: "reviewer@vorksy.in",
        phone_e164: null,
        full_name: "Project Reviewer",
        account_type: "admin",
        status: "active",
        mfa_enabled: true,
        mfa_verified: true,
        admin_roles: ["project_reviewer"],
        permissions: ["projects:moderate", "audit:read_projects"],
      },
    });

    vi.spyOn(marketplaceApi, "listAdminProjects").mockResolvedValue({
      items: [
        {
          id: "p-it-99",
          project_ref: "VRK-2026-00999",
          title: "Enterprise Inventory ERP Suite",
          category_id: "cat-it-1",
          category_name: "IT Freelancing & Enterprise Solutions",
          client_name: "Apex Logistics",
          lifecycle_status: "UNDER_REVIEW",
          status: "pending_review",
          moderation_status: "pending",
          submitted_at: "2026-12-25T10:00:00Z",
          sla_hours_elapsed: 3,
          sla_breached: false,
          attachment_count: 1,
          all_attachments_clean: true,
          version: 2,
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
      counts_by_status: { UNDER_REVIEW: 4, CHANGES_REQUESTED: 1, PUBLISHED: 9, REJECTED: 2 },
    });

    vi.spyOn(marketplaceApi, "getAdminProject").mockResolvedValue({
      id: "p-it-99",
      project_ref: "VRK-2026-00999",
      client_id: "cp-1",
      category_id: "cat-it-1",
      subcategory_id: null,
      title: "Enterprise Inventory ERP Suite",
      description: "Full ERP for multi-warehouse inventory tracking and invoicing.",
      scope_of_work: "ERP Software",
      objectives: null,
      budget_type: "fixed",
      budget_min_minor: 5000000,
      budget_max_minor: 15000000,
      currency_code: "INR",
      service_mode: "remote",
      country_code: "IN",
      region_state: "Karnataka",
      city: "Bengaluru",
      postal_code: "560001",
      address_line: "Remote / Global",
      latitude: null,
      longitude: null,
      location_confirmed: true,
      estimated_start_date: null,
      expected_completion_date: null,
      application_deadline_at: null,
      required_skills: ["ERP Software"],
      experience_level: "expert",
      qualifications: null,
      additional_requirements: "Solution Category: ERP Software",
      draft_milestones: [],
      completed_steps: [1, 2, 3, 4, 5, 7, 8],
      privacy_acknowledged: true,
      terms_acknowledged: true,
      lifecycle_status: "UNDER_REVIEW",
      status: "pending_review",
      moderation_status: "pending",
      submitted_at: "2026-12-25T10:00:00Z",
      published_at: null,
      version: 2,
      attachments: [
        {
          id: "att-it-1",
          original_filename: "erp-spec.pdf",
          mime_type: "application/pdf",
          size_bytes: 2048,
          scan_status: "clean",
          is_downloadable: true,
          width: null,
          height: null,
          scanned_at: "2026-12-25T10:01:00Z",
        },
      ],
      client_contact: null,
      latest_moderation_note: null,
      reverted_to_review: false,
      created_at: "2026-12-25T09:50:00Z",
      updated_at: "2026-12-25T10:00:00Z",
    });

    vi.spyOn(marketplaceApi, "getAdminProjectHistory").mockResolvedValue({
      project_id: "p-it-99",
      project_ref: "VRK-2026-00999",
      moderation_actions: [],
      audit_events: [
        {
          id: "ev-99",
          actor_user_id: "client-99",
          actor_role: "client",
          action: "project.submitted_for_review",
          reason: null,
          before_state: null,
          after_state: null,
          created_at: "2026-12-25T10:00:00Z",
        },
      ],
    });

    vi.spyOn(marketplaceApi, "rejectAdminProject").mockResolvedValue({
      id: "p-it-99",
      project_ref: "VRK-2026-00999",
      lifecycle_status: "REJECTED",
      version: 3,
      attachments: [],
    } as never);

    vi.spyOn(marketplaceApi, "assignAdminProjectReviewer").mockResolvedValue({
      id: "p-it-99",
      project_ref: "VRK-2026-00999",
      lifecycle_status: "UNDER_REVIEW",
      assigned_reviewer_id: "admin-rev",
      assigned_reviewer_name: "Project Reviewer",
      assigned_at: "2026-12-25T11:00:00Z",
      version: 3,
      attachments: [],
    } as never);

    render(<AdminApprovalsView />);
    expect(await screen.findByText("Project Approval Console")).toBeInTheDocument();
    expect(screen.getByText("VRK-2026-00999")).toBeInTheDocument();
    expect(screen.getByText("Unassigned")).toBeInTheDocument();

    // Claim Review calls real backend reviewer-assignment endpoint
    fireEvent.click(screen.getByRole("button", { name: "Claim Review" }));
    await waitFor(() => {
      expect(marketplaceApi.assignAdminProjectReviewer).toHaveBeenCalledWith("p-it-99", {
        expected_version: 2,
      });
    });

    // Filter to Electrical hides IT project cleanly
    fireEvent.click(screen.getByRole("button", { name: "Electrical" }));
    expect(screen.getByText(/No projects in this queue/i)).toBeInTheDocument();

    // Filter to IT Solutions brings it back
    fireEvent.click(screen.getByRole("button", { name: "IT Solutions" }));
    expect(screen.getByText("VRK-2026-00999")).toBeInTheDocument();

    // Open Quick Review Drawer and test mandatory rejection feedback validation
    fireEvent.click(screen.getByRole("button", { name: "Quick Review" }));
    expect(await screen.findByText("erp-spec.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reject Project/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirm Rejection/i }));
    expect(
      await screen.findByText(/mandatory rejection reason of at least 10 characters/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Rejection Reason/i), {
      target: { value: "Scope violates marketplace terms and lacks verifiable client entity." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Rejection/i }));

    await waitFor(() => {
      expect(marketplaceApi.rejectAdminProject).toHaveBeenCalledTimes(1);
    });
  });

  it("displays explicit Block 8 watermark rules per service vertical without sponsor leakage", () => {
    const { rerender } = render(
      <WatermarkPreview
        previewUrl="/images/hero_freelancer.jpg"
        alt="IT Showcase"
        serviceKey="it-solutions"
        isServerWatermarked={false}
      />,
    );
    expect(screen.getByText(/IT Spec: VORKSY Full Wordmark \(BR\) · No Sponsor/i)).toBeInTheDocument();
    expect(screen.getByText(/Client Preview Only · Watermark Pending/i)).toBeInTheDocument();

    rerender(
      <WatermarkPreview
        previewUrl="/images/services_banner.jpg"
        alt="Media Showcase"
        serviceKey="media-production"
        isServerWatermarked={false}
      />,
    );
    expect(screen.getByText(/Media Spec: VORKSY Full Wordmark \(BR\) · No Sponsor/i)).toBeInTheDocument();

    rerender(
      <WatermarkPreview
        previewUrl="/images/stats_tech_right.jpg"
        alt="Electrical Showcase"
        serviceKey="electrical"
        isServerWatermarked={false}
      />,
    );
    expect(screen.getByText(/Electrical Spec: VORKSY \(BR\) \+ Vinay Sponsor \(BL\)/i)).toBeInTheDocument();
  });
});
