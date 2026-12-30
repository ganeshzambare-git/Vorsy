"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Lock, Star } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { ReviewDimensions, ReviewResponse } from "@/types/marketplace";

const DIMENSION_LABELS: { key: keyof ReviewDimensions; label: string }[] = [
  { key: "quality_of_work", label: "Quality of Work" },
  { key: "communication", label: "Communication" },
  { key: "timeliness", label: "Timeliness" },
  { key: "professionalism", label: "Professionalism" },
  { key: "value_for_money", label: "Value for Money" },
];

function MutualReviewInner({ projectId }: { projectId: string }) {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [contractId, setContractId] = React.useState(searchParams.get("contractId") ?? "");
  const [dimensions, setDimensions] = React.useState<ReviewDimensions>({
    quality_of_work: 5,
    communication: 5,
    timeliness: 5,
    professionalism: 5,
    value_for_money: 5,
  });
  const [comment, setComment] = React.useState("");
  const [reviews, setReviews] = React.useState<ReviewResponse[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    const trimmed = contractId.trim();
    if (!trimmed) return;
    let active = true;
    marketplaceApi
      .listContractReviews(trimmed)
      .then((list) => {
        if (!active) return;
        setReviews(list);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load contract reviews.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [contractId, reloadTick]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractId.trim()) {
      toast({
        variant: "destructive",
        title: "Contract ID required",
        description: "Enter or select a completed/approved contract UUID.",
      });
      return;
    }
    setSubmitting(true);
    setLoading(true);
    try {
      const created = await marketplaceApi.submitDirectReview({
        contract_id: contractId.trim(),
        dimensions,
        comment: comment.trim() || null,
      });
      toast({
        title: created.is_published ? "Mutual reviews published" : "Review submitted (Blind Mode)",
        description: created.is_published
          ? "Both parties have submitted and reviews are now visible."
          : "Your review stays hidden until your counterparty submits or 14 days elapse (BR-012).",
      });
      setComment("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setLoading(false);
      toast({
        variant: "destructive",
        title: "Unable to submit review",
        description: err instanceof Error ? err.message : "Verify contract eligibility.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8 px-4">
      <div>
        <p className="font-mono text-xs uppercase text-muted-foreground">
          Project {projectId.slice(0, 8)} · BR-012 Mutual Blind Review
        </p>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">
          Rate Contract Performance (5 Dimensions)
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reviews remain strictly blind until both parties submit or 14 days pass after first
          submission.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-border glass-panel-3d p-6 shadow-sm"
      >
        <div>
          <Label htmlFor="review-contract-id">Contract UUID</Label>
          <Input
            id="review-contract-id"
            value={contractId}
            onChange={(e) => setContractId(e.target.value)}
            placeholder="Paste Contract UUID (or open via ?contractId=...)"
            className="mt-1 font-mono text-xs"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {DIMENSION_LABELS.map(({ key, label }) => (
            <div key={key} className="rounded border border-border bg-brand-surface p-3">
              <div className="flex items-center justify-between">
                <Label htmlFor={`dim-${key}`} className="text-xs font-semibold text-brand-primary">
                  {label}
                </Label>
                <span className="font-mono text-xs font-bold text-teal-700">
                  {dimensions[key]} / 5
                </span>
              </div>
              <select
                id={`dim-${key}`}
                value={dimensions[key]}
                onChange={(e) =>
                  setDimensions((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full rounded border border-border glass-panel-3d px-2 py-1.5 text-sm"
              >
                {[5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    {v} {v === 1 ? "Star" : "Stars"}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div>
          <Label htmlFor="review-comment">Written Feedback (Optional)</Label>
          <Input
            id="review-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share objective feedback on execution, clarity, and delivery..."
            className="mt-1"
          />
        </div>

        <Button type="submit" disabled={submitting}>
          <Star className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {submitting ? "Submitting Review..." : "Submit 5-Dimension Review"}
        </Button>
      </form>

      {error ? <ErrorState title="Review lookup error" message={error} /> : null}

      <div className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-brand-primary">
          Published & Visible Contract Reviews ({reviews.length})
        </h2>
        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : reviews.length === 0 ? (
          <EmptyState
            title="No revealed reviews yet"
            description="Counterparty reviews stay concealed under BR-012 until both submit or the 14-day blind window closes."
          />
        ) : (
          reviews.map((rev) => (
            <div key={rev.id} className="space-y-2 rounded-lg border border-border glass-panel-3d p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-600">
                    {"★".repeat(rev.rating)} ({rev.rating}/5)
                  </span>
                  <StatusBadge status={rev.is_published ? "published" : "under_review"} />
                </div>
                {!rev.is_published ? (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Blind window ends{" "}
                    {rev.blind_window_ends_at
                      ? new Date(rev.blind_window_ends_at).toLocaleDateString()
                      : "in 14 days"}
                  </span>
                ) : null}
              </div>
              {rev.dimensions ? (
                <div className="flex flex-wrap gap-2 text-xs">
                  {DIMENSION_LABELS.map(({ key, label }) => (
                    <span
                      key={key}
                      className="rounded bg-slate-100 px-2 py-0.5 font-mono text-spatial-secondary"
                    >
                      {label}: {rev.dimensions?.[key] ?? rev.rating}/5
                    </span>
                  ))}
                </div>
              ) : null}
              {rev.comment ? <p className="text-sm text-brand-secondary">{rev.comment}</p> : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function MutualReviewView({ projectId }: { projectId: string }) {
  return (
    <React.Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <MutualReviewInner projectId={projectId} />
    </React.Suspense>
  );
}
