import { MutualReviewView } from "@/components/finance/mutual-review-view";

export default async function ProjectMutualReviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <MutualReviewView projectId={projectId} />;
}
