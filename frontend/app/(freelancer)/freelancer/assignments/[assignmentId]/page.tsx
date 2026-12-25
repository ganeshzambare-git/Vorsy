import { ExecutionWorkspace } from "@/components/execution/execution-workspace";

export default async function FreelancerAssignmentDetailPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  return <ExecutionWorkspace mode="freelancer" resourceId={assignmentId} />;
}
