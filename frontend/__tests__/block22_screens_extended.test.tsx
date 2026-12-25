import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminDisputesView } from "@/components/admin/admin-disputes-view";
import { AdminLedgerView } from "@/components/admin/admin-ledger-view";
import { ClientPaymentsHistoryView } from "@/components/finance/client-payments-history-view";
import { FreelancerEarningsView } from "@/components/finance/freelancer-earnings-view";
import { MutualReviewView } from "@/components/finance/mutual-review-view";
import { PaymentCheckoutView } from "@/components/finance/payment-checkout-view";
import { useAuthStore } from "@/stores/use-auth-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("milestoneId=ms-chk-1&contractId=ctr-rev-1"),
}));

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Block 2.2 Extended Screens (Checkout, History, Payout Request, 5D Reviews & Admin Ledger/Disputes)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    document.cookie = "vorksy_csrf_token=csrf-b22-ext; path=/";
  });

  it("blocks worker checkout, payment history, and earnings views cleanly under C1", async () => {
    useAuthStore.getState().setSession({
      access_token: "worker-tok",
      csrf_token: "worker-csrf",
      user: {
        id: "u-w1",
        email: "worker@vorksy.in",
        phone_e164: null,
        full_name: "Worker One",
        account_type: "freelancer",
        status: "active",
        mfa_enabled: false,
        mfa_verified: false,
        admin_roles: [],
        permissions: [],
      },
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const { unmount: uChk } = render(<PaymentCheckoutView />);
    expect(await screen.findByText("Payment Checkout Restricted")).toBeInTheDocument();
    uChk();

    const { unmount: uHist } = render(<ClientPaymentsHistoryView />);
    expect(await screen.findByText("Payment History Restricted")).toBeInTheDocument();
    uHist();

    render(<FreelancerEarningsView />);
    expect(await screen.findByText("Financial Details Restricted")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("MutualReviewView submits 5 BR-012 dimensions via POST /reviews", async () => {
    let submittedDimensions = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/contracts/ctr-rev-1/reviews")) {
        return makeJsonResponse(
          submittedDimensions
            ? [
                {
                  id: "rev-1",
                  contract_id: "ctr-rev-1",
                  reviewer_user_id: "u-1",
                  reviewee_user_id: "u-2",
                  rating: 5,
                  dimensions: {
                    quality_of_work: 5,
                    communication: 4,
                    timeliness: 5,
                    professionalism: 5,
                    value_for_money: 5,
                  },
                  comment: "Strong execution.",
                  is_published: false,
                  moderated_status: "visible",
                  blind_window_ends_at: "2027-01-03T00:00:00Z",
                  published_at: null,
                  created_at: "2026-12-20T12:00:00Z",
                },
              ]
            : [],
        );
      }
      if (url.endsWith("/reviews") && init?.method === "POST") {
        submittedDimensions = true;
        return makeJsonResponse(
          {
            id: "rev-1",
            contract_id: "ctr-rev-1",
            reviewer_user_id: "u-1",
            reviewee_user_id: "u-2",
            rating: 5,
            dimensions: {
              quality_of_work: 5,
              communication: 4,
              timeliness: 5,
              professionalism: 5,
              value_for_money: 5,
            },
            comment: "Strong execution.",
            is_published: false,
            moderated_status: "visible",
            blind_window_ends_at: "2027-01-03T00:00:00Z",
            published_at: null,
            created_at: "2026-12-20T12:00:00Z",
          },
          201,
        );
      }
      return makeJsonResponse({}, 404);
    });

    render(<MutualReviewView projectId="proj-123" />);
    fireEvent.change(screen.getByLabelText(/Communication/i), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit 5-Dimension Review/i }));

    expect(await screen.findByText(/Communication: 4\/5/)).toBeInTheDocument();
  });

  it("AdminLedgerView and AdminDisputesView render balanced ledger and dispute console", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/admin/ledger")) {
        return makeJsonResponse({
          items: [
            {
              id: "ldg-row-1",
              entry_group_id: "grp-12345678",
              account_scope: "platform_escrow",
              owner_user_id: "u-1",
              payment_id: "pay-1",
              payout_id: null,
              refund_id: null,
              direction: "credit",
              amount_minor: 882_000,
              currency_code: "INR",
              description: "Net milestone escrow held",
              created_at: "2026-12-20T10:00:00Z",
            },
          ],
          total: 1,
          page: 1,
          page_size: 25,
          total_debits_minor: 1_000_000,
          total_credits_minor: 1_000_000,
          ledger_balanced: true,
        });
      }
      if (url.endsWith("/admin/disputes")) {
        return makeJsonResponse([
          {
            id: "disp-adm-1",
            contract_id: "ctr-1",
            milestone_id: "ms-1",
            opened_by_user_id: "u-c1",
            assigned_admin_id: null,
            reason_code: "quality_deficiency",
            description: "Evidence attached showing incomplete site termination.",
            status: "under_review",
            evidence_deadline_at: "2026-12-27T00:00:00Z",
            evidence_attachments: [
              {
                id: "att-clean-1",
                original_filename: "site_photo.png",
                mime_type: "image/png",
                size_bytes: 2048,
                scan_status: "clean",
                is_downloadable: true,
                width: 640,
                height: 480,
                scanned_at: "2026-12-20T10:00:00Z",
              },
            ],
            resolution_notes: null,
            resolution_split_client_minor: null,
            resolution_split_freelancer_minor: null,
            resolved_at: null,
            created_at: "2026-12-20T09:00:00Z",
          },
        ]);
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminLedgerView />);
    expect(await screen.findByText(/Net milestone escrow held/)).toBeInTheDocument();

    render(<AdminDisputesView />);
    expect(await screen.findByText(/site_photo\.png \(clean\)/)).toBeInTheDocument();
  });
});
