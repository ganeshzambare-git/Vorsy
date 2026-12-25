import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { AdminProjectInspector } from "@/components/admin/admin-project-inspector";

export default async function AdminProjectInspectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Admin", href: "/admin/overview" },
          { label: "Approval Queue", href: "/admin/approvals" },
          { label: "Project Inspector" },
        ]}
      />
      <AdminProjectInspector projectId={projectId} />
    </div>
  );
}
