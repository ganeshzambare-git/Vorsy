import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ClientProfileView } from "@/components/client/client-profile-view";

export default function ClientProfilePage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Client", href: "/client/dashboard" }, { label: "Profile & Privacy" }]} />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">
          Client Profile & Contact Privacy
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your organization profile, Indian GSTIN details, and server-enforced contact sharing rules.
        </p>
      </div>
      <ClientProfileView />
    </div>
  );
}
