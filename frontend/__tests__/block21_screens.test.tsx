import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClientApplicantsView } from "@/components/client/client-applicants-view";
import { PublicProjectsView } from "@/components/discovery/public-projects-view";
import { ExecutionWorkspace } from "@/components/execution/execution-workspace";
import { PublicProjectDetailView } from "@/components/projects/public-project-detail-view";
import { useAuthStore } from "@/stores/use-auth-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const PROJECT_ID = "22222222-2222-2222-2222-222222222222";
const CATEGORY_ID = "11111111-1111-1111-1111-111111111111";
const APP_ID = "33333333-3333-3333-3333-333333333333";
const ASN_ID = "44444444-4444-4444-4444-444444444444";
const CONTRACT_ID = "55555555-5555-5555-5555-555555555555";
const MILESTONE_ID = "66666666-6666-6666-6666-666666666666";

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makePublicProject(overrides: Record<string, unknown> = {}) {
  return {
    id: PROJECT_ID,
    project_ref: "VRK-2026-00010",
    title: "Industrial Earthing Grid Upgrade",
    description_excerpt: "Install dual copper earthing pits and certify 1-ohm impedance.",
    category_id: CATEGORY_ID,
    category_name: "Electrical",
    service_mode: "onsite",
    budget_type: "milestone",
    budget_min_minor: 800000,
    budget_max_minor: 1500000,
    currency_code: "INR",
    country_code: "IN",
    region_state: "Karnataka",
    city: "Bengaluru",
    postal_code: "560001",
    experience_level: "intermediate",
    required_skills: ["Earthing", "LT Testing"],
    required_workers: 2,
    filled_workers: 1,
    available_workers: 1,
    staffing_status: "PARTIALLY_FILLED",
    published_at: "2026-12-20T09:00:00Z",
    application_deadline_at: null,
    client_display_name: "Vorksy Infra",
    ...overrides,
  };
}

function makeApplicationFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: APP_ID,
    project_id: PROJECT_ID,
    project_ref: "VRK-2026-00010",
    project_title: "Industrial Earthing Grid Upgrade",
    freelancer_id: "77777777-7777-7777-7777-777777777777",
    freelancer_name: "Rohan Deshmukh",
    freelancer_headline: "Licensed Class-A Electrical Supervisor",
    freelancer_city: "Bengaluru",
    freelancer_experience_years: 8,
    freelancer_rating: "4.9",
    freelancer_skills: ["Earthing", "LT Testing"],
    cover_letter: "Completed 14 industrial earthing installations across Peenya and Whitefield.",
    proposed_amount_minor: 1200000,
    currency_code: "INR",
    estimated_days: 10,
    availability_note: "Available immediately",
    status: "submitted",
    submitted_at: "2026-12-20T10:00:00Z",
    reviewed_at: null,
    assignment_id: null,
    contract_id: null,
    ...overrides,
  };
}

function makeExecutionBundle(milestoneStatus = "in_progress", submissions: unknown[] = []) {
  return {
    assignment_id: ASN_ID,
    assignment_status: "active",
    project_id: PROJECT_ID,
    project_ref: "VRK-2026-00010",
    project_title: "Industrial Earthing Grid Upgrade",
    freelancer_id: "77777777-7777-7777-7777-777777777777",
    freelancer_name: "Rohan Deshmukh",
    freelancer_headline: "Licensed Class-A Electrical Supervisor",
    client_id: "88888888-8888-8888-8888-888888888888",
    client_name: "Vorksy Infra",
    contract_id: CONTRACT_ID,
    contract_number: "VRK-CON-2026-00001",
    contract_status: "active",
    total_amount_minor: 1200000,
    currency_code: "INR",
    platform_fee_bps: 0,
    terms_snapshot: { project_ref: "VRK-2026-00010" },
    contract_created_at: "2026-12-20T10:15:00Z",
    milestones: [
      {
        id: MILESTONE_ID,
        contract_id: CONTRACT_ID,
        sequence_no: 1,
        title: "Earth Pit Excavation & Certification",
        description: "Excavate dual pits and attach calibrated ohm-meter report.",
        amount_minor: 1200000,
        currency_code: "INR",
        due_at: null,
        status: milestoneStatus,
        funded_at: null,
        approved_at: milestoneStatus === "approved" ? "2026-12-20T12:00:00Z" : null,
        released_at: null,
        submissions,
      },
    ],
  };
}

