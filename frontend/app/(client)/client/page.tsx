import { Briefcase, FileText, Wallet } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";

export default function ClientDashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Client" }, { label: "Overview" }]} />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">Client Workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage published projects, proposals, milestone approvals, and escrow funding.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Active Projects"
          value="0"
          hint="Pending moderation & live listings"
          icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Active Contracts"
          value="0"
          hint="Milestone-backed agreements"
          icon={<FileText className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Escrow Balance"
          value="₹0.00"
          hint="Protected milestone funds"
          icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
      <EmptyState
        title="No active projects yet"
        description="Your projects, shortlisted freelancers, and funded milestones will appear here."
      />
    </div>
  );
}
