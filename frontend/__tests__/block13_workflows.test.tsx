import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminApprovalsView } from "@/components/admin/admin-approvals-view";
import { AdminOverviewView } from "@/components/admin/admin-overview-view";
import { AdminProjectInspector } from "@/components/admin/admin-project-inspector";
import { ClientDashboardView } from "@/components/client/client-dashboard-view";
import { ClientProfileView } from "@/components/client/client-profile-view";
import { FreelancerDashboardView } from "@/components/freelancer/freelancer-dashboard-view";
import { FreelancerProfileView } from "@/components/freelancer/freelancer-profile-view";
import { ProjectWizard } from "@/components/projects/project-wizard";
import { validateMilestonesWithinBudget } from "@/lib/validation/projects";
import { useAuthStore } from "@/stores/use-auth-store";
import { useProjectWizardStore } from "@/stores/use-project-wizard-store";

let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => currentSearchParams,
}));

const CATEGORY_ID = "11111111-1111-1111-1111-111111111111";
const PROJECT_ID = "22222222-2222-2222-2222-222222222222";
const UPLOAD_ID = "33333333-3333-3333-3333-333333333333";

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeProjectFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: PROJECT_ID,
    project_ref: "VRK-2026-00001",
    client_id: "44444444-4444-4444-4444-444444444444",
    category_id: CATEGORY_ID,
    subcategory_id: null,
    title: "Commercial LT Panel Installation",
    description: "Complete commercial three-phase LT panel installation and load testing.",
    scope_of_work: "Supply, terminate, earth, and test 415V main distribution panel.",
    objectives: "Zero downtime handover",
    budget_type: "milestone",
    budget_min_minor: 500000,
    budget_max_minor: 2500000,
    currency_code: "INR",
    service_mode: "onsite",
    country_code: "IN",
    region_state: "Maharashtra",
    city: "Pune",
    postal_code: "411019",
    address_line: "Plot 14 Industrial Estate",
    latitude: 18.6298,
    longitude: 73.7997,
    location_confirmed: true,
    estimated_start_date: "2027-01-10",
    expected_completion_date: "2027-01-25",
    application_deadline_at: null,
    required_skills: ["Panel Wiring"],
    experience_level: "expert",
    qualifications: "PWD License",
    additional_requirements: null,
    draft_milestones: [
      { title: "Panel Supply", description: "Delivered", due_date: "2027-01-15", amount_minor: 1500000, sequence_no: 1 },
    ],
    completed_steps: [1, 2, 3, 4, 5, 6, 7],
    privacy_acknowledged: true,
    terms_acknowledged: true,
    lifecycle_status: "DRAFT",
    status: "draft",
    moderation_status: "not_submitted",
    submitted_at: null,
    published_at: null,
    version: 1,
    attachments: [
      {
        id: UPLOAD_ID,
        original_filename: "blueprint.pdf",
        mime_type: "application/pdf",
        size_bytes: 2048,
        scan_status: "clean",
        is_downloadable: true,
        width: null,
        height: null,
        scanned_at: "2026-12-19T12:00:00Z",
      },
    ],
    client_contact: null,
    latest_moderation_note: null,
    reverted_to_review: false,
    created_at: "2026-12-19T10:00:00Z",
    updated_at: "2026-12-19T10:00:00Z",
    ...overrides,
  };
}