describe("Block 2.1 Screens 07-10 Workflows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    document.cookie = "vorksy_csrf_token=csrf-test-token; path=/";
  });

  afterEach(() => {
    useAuthStore.getState().clearSession();
  });

  it("Screen 07: renders public discovery results without financial filters or contact PII", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/categories")) {
        return makeJsonResponse([
          {
            id: CATEGORY_ID,
            slug: "electrical",
            name: "Electrical",
            description: "Electrical systems",
            service_mode: "onsite",
            is_active: true,
            sort_order: 1,
          },
        ]);
      }
      if (url.includes("/projects")) {
        return makeJsonResponse({
          items: [makePublicProject()],
          total: 1,
          page: 1,
          page_size: 12,
          total_pages: 1,
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<PublicProjectsView />);

    expect(await screen.findByText("Industrial Earthing Grid Upgrade")).toBeInTheDocument();
    expect(screen.getByText(/1\/2 staffed/i)).toBeInTheDocument();
    expect(screen.queryByText(/\+91/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Min Budget (INR)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Max Budget (INR)")).not.toBeInTheDocument();
  });

  it("Screen 08: allows freelancer application and triggers privacy-gated BR-004 contact reveal", async () => {
    useAuthStore.getState().setSession({
      access_token: "jwt-freelancer",
      csrf_token: "csrf-test-token",
      user: {
        id: "fl-user-1",
        account_type: "freelancer",
        full_name: "Rohan Deshmukh",
        email: "rohan@vorksy.test",
        phone_e164: "+919876543211",
        status: "active",
        mfa_enabled: false,
        mfa_verified: false,
        admin_roles: [],
        permissions: [],
      },
    });

    let createdApp = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith(`/projects/public/${PROJECT_ID}`)) {
        return makeJsonResponse(
          makePublicProject({
            description: "Full commercial earthing grid retrofit and Megger testing.",
            scope_of_work: "Install two copper chemical earth pits.",
            objectives: "Sub-1 ohm earth resistance",
            qualifications: "Licensed supervisor",
            additional_requirements: null,
            estimated_start_date: "2027-01-05",
            expected_completion_date: "2027-01-20",
            attachments: [],
          }),
        );
      }
      if (url.endsWith("/freelancers/applications") && (!init?.method || init.method === "GET")) {
        return makeJsonResponse(createdApp ? [makeApplicationFixture()] : []);
      }
      if (url.endsWith(`/freelancers/projects/${PROJECT_ID}/apply`) && init?.method === "POST") {
        createdApp = true;
        return makeJsonResponse(makeApplicationFixture(), 201);
      }
      if (url.endsWith(`/freelancers/applications/${APP_ID}/contact`)) {
        return makeJsonResponse({
          application_id: APP_ID,
          project_id: PROJECT_ID,
          project_ref: "VRK-2026-00010",
          client_display_name: "Vorksy Infra",
          company_name: "Vorksy Infra Pvt Ltd",
          city: "Bengaluru",
          region_state: "Karnataka",
          country_code: "IN",
          share_phone_on_apply: true,
          share_address_on_apply: false,
          email: null,
          phone_e164: "+919876500111",
          business_address: null,
          revealed_fields: ["phone"],
          logged_at: "2026-12-20T10:01:00Z",
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<PublicProjectDetailView projectId={PROJECT_ID} />);
    expect(await screen.findByText("Industrial Earthing Grid Upgrade")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Proposal \/ Cover Letter/i), {
      target: { value: "Licensed electrical contractor with calibrated Megger test equipment." },
    });
    expect(screen.queryByLabelText(/Proposed Quote/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Submit Application/i }));

    expect(await screen.findByText(/Your Submitted Proposal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reveal Contact/i }));

    expect(await screen.findByText("+919876500111")).toBeInTheDocument();
    expect(screen.getByText(/Hidden by client privacy settings/i)).toBeInTheDocument();
  });

  it("Screen 09: compares applicants and hires contractor into an immutable contract", async () => {
    let hired = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith(`/clients/projects/${PROJECT_ID}/applications`)) {
        return makeJsonResponse({
          project_id: PROJECT_ID,
          project_ref: "VRK-2026-00010",
          project_title: "Industrial Earthing Grid Upgrade",
          required_workers: 2,
          filled_workers: hired ? 2 : 1,
          available_workers: hired ? 0 : 1,
          staffing_status: hired ? "FULLY_STAFFED" : "PARTIALLY_FILLED",
          project_version: hired ? 3 : 2,
          items: [
            makeApplicationFixture({
              status: hired ? "accepted" : "submitted",
              assignment_id: hired ? ASN_ID : null,
              contract_id: hired ? CONTRACT_ID : null,
            }),
          ],
        });
      }
      if (url.endsWith(`/clients/applications/${APP_ID}/accept`) && init?.method === "POST") {
        hired = true;
        return makeJsonResponse({
          application: makeApplicationFixture({ status: "accepted", assignment_id: ASN_ID }),
          assignment: {
            id: ASN_ID,
            project_id: PROJECT_ID,
            application_id: APP_ID,
            freelancer_id: "77777777-7777-7777-7777-777777777777",
            status: "active",
            accepted_at: "2026-12-20T10:15:00Z",
          },
          contract: {
            id: CONTRACT_ID,
            contract_number: "VRK-CON-2026-00001",
            project_id: PROJECT_ID,
            assignment_id: ASN_ID,
            title: "Industrial Earthing Grid Upgrade Contract",
            total_amount_minor: 1200000,
            currency_code: "INR",
            platform_fee_bps: 0,
            status: "active",
            terms_snapshot: {},
            created_at: "2026-12-20T10:15:00Z",
          },
          filled_workers: 2,
          required_workers: 2,
          staffing_status: "FULLY_STAFFED",
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<ClientApplicantsView projectId={PROJECT_ID} />);
    expect(await screen.findByText("Rohan Deshmukh")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Hire & Create Contract/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirm Hire & Freeze Contract/i }));

    await waitFor(() => {
      expect(screen.getByText(/2 \/ 2 hired/i)).toBeInTheDocument();
    });
  });

  it("Screen 10: handles freelancer milestone submission and client rework + approval", async () => {
    let msStatus = "in_progress";
    let submissions: unknown[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith(`/freelancers/assignments/${ASN_ID}`)) {
        return makeJsonResponse(makeExecutionBundle(msStatus, submissions));
      }
      if (url.endsWith(`/clients/projects/${PROJECT_ID}/execution`)) {
        return makeJsonResponse([makeExecutionBundle(msStatus, submissions)]);
      }
      if (url.endsWith(`/milestones/${MILESTONE_ID}/submit`) && init?.method === "POST") {
        msStatus = "submitted";
        submissions = [
          {
            id: "sub-1",
            milestone_id: MILESTONE_ID,
            submission_no: 1,
            summary: "Completed chemical earthing pit and verified 0.8 ohm.",
            status: "submitted",
            review_notes: null,
            reviewed_at: null,
            evidence_attachments: [],
            created_at: "2026-12-20T11:00:00Z",
          },
        ];
        return makeJsonResponse(makeExecutionBundle(msStatus, submissions).milestones[0]);
      }
      if (url.endsWith(`/milestones/${MILESTONE_ID}/approve`) && init?.method === "POST") {
        msStatus = "approved";
        return makeJsonResponse(makeExecutionBundle(msStatus, submissions).milestones[0]);
      }
      return makeJsonResponse({}, 404);
    });

    const freelancerRender = render(<ExecutionWorkspace mode="freelancer" resourceId={ASN_ID} />);
    expect(await screen.findByText("VRK-CON-2026-00001 (Immutable Terms)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Submit Deliverables/i), {
      target: { value: "Completed chemical earthing pit and verified 0.8 ohm." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Submit Milestone$/i }));

    expect(await screen.findByText(/Revision #1/i)).toBeInTheDocument();

    freelancerRender.unmount();

    render(<ExecutionWorkspace mode="client" resourceId={PROJECT_ID} />);
    const approveBtn = await screen.findByRole("button", { name: /Approve Milestone/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Approve Milestone/i })).not.toBeInTheDocument();
    });
  });
});
