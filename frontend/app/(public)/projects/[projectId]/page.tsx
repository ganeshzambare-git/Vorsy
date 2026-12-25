import { PublicProjectDetailView } from "@/components/projects/public-project-detail-view";

export default async function PublicProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <PublicProjectDetailView projectId={projectId} />;
}