describe("Block 1.3 Client, Freelancer, Project Wizard & Moderation Workflows", () => {
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    useProjectWizardStore.getState().resetWizard();
    useAuthStore.getState().setSession({
      access_token: "test.jwt.token",
      csrf_token: "csrf-123",
      user: {
        id: "99999999-9999-9999-9999-999999999999",
        email: "client@vorksy.test",
        phone_e164: "+919876543210",
        full_name: "Meera Nair",
        account_type: "client",
        status: "active",
        mfa_enabled: false,
        mfa_verified: true,
        admin_roles: [],
        permissions: [],
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces client GSTIN format validation and persists Contact Privacy Governance toggles", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/clients/profile") && (!init?.method || init.method === "GET")) {
        return makeJsonResponse({
          id: "cp-1",
          user_id: "99999999-9999-9999-9999-999999999999",
          display_name: "Vorksy Infra Pvt Ltd",
          company_name: "Vorksy Infra",
          contact_person: "Meera Nair",
          email: "client@vorksy.test",
          phone_e164: "+919876543210",
          client_type: "business",
          business_type: "Construction",
          bio: null,
          country_code: "IN",
          region_state: "Karnataka",
          city: "Bengaluru",
          postal_code: "560001",
          business_address: "MG Road",
          website_url: null,
          gstin_masked: "29***1Z5",
          tax_id_type: "GSTIN",
          tax_id_last4: "F1Z5",
          gstin_verification_status: "format_validated",
          avatar_attachment_id: null,
          verification_status: "verified",
          share_phone_on_apply: false,
          share_address_on_apply: false,
          avg_rating: "0",
          total_reviews: 0,
          created_at: "2026-12-19T08:00:00Z",
          updated_at: "2026-12-19T08:00:00Z",
        });
      }
      if (url.endsWith("/clients/profile/privacy") && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        return makeJsonResponse({
          id: "cp-1",
          user_id: "99999999-9999-9999-9999-999999999999",
          display_name: "Vorksy Infra Pvt Ltd",
          company_name: "Vorksy Infra",
          contact_person: "Meera Nair",
          email: "client@vorksy.test",
          phone_e164: "+919876543210",
          client_type: "business",
          business_type: "Construction",
          bio: null,
          country_code: "IN",
          region_state: "Karnataka",
          city: "Bengaluru",
          postal_code: "560001",
          business_address: "MG Road",
          website_url: null,
          gstin_masked: "29***1Z5",
          tax_id_type: "GSTIN",
          tax_id_last4: "F1Z5",
          gstin_verification_status: "format_validated",
          avatar_attachment_id: null,
          verification_status: "verified",
          share_phone_on_apply: body.share_phone_on_apply,
          share_address_on_apply: body.share_address_on_apply,
          avg_rating: "0",
          total_reviews: 0,
          created_at: "2026-12-19T08:00:00Z",
          updated_at: "2026-12-19T08:01:00Z",
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<ClientProfileView />);
    await screen.findByDisplayValue("Vorksy Infra Pvt Ltd");

    fireEvent.change(screen.getByLabelText(/GSTIN/i), { target: { value: "BADGSTIN" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Client Profile" }));
    expect(await screen.findByText(/15-character Indian GSTIN/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Share phone on application"));
    fireEvent.click(screen.getByRole("button", { name: "Save Privacy Settings" }));

    await waitFor(() => {
      expect(screen.getByText(/Phone visible on apply: YES/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/clients/profile/privacy"),
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("renders Client Dashboard lifecycle metrics and project rows", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeJsonResponse({
        items: [makeProjectFixture({ lifecycle_status: "UNDER_REVIEW" })],
        total: 1,
        page: 1,
        page_size: 10,
        counts_by_status: { UNDER_REVIEW: 1, DRAFT: 0, PUBLISHED: 0 },
      }),
    );

    render(<ClientDashboardView />);
    expect(await screen.findByText("VRK-2026-00001")).toBeInTheDocument();
    expect(screen.getByText("Commercial LT Panel Installation")).toBeInTheDocument();
    expect(screen.getAllByText("Under Review").length).toBeGreaterThan(0);
  });

  it("validates milestone deliverables and submits completed 8-step wizard draft", async () => {
    const milestoneCheck = validateMilestonesWithinBudget([
      { title: "A", sequence_no: 1 },
    ]);
    expect(milestoneCheck.valid).toBe(false);
    expect(milestoneCheck.error).toContain("title");

    currentSearchParams = new URLSearchParams(`projectId=${PROJECT_ID}`);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/categories")) {
        return makeJsonResponse([
          {
            id: CATEGORY_ID,
            slug: "electrical",
            name: "Electrical",
            description: "Electrical",
            service_mode: "onsite",
            is_active: true,
            sort_order: 1,
          },
        ]);
      }
      if (url.endsWith(`/projects/${PROJECT_ID}`) && (!init?.method || init.method === "GET")) {
        return makeJsonResponse(makeProjectFixture());
      }
      if (url.endsWith(`/projects/${PROJECT_ID}/submit`) && init?.method === "POST") {
        return makeJsonResponse(
          makeProjectFixture({
            lifecycle_status: "UNDER_REVIEW",
            status: "pending_review",
            moderation_status: "pending",
            completed_steps: [1, 2, 3, 4, 5, 6, 7, 8],
            version: 2,
          }),
        );
      }
      return makeJsonResponse({}, 404);
    });

    render(<ProjectWizard />);
    expect(await screen.findByText("VRK-2026-00001")).toBeInTheDocument();
    expect(await screen.findByText(/Step 6 of 6/i)).toBeInTheDocument();
    expect(screen.getByText("blueprint.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit Project for Review" }));
    await waitFor(() => {
      expect(screen.getByText("Under review")).toBeInTheDocument();
    });
  });

  it("holds unsafe freelancer portfolio items from published state and renders honest dashboard state", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/categories")) {
        return makeJsonResponse([]);
      }
      if (url.endsWith("/freelancers/profile")) {
        return makeJsonResponse({
          id: "fp-1",
          user_id: "u-1",
          full_name: "Rohan Patil",
          headline: "Master Electrician",
          bio: null,
          primary_category_id: null,
          hourly_rate_minor: 80000,
          currency_code: "INR",
          experience_years: 6,
          availability_status: "available",
          kyc_status: "pending",
          payout_ready: false,
          avatar_attachment_id: null,
          country_code: "IN",
          region_state: "Maharashtra",
          city: "Pune",
          postal_code: "411001",
          service_radius_km: 25,
          is_remote: true,
          avg_rating: "0",
          total_reviews: 0,
          completed_contracts_count: 0,
          created_at: "2026-12-19T08:00:00Z",
          updated_at: "2026-12-19T08:00:00Z",
        });
      }
      if (url.endsWith("/freelancers/skills")) {
        return makeJsonResponse([
          {
            skill_id: "sk-1",
            slug: "ht-wiring",
            name: "HT Wiring",
            category_id: null,
            proficiency: "expert",
            years_experience: 6,
          },
        ]);
      }
      if (url.endsWith("/freelancers/portfolio")) {
        return makeJsonResponse([
          {
            id: "pf-1",
            freelancer_id: "fp-1",
            category_id: null,
            title: "Substation Upgrade",
            description: "Full panel retrofit for IT park.",
            external_url: null,
            cover_attachment_id: null,
            display_order: 0,
            is_published: true,
            attachments: [
              {
                id: UPLOAD_ID,
                original_filename: "pending-photo.jpg",
                mime_type: "image/jpeg",
                size_bytes: 12000,
                scan_status: "scanning",
                is_downloadable: false,
                width: null,
                height: null,
                scanned_at: null,
              },
            ],
            has_unscanned_or_unsafe_files: true,
            created_at: "2026-12-19T08:00:00Z",
            updated_at: "2026-12-19T08:00:00Z",
          },
        ]);
      }
      return makeJsonResponse({}, 404);
    });

    render(<FreelancerDashboardView />);
    expect(await screen.findByText(/Finish Profile \(75% Ready\)/i)).toBeInTheDocument();

    render(<FreelancerProfileView />);
    const portfolioTab = await screen.findByRole("tab", { name: /Portfolio/i });
    fireEvent.mouseDown(portfolioTab);
    fireEvent.click(portfolioTab);
    expect(
      await screen.findByText(/Public display is held until every attached file completes malware scanning/i),
    ).toBeInTheDocument();
  });

  it("renders Admin Approval Queue & 8-Step Inspector and approves a clean project into PUBLISHED", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/admin/projects/pending")) {
        return makeJsonResponse({
          items: [
            {
              id: PROJECT_ID,
              project_ref: "VRK-2026-00001",
              title: "Commercial LT Panel Installation",
              category_id: CATEGORY_ID,
              category_name: "Electrical",
              client_name: "Vorksy Infra Pvt Ltd",
              lifecycle_status: "UNDER_REVIEW",
              status: "pending_review",
              moderation_status: "pending",
              submitted_at: "2026-12-19T11:00:00Z",
              sla_hours_elapsed: 2,
              sla_breached: false,
              attachment_count: 1,
              all_attachments_clean: true,
              version: 2,
            },
          ],
          total: 1,
          page: 1,
          page_size: 20,
          counts_by_status: { UNDER_REVIEW: 1 },
        });
      }
      if (url.endsWith(`/admin/projects/${PROJECT_ID}`)) {
        return makeJsonResponse(
          makeProjectFixture({
            lifecycle_status: "UNDER_REVIEW",
            status: "pending_review",
            moderation_status: "pending",
            submitted_at: "2026-12-19T11:00:00Z",
            version: 2,
          }),
        );
      }
      if (url.endsWith(`/admin/projects/${PROJECT_ID}/history`)) {
        return makeJsonResponse({
          project_id: PROJECT_ID,
          project_ref: "VRK-2026-00001",
          moderation_actions: [],
          audit_events: [
            {
              id: "aud-1",
              actor_user_id: "99999999-9999-9999-9999-999999999999",
              actor_role: "client",
              action: "project.submitted_for_review",
              reason: null,
              before_state: { status: "DRAFT" },
              after_state: { status: "UNDER_REVIEW" },
              created_at: "2026-12-19T11:00:00Z",
            },
          ],
        });
      }
      if (url.endsWith(`/admin/projects/${PROJECT_ID}/approve`) && init?.method === "POST") {
        return makeJsonResponse(
          makeProjectFixture({
            lifecycle_status: "PUBLISHED",
            status: "open",
            moderation_status: "approved",
            published_at: "2026-12-19T12:00:00Z",
            version: 3,
          }),
        );
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminApprovalsView />);
    expect(await screen.findByText("All Clean")).toBeInTheDocument();

    render(<AdminProjectInspector projectId={PROJECT_ID} />);
    expect(await screen.findByText("project.submitted_for_review")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Approve & Publish" }));
    const confirmButtons = await screen.findAllByRole("button", { name: "Approve & Publish" });
    const confirmButton = confirmButtons[confirmButtons.length - 1];
    if (!confirmButton) throw new Error("Expected confirmation Approve & Publish button");
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText("Published")).toBeInTheDocument();
    });
  });

  it("renders AdminOverviewView from dedicated /admin/overview endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/admin/overview")) {
        return makeJsonResponse({
          counts_by_status: { UNDER_REVIEW: 3, PUBLISHED: 7, CHANGES_REQUESTED: 1, REJECTED: 0 },
          sla_breached_count: 1,
          pending_user_kyc_count: 2,
          total_audit_events_24h: 14,
          oldest_pending_projects: [
            {
              id: PROJECT_ID,
              project_ref: "VRK-2026-00001",
              title: "Commercial LT Panel Installation",
              category_id: CATEGORY_ID,
              category_name: "Electrical",
              client_name: "Vorksy Infra Pvt Ltd",
              lifecycle_status: "UNDER_REVIEW",
              status: "pending_review",
              moderation_status: "pending",
              submitted_at: "2026-12-19T11:00:00Z",
              sla_hours_elapsed: 26,
              sla_breached: true,
              attachment_count: 1,
              all_attachments_clean: true,
              version: 2,
            },
          ],
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminOverviewView />);
    expect(await screen.findByText("SLA 26h")).toBeInTheDocument();
    expect(screen.getByText("Commercial LT Panel Installation")).toBeInTheDocument();
  });
});
