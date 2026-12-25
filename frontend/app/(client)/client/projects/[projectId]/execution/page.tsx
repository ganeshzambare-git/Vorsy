import { ExecutionWorkspace } from "@/components/execution/execution-workspace";

export default async function ClientProjectExecutionPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ExecutionWorkspace mode="client" resourceId={projectId} />;
}
