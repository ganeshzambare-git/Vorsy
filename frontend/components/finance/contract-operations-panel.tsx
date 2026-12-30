"use client";

import * as React from "react";
import { ShieldAlert, Star } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { ContractExecutionDetailOut, ReviewResponse } from "@/types/marketplace";

export function ContractOperationsPanel({
  bundle,
  onRefresh,
}: {
  bundle: ContractExecutionDetailOut;
  mode: "client" | "freelancer";
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [reviews, setReviews] = React.useState<ReviewResponse[]>([]);
  const [rating, setRating] = React.useState("5");
  const [reviewComment, setReviewComment] = React.useState("");
  const [showDispute, setShowDispute] = React.useState(false);
  const [disputeReasonCode, setDisputeReasonCode] = React.useState("quality_deficiency");
  const [disputeDescription, setDisputeDescription] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    marketplaceApi
      .listContractReviews(bundle.contract_id)
      .then((res) => {
        if (active) setReviews(res);
      })
      .catch(() => {
        if (active) setReviews([]);
      });
    return () => {
      active = false;
    };
  }, [bundle.contract_id]);

  const canReview =
    bundle.contract_status === "completed" ||
    bundle.milestones.some((m) => m.status === "approved" || m.status === "released");

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disputeDescription.trim().length < 20) {
      toast({
        variant: "destructive",
        title: "Description required",
        description: "Provide at least 20 characters explaining the dispute.",
      });
      return;
    }
    setBusy(true);
    try {
      await marketplaceApi.openDispute({
        contract_id: bundle.contract_id,
        reason_code: disputeReasonCode,
        description: disputeDescription.trim(),
      });
      toast({
        title: "Formal dispute opened",
        description: "Both parties have 7 days to attach clean scanned evidence.",
      });
      setShowDispute(false);
      setDisputeDescription("");
      await onRefresh();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Dispute creation failed",
        description: err instanceof Error ? err.message : "Could not open dispute.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await marketplaceApi.submitContractReview(bundle.contract_id, {
        rating: Number(rating),
        comment: reviewComment.trim() || null,
      });
      toast({
        title: created.is_published ? "Mutual reviews published" : "Blind review recorded",
        description: created.is_published
          ? "Both party ratings are now live."
          : "Hidden until counterparty submits or 14-day blind window ends.",
      });
      setReviewComment("");
      const updated = await marketplaceApi.listContractReviews(bundle.contract_id);
      setReviews(updated);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Review submission error",
        description: err instanceof Error ? err.message : "Could not submit review.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border glass-panel-3d p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-heading text-base font-semibold text-brand-primary">
          Disputes &amp; Mutual Reviews
        </h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setShowDispute((v) => !v)}
        >
          <ShieldAlert className="mr-1.5 h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          Open Formal Dispute
        </Button>
      </div>

      {showDispute ? (
        <form onSubmit={handleOpenDispute} className="space-y-3 rounded-md border border-red-200 bg-red-50/40 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`disp-code-${bundle.contract_id}`} className="text-xs">
                Dispute Reason
              </Label>
              <select
                id={`disp-code-${bundle.contract_id}`}
                value={disputeReasonCode}
                onChange={(e) => setDisputeReasonCode(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
              >
                <option value="quality_deficiency">Quality Deficiency</option>
                <option value="missed_deadline">Missed Deadline</option>
                <option value="scope_disagreement">Scope Disagreement</option>
                <option value="non_payment">Non-Payment</option>
                <option value="safety_violation">Safety Violation</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor={`disp-desc-${bundle.contract_id}`} className="text-xs">
              Detailed Explanation (min 20 chars)
            </Label>
            <Input
              id={`disp-desc-${bundle.contract_id}`}
              value={disputeDescription}
              onChange={(e) => setDisputeDescription(e.target.value)}
              placeholder="Describe the contractual issue clearly; 7-day evidence window opens..."
              className="mt-1"
            />
          </div>
          <Button type="submit" size="sm" variant="destructive" disabled={busy}>
            Submit Dispute
          </Button>
        </form>
      ) : null}

      {canReview ? (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Mutual Blind Reviews (14-Day Window)
          </p>
          {reviews.length > 0 ? (
            <div className="space-y-2">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-md border border-border bg-brand-surface p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-semibold text-brand-primary">
                      <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      {rev.rating} / 5
                    </span>
                    <StatusBadge status={rev.is_published ? "published" : "pending"} />
                  </div>
                  {rev.comment ? <p className="mt-1 text-brand-secondary">{rev.comment}</p> : null}
                </div>
              ))}
            </div>
          ) : null}

          <form onSubmit={handleSubmitReview} className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <Label htmlFor={`rev-rating-${bundle.contract_id}`} className="text-xs">
                Rating (1–5)
              </Label>
              <select
                id={`rev-rating-${bundle.contract_id}`}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
              >
                <option value="5">5 - Excellent</option>
                <option value="4">4 - Good</option>
                <option value="3">3 - Acceptable</option>
                <option value="2">2 - Below Expectations</option>
                <option value="1">1 - Unsatisfactory</option>
              </select>
            </div>
            <div className="sm:col-span-7">
              <Label htmlFor={`rev-comment-${bundle.contract_id}`} className="text-xs">
                Feedback Comment (optional)
              </Label>
              <Input
                id={`rev-comment-${bundle.contract_id}`}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share constructive feedback (hidden until counterparty reviews or 14 days pass)"
                className="mt-1"
              />
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" size="sm" disabled={busy} className="w-full">
                Post Review
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
