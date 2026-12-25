import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { AdminOverviewView } from "@/components/admin/admin-overview-view";

export default function AdminOverviewPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Overview" }]} />
      <AdminOverviewView />
    </div>
  );
}
