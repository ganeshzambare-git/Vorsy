import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ClientDashboardView } from "@/components/client/client-dashboard-view";

export default function ClientDashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Client" }, { label: "Dashboard" }]} />
      <ClientDashboardView />
    </div>
  );
}
