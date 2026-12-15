import { Briefcase, FileText, Wallet } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";

export default function FreelancerDashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Freelancer" }, { label: "Overview" }]} />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">Freelancer Workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track proposals, active milestones, deliverable submissions, and settled payouts.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Submitted Proposals"
          value="0"
          hint="Active project applications"
          icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Milestones in Delivery"
          value="0"
          hint="Funded work items"
          icon={<FileText className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Settled Payouts"
          value="₹0.00"
          hint="Platform-disbursed earnings"
          icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
      <EmptyState
        title="Ready for proposals"
        description="Browse approved marketplace projects to submit proposals and build your verified track record."
      />
    </div>
  );
}
