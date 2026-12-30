import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/services/electrical",
  useSearchParams: () => new URLSearchParams(),
}));

import { ElectricalPageView } from "@/components/services/electrical/electrical-page-view";
import { MediaProductionPageView } from "@/components/services/media-production/media-production-page-view";
import { marketplaceApi } from "@/lib/api/marketplace";
import {
  evaluateElectricalForm,
  evaluateMediaForm,
  MEDIA_PROJECT_TYPES,
  parsePositiveIntStrict,
  validateServiceFile,
} from "@/lib/validation/services";
import { useAuthStore } from "@/stores/use-auth-store";

describe("Block 4 (Electrical Services) & Block 5 (Media Production)", () => {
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

  it("enforces strict validation helpers and file size/type constraints", () => {
    expect(parsePositiveIntStrict("0")).toBeNull();
    expect(parsePositiveIntStrict("-4")).toBeNull();
    expect(parsePositiveIntStrict("abc")).toBeNull();
    expect(parsePositiveIntStrict("12")).toBe(12);

    const invalidExe = new File(["bad"], "payload.exe", { type: "application/x-msdownload" });
    expect(validateServiceFile(invalidExe, { allowPdf: true })).toMatch(/Only JPG/i);

    const oversizedImg = new File(["x"], "huge.png", { type: "image/png" });
    Object.defineProperty(oversizedImg, "size", { value: 11 * 1024 * 1024 });
    expect(validateServiceFile(oversizedImg, { allowPdf: false })).toMatch(/under 10 MB/i);

    const validPdf = new File(["%PDF"], "sld.pdf", { type: "application/pdf" });
    expect(validateServiceFile(validPdf, { allowPdf: true })).toBeNull();
    expect(validateServiceFile(validPdf, { allowPdf: false })).toMatch(/reference images/i);

    const negElec = evaluateElectricalForm(
      {
        title: "Test Panel",
        siteScale: "",
        electricalPoints: "0",
        description: "Too short",
        address: { addressLine: "12 MG", city: "Bengaluru", state: "KA", pinCode: "060001" },
        contact: { whatsapp: "1234567890", phone: "98765", email: "bad-email" },
      },
      [],
    );
    expect(negElec.allPassed).toBe(false);
    expect(negElec.fieldErrors.siteScale).toBeTruthy();
    expect(negElec.fieldErrors.electricalPoints).toBeTruthy();
    expect(negElec.fieldErrors["address.pinCode"]).toBeTruthy();
    expect(negElec.fieldErrors["contact.whatsapp"]).toBeTruthy();
    expect(negElec.fieldErrors["contact.phone"]).toBeTruthy();
    expect(negElec.fieldErrors["contact.email"]).toBeTruthy();

    const rawEditingEval = evaluateMediaForm(
      {
        title: "Documentary Cut",
        projectType: "Raw Editing Only",
        remoteEditingOnly: true,
        description: "Full color grading, noise reduction, and social reel exports for launch.",
        duration: "1–3 minutes",
        aspectRatio: "16:9",
        shootDate: "",
        deliverableCount: "3",
        footageLinks: ["https://cdn.example.com/raw.zip"],
        address: { addressLine: "", city: "", state: "", pinCode: "" },
        contact: { whatsapp: "9876543210", phone: "9876543210", email: "client@vorksy.in" },
      },
      [
        {
          localId: "f1",
          file: new File(["img"], "mood.jpg", { type: "image/jpeg" }),
          previewUrl: null,
          status: "ready",
          uploadId: null,
          scanStatus: null,
          errorMessage: null,
        },
      ],
    );
    expect(rawEditingEval.allPassed).toBe(true);
  });

  it("renders Electrical Services showcase, preselects scale, enforces 5-constraint gate, and submits cleanly to backend", async () => {
    render(<ElectricalPageView />);

    expect(
      screen.getByRole("heading", { name: /Professional Electrical Solutions for Every Space/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Vinay Electrical Parts Provider/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Residential Electrical Services/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Commercial Electrical Services/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Industrial Electrical Services/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /3BHK Full Conduit Rewiring & MCB Upgrade/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /12,000 sq\. ft\. Retail Showroom Distribution Board/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /CNC 3-Phase Workspace Control Panel & Earthing Project/i }),
    ).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", {
      name: /Submit Electrical Project for Approval/i,
    });
    expect(submitBtn).toBeDisabled();

    // Click "Request This Service" on Commercial card (2nd button)
    const requestButtons = screen.getAllByRole("button", { name: /Request This Service/i });
    fireEvent.click(requestButtons[1]!);

    // Fill electrical form fields
    fireEvent.change(screen.getByLabelText(/Project Title/i), {
      target: { value: "Showroom 3-Phase Distribution Board Upgrade" },
    });
    fireEvent.change(screen.getByLabelText(/Total Electrical Points/i), {
      target: { value: "64" },
    });
    fireEvent.change(screen.getByLabelText(/Detailed Site Description/i), {
      target: {
        value:
          "Complete commercial showroom electrical rewiring, 3-phase DB upgrade, surge protection, and track lighting.",
      },
    });
    fireEvent.change(screen.getByLabelText(/Complete Address/i), {
      target: { value: "42 Indiranagar 100 Feet Road" },
    });
    fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: "Bengaluru" } });
    fireEvent.change(screen.getByLabelText(/^State/i), { target: { value: "Karnataka" } });
    fireEvent.change(screen.getByLabelText(/PIN Code/i), { target: { value: "560038" } });
    fireEvent.change(screen.getByLabelText(/WhatsApp Number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Calling Phone Number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "ops@showroom.in" },
    });

    const validDrawing = new File(["%PDF-1.4"], "floor-plan.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Choose project files/i), {
      target: { files: [validDrawing] },
    });

    expect(screen.getByText(/floor-plan\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText("5/5 Complete")).toBeInTheDocument();
    expect(submitBtn).not.toBeDisabled();

    // Unauthenticated click reports honest BLOCKED notice instead of fake success
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByText(/Submission Blocked/i)).toBeInTheDocument();
    });

    // Now simulate authenticated client + mocked backend contracts
    useAuthStore.getState().setSession({
      access_token: "tok",
      csrf_token: "csrf",
      user: {
        id: "user-client-1",
        email: "ops@showroom.in",
        phone_e164: "+919876543210",
        full_name: "Ops Manager",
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
        id: "cat-elec-1",
        slug: "electrical",
        name: "Electrical",
        description: null,
        service_mode: "onsite",
        is_active: true,
        sort_order: 1,
      },
    ]);
    vi.spyOn(marketplaceApi, "createProjectDraft").mockResolvedValue({
      id: "proj-1",
      project_ref: "VRK-2026-00901",
      version: 1,
    } as never);
    const patchSpy = vi
      .spyOn(marketplaceApi, "patchProjectStep")
      .mockImplementation(async (_id, step) => ({
        id: "proj-1",
        project_ref: "VRK-2026-00901",
        version: step + 1,
      } as never));
    vi.spyOn(marketplaceApi, "presignUpload").mockResolvedValue({
      upload_id: "upl-1",
      storage_bucket: "vorksy-private",
      object_key: "quarantine/proj-1/floor-plan.pdf",
      upload_url: "https://s3.example.com/put",
      method: "PUT",
      required_headers: { "Content-Type": "application/pdf" },
      expires_in_seconds: 300,
      scan_status: "pending",
    });
    vi.spyOn(marketplaceApi, "uploadBytesToPresignedUrl").mockResolvedValue();
    vi.spyOn(marketplaceApi, "completeUpload").mockResolvedValue({
      id: "upl-1",
      entity_type: "project",
      entity_id: "proj-1",
      original_filename: "floor-plan.pdf",
      mime_type: "application/pdf",
      size_bytes: 8,
      sha256_checksum: "a".repeat(64),
      scan_status: "clean",
      is_downloadable: true,
      width: null,
      height: null,
      scan_details: null,
      scanned_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
    vi.spyOn(marketplaceApi, "submitProject").mockResolvedValue({
      id: "proj-1",
      project_ref: "VRK-2026-00901",
      lifecycle_status: "UNDER_REVIEW",
    } as never);

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Submitted for Admin Moderation \(VRK-2026-00901\)/i),
      ).toBeInTheDocument();
    });

    // Verify private contact PII was NOT serialized into Step 5 additional_requirements
    const step5Call = patchSpy.mock.calls.find((call) => call[1] === 5);
    expect(JSON.stringify(step5Call?.[2] ?? {})).not.toContain("9876543210");
    expect(JSON.stringify(step5Call?.[2] ?? {})).not.toContain("ops@showroom.in");
  });

  it("renders Media Production with 8 project types, HTTPS link validation, Remote Editing Only, and honest backend gate", async () => {
    render(<MediaProductionPageView />);

    expect(
      screen.getByRole("heading", { name: /Bring Your Creative Vision to Life/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Vinay Electrical Parts Provider/i)).not.toBeInTheDocument();

    for (const typeName of MEDIA_PROJECT_TYPES) {
      expect(screen.getByLabelText(typeName)).toBeInTheDocument();
    }

    // Reject insecure http:// footage URL
    const urlInput = screen.getByLabelText(/Footage \/ Portfolio Reference URLs/i);
    fireEvent.change(urlInput, { target: { value: "http://insecure.example.com/clip.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Link/i }));
    expect(screen.getByText(/must start with https:\/\//i)).toBeInTheDocument();

    // Accept valid https:// URL
    fireEvent.change(urlInput, { target: { value: "https://media.example.com/raw-footage" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Link/i }));
    expect(screen.getByText("https://media.example.com/raw-footage")).toBeInTheDocument();

    // Click Post-Production "Start Editing-Only Brief" -> sets Raw Editing Only & hides physical shoot date
    fireEvent.click(screen.getByRole("button", { name: /Start Editing-Only Brief/i }));
    expect(
      screen.getByText(/Physical shoot date hidden for/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/mandatory shoot\/event street address waived/i),
    ).toBeInTheDocument();

    // Verify backend dependency block when backend categories omit 'media-production'
    useAuthStore.getState().setSession({
      access_token: "tok",
      csrf_token: "csrf",
      user: {
        id: "user-client-2",
        email: "producer@studio.in",
        phone_e164: "+919876543211",
        full_name: "Studio Lead",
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
        id: "cat-elec-1",
        slug: "electrical",
        name: "Electrical",
        description: null,
        service_mode: "onsite",
        is_active: true,
        sort_order: 1,
      },
    ]);

    fireEvent.change(screen.getByLabelText(/Project Title/i), {
      target: { value: "Diwali Campaign Post-Production Cut" },
    });
    fireEvent.change(screen.getByLabelText(/Creative Brief/i), {
      target: {
        value:
          "Need color grading, clean voiceover mixing, English/Hindi subtitles, and 3 vertical cuts.",
      },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp Number/i), {
      target: { value: "9876543211" },
    });
    fireEvent.change(screen.getByLabelText(/Calling Phone Number/i), {
      target: { value: "9876543211" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "producer@studio.in" },
    });

    const refImage = new File(["imgbytes"], "storyboard.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Choose project files/i), {
      target: { files: [refImage] },
    });

    // Select Duration and Aspect Ratio via DOM select triggers or native controls
    // Radix Select renders both hidden <option> and role="option" inside portal
    fireEvent.click(screen.getByLabelText(/Target Duration/i));
    fireEvent.click(await screen.findByRole("option", { name: "1–3 minutes" }));
    fireEvent.click(screen.getByLabelText(/Aspect Ratio/i));
    fireEvent.click(await screen.findByRole("option", { name: "9:16 — Vertical" }));

    expect(screen.getByText("5/5 Complete")).toBeInTheDocument();

    const submitMediaBtn = screen.getByRole("button", {
      name: /Submit Creative Project for Approval/i,
    });
    expect(submitMediaBtn).not.toBeDisabled();

    fireEvent.click(submitMediaBtn);
    await waitFor(() => {
      expect(screen.getByText(/Submission Blocked/i)).toBeInTheDocument();
      expect(screen.getByText(/media-production/i)).toBeInTheDocument();
    });

    // Now simulate seeded backend returning active 'media-production' category and verify real submit
    vi.spyOn(marketplaceApi, "listCategories").mockResolvedValue([
      {
        id: "cat-media-1",
        slug: "media-production",
        name: "Video Editing, Ads & Photography",
        description: null,
        service_mode: "both",
        is_active: true,
        sort_order: 7,
      },
    ]);
    vi.spyOn(marketplaceApi, "createProjectDraft").mockResolvedValue({
      id: "proj-media-1",
      project_ref: "VRK-2026-00902",
      version: 1,
    } as never);
    const mediaPatchSpy = vi
      .spyOn(marketplaceApi, "patchProjectStep")
      .mockImplementation(async (_id, step) => ({
        id: "proj-media-1",
        project_ref: "VRK-2026-00902",
        version: step + 1,
      } as never));
    vi.spyOn(marketplaceApi, "presignUpload").mockResolvedValue({
      upload_id: "upl-media-1",
      storage_bucket: "vorksy-private",
      object_key: "quarantine/proj-media-1/storyboard.png",
      upload_url: "https://s3.example.com/put-media",
      method: "PUT",
      required_headers: { "Content-Type": "image/png" },
      expires_in_seconds: 300,
      scan_status: "pending",
    });
    vi.spyOn(marketplaceApi, "uploadBytesToPresignedUrl").mockResolvedValue();
    vi.spyOn(marketplaceApi, "completeUpload").mockResolvedValue({
      id: "upl-media-1",
      entity_type: "project",
      entity_id: "proj-media-1",
      original_filename: "storyboard.png",
      mime_type: "image/png",
      size_bytes: 8,
      sha256_checksum: "b".repeat(64),
      scan_status: "clean",
      is_downloadable: true,
      width: 1200,
      height: 800,
      scan_details: null,
      scanned_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
    vi.spyOn(marketplaceApi, "submitProject").mockResolvedValue({
      id: "proj-media-1",
      project_ref: "VRK-2026-00902",
      lifecycle_status: "UNDER_REVIEW",
    } as never);

    fireEvent.click(submitMediaBtn);
    await waitFor(() => {
      expect(
        screen.getByText(/Submitted for Admin Moderation \(VRK-2026-00902\)/i),
      ).toBeInTheDocument();
    });

    const mediaStep5Call = mediaPatchSpy.mock.calls.find((call) => call[1] === 5);
    expect(JSON.stringify(mediaStep5Call?.[2] ?? {})).toContain("Raw Editing Only");
    expect(JSON.stringify(mediaStep5Call?.[2] ?? {})).not.toContain("9876543211");
  }, 15000);
});
