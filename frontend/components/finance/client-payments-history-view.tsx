"use client";

import Link from "next/link";
import * as React from "react";
import { RefreshCw } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import { useAuthStore } from "@/stores/use-auth-store";
import type { PaymentResponse } from "@/types/marketplace";

export function ClientPaymentsHistoryView() {
  const authUser = useAuthStore((s) => s.user);
  const isWorkerRestricted = authUser?.account_type === "freelancer";
  const [payments, setPayments] = React.useState<PaymentResponse[]>([]);
  const [loading, setLoading] = React.useState(!isWorkerRestricted);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    if (isWorkerRestricted) return;
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.listMyPayments();
        if (!active) return;
        setPayments(res);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load payment records.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isWorkerRestricted, reloadTick]);

  if (isWorkerRestricted) {
    return (
      <ErrorState
        title="Payment History Restricted"
        message="Worker accounts cannot access customer payment history."
      />
    );
  }

  if (loading) return <Skeleton className="h-56 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Unable to load payments"
        message={error}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">My Payments</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your verified Razorpay project payments, methods, and receipts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/client/payments/checkout">New Payment</Link>
          </Button>
        </div>
      </div>

      {payments.length === 0 ? (
        <EmptyState
          title="No payments recorded yet"
          description="Once you fund an approved project milestone via Razorpay, your receipts will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border glass-panel-3d shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Order / Payment ID</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-brand-surface/40">
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(p.created_at).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    <div className="font-semibold text-brand-primary">
                      {p.gateway_order_id ?? p.id.slice(0, 8)}
                    </div>
                    {p.gateway_payment_id ? (
                      <div className="text-[11px] text-muted-foreground">
                        {p.gateway_payment_id}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 uppercase text-brand-primary">
                    {p.payment_method ?? p.gateway_name}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-brand-primary">
                    {formatMinorToInr(p.gross_amount_minor)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
