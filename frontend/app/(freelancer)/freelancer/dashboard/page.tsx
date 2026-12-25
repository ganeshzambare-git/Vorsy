import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { FreelancerDashboardView } from "@/components/freelancer/freelancer-dashboard-view";

export default function FreelancerDashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Freelancer" }, { label: "Dashboard" }]} />
      <FreelancerDashboardView />
    </div>
  );
}
