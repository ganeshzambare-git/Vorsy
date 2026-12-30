"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import type { AdminPaymentListResponse, PaymentResponse } from "@/types/marketplace";

export function AdminPaymentsView() {
  const { toast } = useToast();
  const [data, setData] = React.useState<AdminPaymentListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [methodFilter, setMethodFilter] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [selected, setSelected] = React.useState<PaymentResponse | null>(null);
  const [refundReason, setRefundReason] = React.useState("");
  const [refundBusy, setRefundBusy] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.adminListPayments({
          search: search || undefined,
          status: statusFilter || undefined,
          payment_method: methodFilter || undefined,
          date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
          date_to: dateTo ? `${dateTo}T23:59:59Z` : undefined,
          page,
          page_size: 25,
        });
        if (!active) return;
        setData(res);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load Admin Payments.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [search, statusFilter, methodFilter, dateFrom, dateTo, page, reloadTick]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const csvText = await marketplaceApi.adminDownloadPaymentsCsv({
        search: search || undefined,
        status: statusFilter || undefined,
        payment_method: methodFilter || undefined,
        date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
        date_to: dateTo ? `${dateTo}T23:59:59Z` : undefined,
      });
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vorksy-payments.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "CSV exported", description: "Filtered payment records downloaded." });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Export failed",
        description: err instanceof Error ? err.message : "Unable to export CSV.",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleIssueRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (refundReason.trim().length < 5) {
      toast({
        variant: "destructive",
        title: "Refund reason required",
        description: "Provide at least 5 characters.",
      });
      return;
    }
    setRefundBusy(true);
    try {
      await marketplaceApi.adminIssueRefund({
        payment_id: selected.id,
        reason: refundReason.trim(),
      });
      toast({ title: "Refund processed", description: "Refund and ledger entries recorded." });
      setRefundReason("");
      setSelected(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Refund rejected",
        description:
          err instanceof ApiClientError
            ? err.message
            : "Requires finance:manage permission and active 5m MFA step-up.",
      });
    } finally {
      setRefundBusy(false);
    }
  };

  if (loading && !data) return <Skeleton className="h-64 w-full" />;
  if (error && !data) {
    return (
      <ErrorState
        title="Admin Payments unavailable"
        message={error}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Admin Payments Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor Razorpay transactions, UPI/Card/Netbanking methods, statuses, and admin refunds.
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
          <Button
            type="button"
            size="sm"
            disabled={exporting}
            isLoading={exporting}
            onClick={() => void handleExportCsv()}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Captured Total"
            value={formatMinorToInr(data.total_captured_minor)}
            hint={`${data.counts_by_status.captured ?? 0} transactions`}
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Pending / Authorized"
            value={formatMinorToInr(data.total_pending_minor)}
            hint={`${(data.counts_by_status.pending ?? 0) + (data.counts_by_status.initiated ?? 0)} open`}
            icon={<Clock className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Failed"
            value={formatMinorToInr(data.total_failed_minor)}
            hint={`${data.counts_by_status.failed ?? 0} attempts`}
            icon={<AlertCircle className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Refunded"
            value={formatMinorToInr(data.total_refunded_minor)}
            hint={`${(data.counts_by_status.refunded ?? 0) + (data.counts_by_status.partially_refunded ?? 0)} refunds`}
            icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      ) : null}

      <div className="grid gap-3 rounded-xl border border-border glass-panel-3d p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label htmlFor="admin-pay-search">Search Reference</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="admin-pay-search"
              placeholder="Order or Payment ID"
              className="pl-8"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="admin-pay-status">Status</Label>
          <select
            id="admin-pay-status"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">All Statuses</option>
            <option value="captured">Captured</option>
            <option value="pending">Pending / Authorized</option>
            <option value="initiated">Initiated</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
            <option value="partially_refunded">Partially Refunded</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="admin-pay-method">Method</Label>
          <select
            id="admin-pay-method"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={methodFilter}
            onChange={(e) => {
              setPage(1);
              setMethodFilter(e.target.value);
            }}
          >
            <option value="">All Methods</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="netbanking">Net Banking</option>
            <option value="wallet">Wallet</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="admin-pay-from">From Date</Label>
          <Input
            id="admin-pay-from"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="admin-pay-to">To Date</Label>
          <Input
            id="admin-pay-to"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(1);
              setDateTo(e.target.value);
            }}
          />
        </div>
      </div>

      {!data || data.items.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Adjust filters or date range to inspect payment records."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border glass-panel-3d shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Gateway Ref</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Fee + GST</th>
                <th className="px-4 py-3 text-right">Net Escrow</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((p) => (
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
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                    {formatMinorToInr(p.gross_amount_minor)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-muted-foreground">
                    {formatMinorToInr(p.platform_fee_minor + p.tax_minor)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-brand-teal">
                    {formatMinorToInr(p.net_escrow_minor)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelected(p);
                        setRefundReason("");
                      }}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Payment Transaction Details"
        description={selected ? `Order ${selected.gateway_order_id ?? selected.id}` : undefined}
      >
        {selected ? (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded-lg border border-border bg-brand-surface/50 p-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Internal Payment ID</span>
                <span className="font-mono">{selected.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Customer User ID</span>
                <span className="font-mono">{selected.payer_user_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Method</span>
                <span className="font-semibold uppercase">
                  {selected.payment_method ?? selected.gateway_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gross Amount</span>
                <span className="font-mono font-bold">
                  {formatMinorToInr(selected.gross_amount_minor)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <StatusBadge status={selected.status} />
              </div>
            </div>

            {selected.status === "captured" || selected.status === "partially_refunded" ? (
              <form onSubmit={handleIssueRefund} className="space-y-3 border-t border-border pt-3">
                <h3 className="font-heading text-sm font-bold text-brand-primary">
                  Issue Admin Refund
                </h3>
                <div className="space-y-1">
                  <Label htmlFor="admin-refund-reason">Refund Reason</Label>
                  <Input
                    id="admin-refund-reason"
                    placeholder="Document reason for refund..."
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="destructive" size="sm" isLoading={refundBusy}>
                  Execute Full Refund
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
