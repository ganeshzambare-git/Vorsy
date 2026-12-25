import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminFinanceView } from "@/components/admin/admin-finance-view";
import { ClientFinanceView } from "@/components/finance/client-finance-view";
import { FreelancerEarningsView } from "@/components/finance/freelancer-earnings-view";
import { useAuthStore } from "@/stores/use-auth-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Block 2.2 Screens 11-12 Finance, Earnings, Disputes & Admin Operations", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    document.cookie = "vorksy_csrf_token=csrf-b22-token; path=/";
  });

  it("Screen 11 Client Finance: renders Admin-only financial lock without fetching client payments", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<ClientFinanceView />);
    expect(await screen.findByText("Financial Details Restricted")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Return to Customer Dashboard/i })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Screen 11 Freelancer Earnings: renders Admin-only financial lock without fetching worker payouts", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<FreelancerEarningsView />);
    expect(await screen.findByText("Financial Details Restricted")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Return to Worker Dashboard/i })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Screen 12 Admin Finance: renders double-entry reconciliation and settles queued payout", async () => {
    let settled = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/admin/finance/summary")) {
        return makeJsonResponse({
          total_debits_minor: 1_000_000,
          total_credits_minor: 1_000_000,
          ledger_balanced: true,
          escrow_held_minor: settled ? 0 : 882_000,
          platform_revenue_minor: 100_000,
          tax_payable_minor: 18_000,
          freelancer_payable_minor: settled ? 873_180 : 0,
          refund_clearing_minor: 0,
          queued_payouts_count: settled ? 0 : 1,
          open_disputes_count: 0,
          recent_payments: [],
          recent_payouts: [
            {
              id: "pout-admin-1",
              freelancer_id: "fp-1",
              milestone_id: "ms-1",
              gateway_name: "razorpay",
              gateway_payout_id: settled ? "pout_live_1" : null,
              gross_amount_minor: 882_000,
              withholding_tax_minor: 8_820,
              net_payout_minor: 873_180,
              currency_code: "INR",
              status: settled ? "settled" : "queued",
              failure_reason: null,
              settled_at: settled ? "2026-12-20T12:15:00Z" : null,
              created_at: "2026-12-20T11:45:00Z",
            },
          ],
          recent_refunds: [],
        });
      }
      if (url.endsWith("/admin/disputes")) return makeJsonResponse([]);
      if (url.endsWith("/admin/payouts/pout-admin-1/settle") && init?.method === "POST") {
        settled = true;
        return makeJsonResponse({
          id: "pout-admin-1",
          status: "settled",
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminFinanceView />);
    expect(await screen.findByText(/BALANCED \(DEBITS == CREDITS\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Settle Payout/i }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Settle Payout/i })).not.toBeInTheDocument();
    });
  });
});
