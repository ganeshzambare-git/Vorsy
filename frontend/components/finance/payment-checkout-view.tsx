"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import { useAuthStore } from "@/stores/use-auth-store";
import type { PaymentOrderResponse, PaymentResponse } from "@/types/marketplace";

interface RazorpayCheckoutSuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: { color: string };
  handler: (response: RazorpayCheckoutSuccessPayload) => void | Promise<void>;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => { open: () => void };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const RAZORPAY_METHODS = [
  {
    id: "upi",
    title: "UPI (Intent & QR)",
    detail: "Google Pay, PhonePe, Paytm, BHIM, and compatible UPI apps",
    icon: Smartphone,
  },
  {
    id: "card",
    title: "Debit & Credit Cards",
    detail: "Visa, Mastercard, RuPay, and Maestro",
    icon: CreditCard,
  },
  {
    id: "netbanking",
    title: "Net Banking",
    detail: "Supported Indian retail & corporate banks",
    icon: Building2,
  },
  {
    id: "wallet",
    title: "Wallets",
    detail: "Merchant-enabled Razorpay wallet options",
    icon: Wallet,
  },
] as const;

export interface PaymentCheckoutViewProps {
  initialMilestoneId?: string;
}

export function PaymentCheckoutView({ initialMilestoneId = "" }: PaymentCheckoutViewProps) {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const authUser = useAuthStore((s) => s.user);

  const paramMilestoneId = searchParams.get("milestoneId") ?? initialMilestoneId;
  const [milestoneId, setMilestoneId] = React.useState(paramMilestoneId);
  const [order, setOrder] = React.useState<PaymentOrderResponse | null>(null);
  const [verifiedPayment, setVerifiedPayment] = React.useState<PaymentResponse | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [verifying, setVerifying] = React.useState(false);
  const [reconciling, setReconciling] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleInitializeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = milestoneId.trim();
    if (!trimmed) {
      setError("Enter a valid Milestone ID from your project execution page.");
      return;
    }
    setError(null);
    setCreating(true);
    setVerifiedPayment(null);
    try {
      const created = await marketplaceApi.createMilestonePaymentOrder({
        milestone_id: trimmed,
        provider: "razorpay",
      });
      setOrder(created);
      if (!created.sandbox_mode) {
        const loaded = await loadRazorpayCheckoutScript();
        if (loaded && window.Razorpay) {
          const rzpKey =
            process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || created.gateway_key_id;
          const rzp = new window.Razorpay({
            key: rzpKey,
            amount: created.gross_amount_minor,
            currency: created.currency_code,
            name: "VORKSY",
            description: "Project Milestone Payment",
            order_id: created.gateway_order_id,
            prefill: {
              name: authUser?.full_name ?? undefined,
              email: authUser?.email ?? undefined,
              contact: authUser?.phone_e164 ?? undefined,
            },
            theme: { color: "#081E36" },
            handler: async (response) => {
              setVerifying(true);
              try {
                const verified = await marketplaceApi.verifyPaymentCapture({
                  gateway_order_id: response.razorpay_order_id,
                  gateway_payment_id: response.razorpay_payment_id,
                  gateway_signature: response.razorpay_signature,
                });
                setVerifiedPayment(verified);
                toast({
                  title: "Payment verified",
                  description: "Your payment signature was verified by the backend.",
                  variant: "success",
                });
              } catch (verifyErr) {
                setError(
                  verifyErr instanceof ApiClientError
                    ? verifyErr.message
                    : "Backend signature verification failed.",
                );
              } finally {
                setVerifying(false);
              }
            },
            modal: {
              ondismiss: () => {
                toast({
                  title: "Checkout closed",
                  description: "You can resume or check payment status safely.",
                });
              },
            },
          });
          rzp.open();
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to initialize Razorpay payment order.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCheckStatus = async () => {
    if (!order) return;
    setReconciling(true);
    setError(null);
    try {
      const latest = await marketplaceApi.getPaymentStatus(order.payment_id, true);
      setVerifiedPayment(latest);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to reconcile payment status.",
      );
    } finally {
      setReconciling(false);
    }
  };

  if (authUser?.account_type === "freelancer") {
    return (
      <ErrorState
        title="Payment Checkout Restricted"
        message="Worker accounts cannot access customer milestone payment checkout."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Razorpay Milestone Checkout
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Amounts are calculated strictly by the backend and verified via HMAC signatures and
            signed webhooks.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/client/payments">View Payment History</Link>
        </Button>
      </div>

      {error ? (
        <ErrorState title="Checkout Error" message={error} onRetry={() => setError(null)} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-3">
          <h2 className="font-heading text-base font-bold text-brand-primary">
            Supported Payment Methods (via Razorpay)
          </h2>
          <p className="text-xs text-muted-foreground">
            Available methods reflect your merchant account settings in Razorpay (Test or Live mode)
            and device UPI app support.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {RAZORPAY_METHODS.map((method) => {
              const Icon = method.icon;
              return (
                <div
                  key={method.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-brand-surface/40 p-3"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-brand-primary">{method.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{method.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleInitializeOrder} className="space-y-4 border-t border-border pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="milestone-id-input">Approved Milestone Reference</Label>
              <Input
                id="milestone-id-input"
                placeholder="Milestone UUID from project execution"
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={creating || verifying} isLoading={creating}>
              Pay with Razorpay (UPI / Card / Netbanking)
            </Button>
          </form>
        </div>

        <div className="space-y-4 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-teal" aria-hidden="true" />
            <h2 className="font-heading text-base font-bold text-brand-primary">Order Summary</h2>
          </div>

          {!order ? (
            <p className="text-xs text-muted-foreground">
              Click &ldquo;Pay with Razorpay&rdquo; to generate an authoritative order and open
              Razorpay Checkout.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Order ID</span>
                <span className="font-mono font-semibold text-brand-primary">
                  {order.gateway_order_id}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Payable Amount</span>
                <span className="font-mono text-base font-bold tabular-nums text-brand-primary">
                  {formatMinorToInr(order.gross_amount_minor)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Mode</span>
                <Badge variant={order.sandbox_mode ? "warning" : "success"}>
                  {order.sandbox_mode ? "Test / Sandbox Mode" : "Live Razorpay"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Current Status</span>
                <StatusBadge status={verifiedPayment?.status ?? order.status} />
              </div>

              {verifying ? (
                <div className="flex items-center gap-2 rounded-lg bg-brand-surface p-2.5 text-brand-primary">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying Razorpay signature with server...</span>
                </div>
              ) : null}

              {verifiedPayment?.status === "captured" ? (
                <div className="flex items-center gap-2 rounded-lg border border-brand-teal/30 bg-brand-unlocked p-3 text-brand-primary">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-teal" />
                  <div>
                    <p className="font-semibold">Payment Confirmed</p>
                    {verifiedPayment.payment_method ? (
                      <p className="text-[11px] text-muted-foreground">
                        Method: {verifiedPayment.payment_method.toUpperCase()}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-2"
                disabled={reconciling}
                onClick={() => void handleCheckStatus()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? "animate-spin" : ""}`} />
                Refresh Authoritative Status
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
