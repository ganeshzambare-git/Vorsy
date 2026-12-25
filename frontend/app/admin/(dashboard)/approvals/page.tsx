import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { AdminApprovalsView } from "@/components/admin/admin-approvals-view";

export default function AdminApprovalsPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin", href: "/admin/overview" }, { label: "Approval Queue" }]} />
      <AdminApprovalsView />
    </div>
  );
}
