import { Badge } from "@/components/ui/badge";
import type { StatusTone } from "@/types";

const STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  approved: { label: "Approved", tone: "success" },
  verified: { label: "Verified", tone: "success" },
  settled: { label: "Settled", tone: "success" },
  clean: { label: "Clean", tone: "success" },
  open: { label: "Open", tone: "info" },
  in_progress: { label: "In Progress", tone: "info" },
  funded: { label: "Funded", tone: "info" },
  pending: { label: "Pending", tone: "warning" },
  pending_review: { label: "Pending Review", tone: "warning" },
  changes_requested: { label: "Changes Requested", tone: "warning" },
  disputed: { label: "Disputed", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
  suspended: { label: "Suspended", tone: "danger" },
  infected: { label: "Blocked", tone: "danger" },
};

export function StatusBadge({ status }: { status: string }) {
  const mapped = STATUS_MAP[status.toLowerCase()] ?? {
    label: status.replace(/_/g, " "),
    tone: "neutral" as StatusTone,
  };
  return <Badge variant={mapped.tone}>{mapped.label}</Badge>;
}
