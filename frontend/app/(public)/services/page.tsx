import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { StatusBadge } from "@/components/shared/status-badge";

const SAMPLE_CATEGORIES = [
  { name: "Software & Cloud Engineering", mode: "Remote" },
  { name: "Product & Brand Design", mode: "Remote" },
  { name: "Architecture & Field Inspection", mode: "Onsite / Hybrid" },
  { name: "Finance, Legal & Compliance", mode: "Remote / Onsite" },
];

export default function PublicServicesPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Service Categories" }]} />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">Service Categories</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Multi-service taxonomy supporting both remote digital delivery and local on-site services.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {SAMPLE_CATEGORIES.map((category) => (
          <div key={category.name} className="rounded-lg border border-border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-semibold text-brand-primary">
                {category.name}
              </h2>
              <StatusBadge status="active" />
            </div>
            <p className="mt-2 font-mono text-xs text-muted-foreground">Mode: {category.mode}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
