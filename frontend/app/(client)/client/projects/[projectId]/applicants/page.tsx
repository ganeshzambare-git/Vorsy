import { ClientApplicantsView } from "@/components/client/client-applicants-view";

export default async function ClientProjectApplicantsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ClientApplicantsView projectId={projectId} />;
}
