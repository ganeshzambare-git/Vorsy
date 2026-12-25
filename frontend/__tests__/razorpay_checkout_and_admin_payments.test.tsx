import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminPaymentsView } from "@/components/admin/admin-payments-view";
import { ClientPaymentsHistoryView } from "@/components/finance/client-payments-history-view";
import { PaymentCheckoutView } from "@/components/finance/payment-checkout-view";
import { useAuthStore } from "@/stores/use-auth-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("milestoneId=ms-upi-1"),
}));

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Phases 6-8 Razorpay UPI Checkout, Customer Payment History & Admin Payments Console", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    document.cookie = "vorksy_csrf_token=csrf-rzp-token; path=/";
    delete window.Razorpay;
  });

  it("renders UPI/Cards/Netbanking checkout, creates Razorpay order & reconciles status", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/payments/orders")) {
        return makeJsonResponse(
          {
            payment_id: "pay-1",
            contract_id: "ctr-1",
            milestone_id: "ms-upi-1",
            gateway_name: "razorpay",
            gateway_order_id: "order_sbx_upi_01",
            gateway_key_id: "rzp_test_sandbox",
            sandbox_mode: true,
            gross_amount_minor: 1_000_000,
            platform_fee_minor: 0,
            tax_minor: 0,
            net_escrow_minor: 0,
            currency_code: "INR",
            status: "initiated",
          },
          201,
        );
      }
      if (url.includes("/payments/pay-1/status")) {
        return makeJsonResponse({
          id: "pay-1",
          contract_id: "ctr-1",
          milestone_id: "ms-upi-1",
          payer_user_id: "u-c1",
          gateway_name: "razorpay",
          payment_method: "upi",
          gateway_order_id: "order_sbx_upi_01",
          gateway_payment_id: "pay_sbx_upi_01",
          gross_amount_minor: 1_000_000,
          platform_fee_minor: 0,
          tax_minor: 0,
          net_escrow_minor: 0,
          currency_code: "INR",
          status: "captured",
          captured_at: "2026-12-25T16:10:00Z",
          created_at: "2026-12-25T16:08:00Z",
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<PaymentCheckoutView />);

    expect(screen.getByText(/Google Pay, PhonePe, Paytm, BHIM/i)).toBeInTheDocument();
    expect(screen.getByText(/Debit & Credit Cards/i)).toBeInTheDocument();
    expect(screen.getByText(/Net Banking/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Pay with Razorpay/i }));

    expect(await screen.findByText("order_sbx_upi_01")).toBeInTheDocument();
    expect(screen.getByText(/Test \/ Sandbox Mode/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Refresh Authoritative Status/i }));
    expect(await screen.findByText(/Payment Confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/Method: UPI/i)).toBeInTheDocument();
  });

  it("renders Customer payment history without exposing internal fee rates", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      makeJsonResponse([
        {
          id: "pay-hist-1",
          contract_id: "ctr-1",
          milestone_id: "ms-1",
          payer_user_id: "u-c1",
          gateway_name: "razorpay",
          payment_method: "upi",
          gateway_order_id: "order_upi_99",
          gateway_payment_id: "pay_upi_99",
          gross_amount_minor: 500_000,
          platform_fee_minor: 0,
          tax_minor: 0,
          net_escrow_minor: 0,
          currency_code: "INR",
          status: "captured",
          captured_at: "2026-12-25T16:10:00Z",
          created_at: "2026-12-25T16:08:00Z",
        },
      ]),
    );

    render(<ClientPaymentsHistoryView />);
    expect(await screen.findByText("order_upi_99")).toBeInTheDocument();
    expect(screen.getByText("upi")).toBeInTheDocument();
    expect(screen.queryByText(/Net Escrow/i)).toBeNull();
  });

  it("renders Admin Payments console with method filtering and refund drawer", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/admin/payments")) {
        return makeJsonResponse({
          items: [
            {
              id: "pay-adm-1",
              contract_id: "ctr-1",
              milestone_id: "ms-1",
              payer_user_id: "u-c1",
              gateway_name: "razorpay",
              payment_method: "upi",
              gateway_order_id: "order_adm_upi_1",
              gateway_payment_id: "pay_adm_upi_1",
              gross_amount_minor: 1_000_000,
              platform_fee_minor: 100_000,
              tax_minor: 18_000,
              net_escrow_minor: 882_000,
              currency_code: "INR",
              status: "captured",
              captured_at: "2026-12-25T16:10:00Z",
              created_at: "2026-12-25T16:08:00Z",
            },
          ],
          total: 1,
          page: 1,
          page_size: 25,
          total_captured_minor: 1_000_000,
          total_pending_minor: 0,
          total_failed_minor: 0,
          total_refunded_minor: 0,
          counts_by_status: { captured: 1 },
          counts_by_method: { upi: 1 },
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminPaymentsView />);
    expect(await screen.findByText("Admin Payments Management")).toBeInTheDocument();
    expect(screen.getByText("order_adm_upi_1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Inspect/i }));
    expect(await screen.findByText(/Payment Transaction Details/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Execute Full Refund/i })).toBeInTheDocument();
  });
});
