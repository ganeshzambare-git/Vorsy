"use client";

import * as React from "react";
import { CheckCircle2, FileText, ShieldAlert } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import type { AdminLedgerListResponse, LedgerEntryResponse } from "@/types/marketplace";

export function AdminLedgerView() {
  const [data, setData] = React.useState<AdminLedgerListResponse | null>(null);
  const [selectedEntry, setSelectedEntry] = React.useState<LedgerEntryResponse | null>(null);
  const [scope, setScope] = React.useState("");
  const [direction, setDirection] = React.useState("");
  const [paymentId, setPaymentId] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.adminListLedger({
          account_scope: scope || undefined,
          direction: direction || undefined,
          payment_id: paymentId.trim() || undefined,
          page,
          page_size: 25,
        });
        if (!active) return;
        setData(res);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load admin ledger.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [page, scope, direction, paymentId, reloadTick]);

  if (loading && !data) return <Skeleton className="h-64 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Admin Ledger unavailable"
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
            Immutable Double-Entry Ledger (Read-Only)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only financial journal protected by PostgreSQL immutability triggers.
          </p>
        </div>
        {data ? (
          <div className="flex items-center gap-2 rounded-full border border-brand-teal bg-brand-unlocked px-3.5 py-1.5 text-xs">
            {data.ledger_balanced ? (
              <CheckCircle2 className="h-4 w-4 text-brand-teal" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
            )}
            <span className="font-mono font-semibold text-brand-primary tabular-nums">
              Debits {formatMinorToInr(data.total_debits_minor, "INR")} = Credits{" "}
              {formatMinorToInr(data.total_credits_minor, "INR")}
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border glass-panel-3d p-4">
        <select
          aria-label="Filter account scope"
          value={scope}
          onChange={(e) => {
            setPage(1);
            setScope(e.target.value);
          }}
          className="rounded-md border border-border glass-panel-3d px-3 py-2 text-sm"
        >
          <option value="">All Account Scopes</option>
          <option value="client_funding">client_funding</option>
          <option value="platform_escrow">platform_escrow</option>
          <option value="platform_revenue">platform_revenue</option>
          <option value="tax_payable">tax_payable</option>
          <option value="freelancer_payable">freelancer_payable</option>
          <option value="refund_clearing">refund_clearing</option>
        </select>

        <select
          aria-label="Filter direction"
          value={direction}
          onChange={(e) => {
            setPage(1);
            setDirection(e.target.value);
          }}
          className="rounded-md border border-border glass-panel-3d px-3 py-2 text-sm"
        >
          <option value="">All Directions</option>
          <option value="debit">DEBIT</option>
          <option value="credit">CREDIT</option>
        </select>

        <Input
          value={paymentId}
          onChange={(e) => {
            setPage(1);
            setPaymentId(e.target.value);
          }}
          placeholder="Filter by Payment UUID..."
          className="max-w-xs font-mono text-xs"
        />
      </div>

      {!data || data.items.length === 0 ? (
        <EmptyState
          title="No ledger entries match"
          description="Adjust account scope or direction filters to inspect journal lines."
        />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-outline-variant glass-panel-3d shadow-sm">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-outline-variant bg-brand-surface">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold text-muted-foreground">
                    Reference
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-muted-foreground">
                    Account &amp; Description
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-muted-foreground">
                    Debit
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-muted-foreground">
                    Credit
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-muted-foreground">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.items.map((entry) => {
                  const isDebit = entry.direction.toLowerCase() === "debit";
                  return (
                    <tr key={entry.id} className="hover:bg-surface-low">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-brand-primary">
                        {entry.entry_group_id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
                          <span className="font-semibold text-brand-primary">{entry.description}</span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {entry.account_scope} · {new Date(entry.created_at).toLocaleString()}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-brand-primary tabular-nums">
                        {isDebit ? formatMinorToInr(entry.amount_minor, entry.currency_code) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-brand-teal tabular-nums">
                        {!isDebit ? formatMinorToInr(entry.amount_minor, entry.currency_code) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-full"
                          onClick={() => setSelectedEntry(entry)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Page {data.page} · Total {data.total} journal lines
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={data.page * data.page_size >= data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      <Drawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title="Journal Line Inspection"
        description="Read-only immutable ledger entry record."
      >
        {selectedEntry ? (
          <dl className="space-y-3 text-xs">
            <div className="rounded-xl border border-outline-variant bg-brand-surface p-3">
              <dt className="text-muted-foreground">Description</dt>
              <dd className="mt-0.5 text-sm font-semibold text-brand-primary">
                {selectedEntry.description}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-outline-variant p-3">
                <dt className="text-muted-foreground">Direction</dt>
                <dd className="mt-0.5 font-mono font-bold uppercase text-brand-primary">
                  {selectedEntry.direction}
                </dd>
              </div>
              <div className="rounded-xl border border-outline-variant p-3">
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="mt-0.5 font-mono font-bold text-brand-teal tabular-nums">
                  {formatMinorToInr(selectedEntry.amount_minor, selectedEntry.currency_code)}
                </dd>
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-outline-variant p-3 font-mono">
              <p>Entry ID: {selectedEntry.id}</p>
              <p>Group ID: {selectedEntry.entry_group_id}</p>
              <p>Scope: {selectedEntry.account_scope}</p>
              {selectedEntry.payment_id ? <p>Payment: {selectedEntry.payment_id}</p> : null}
              {selectedEntry.payout_id ? <p>Payout: {selectedEntry.payout_id}</p> : null}
              {selectedEntry.refund_id ? <p>Refund: {selectedEntry.refund_id}</p> : null}
              <p>Created: {new Date(selectedEntry.created_at).toLocaleString()}</p>
            </div>
          </dl>
        ) : null}
      </Drawer>
    </div>
  );
}
