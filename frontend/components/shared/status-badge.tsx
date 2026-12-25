import { Badge } from "@/components/ui/badge";
import type { StatusTone } from "@/types";

const STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  approved: { label: "Approved", tone: "success" },
  approve: { label: "Approved", tone: "success" },
  published: { label: "Published", tone: "success" },
  accepted: { label: "Accepted", tone: "success" },
  completed: { label: "Completed", tone: "success" },
  fully_staffed: { label: "Fully Staffed", tone: "success" },
  verified: { label: "Verified", tone: "success" },
  available: { label: "Available", tone: "success" },
  settled: { label: "Settled", tone: "success" },
  clean: { label: "Clean", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  planned: { label: "Planned", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
  unavailable: { label: "Unavailable", tone: "neutral" },
  open: { label: "Open", tone: "info" },
  shortlisted: { label: "Shortlisted", tone: "info" },
  offered: { label: "Offered", tone: "info" },
  partially_filled: { label: "Partially Filled", tone: "info" },
  in_progress: { label: "In Progress", tone: "info" },
  funded: { label: "Funded", tone: "info" },
  scanning: { label: "Scanning", tone: "info" },
  submitted: { label: "Submitted", tone: "warning" },
  pending: { label: "Pending", tone: "warning" },
  pending_review: { label: "Pending Review", tone: "warning" },
  under_review: { label: "Under Review", tone: "warning" },
  limited: { label: "Limited", tone: "warning" },
  changes_requested: { label: "Changes Requested", tone: "warning" },
  request_changes: { label: "Changes Requested", tone: "warning" },
  disputed: { label: "Disputed", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
  reject: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
  suspended: { label: "Suspended", tone: "danger" },
  infected: { label: "Blocked (Infected)", tone: "danger" },
  failed: { label: "Scan Failed", tone: "danger" },
};

export function StatusBadge({ status }: { status: string }) {
  const mapped = STATUS_MAP[status.toLowerCase()] ?? {
    label: status.replace(/_/g, " "),
    tone: "neutral" as StatusTone,
  };
  return <Badge variant={mapped.tone}>{mapped.label}</Badge>;
}
