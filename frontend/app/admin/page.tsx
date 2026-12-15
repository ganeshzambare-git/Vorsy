import { FolderCheck, Shield, Users } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Moderation Queue" }]} />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">
          Administrative Governance
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Project moderation, KYC reviews, dispute arbitration, and immutable audit monitoring.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Moderation Queue"
          value="0"
          hint="Projects awaiting review"
          icon={<FolderCheck className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Open Disputes"
          value="0"
          hint="Escrow holds under review"
          icon={<Shield className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="Pending KYC"
          value="0"
          hint="Identity & payout checks"
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
      <EmptyState
        title="Moderation queue is clear"
        description="Pending project reviews, contact-access escalations, and dispute cases will surface here."
      />
    </div>
  );
}
