import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { FreelancerProfileView } from "@/components/freelancer/freelancer-profile-view";

export default function FreelancerProfilePage() {
  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Freelancer", href: "/freelancer/dashboard" },
          { label: "Profile & Portfolio" },
        ]}
      />
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">
          Freelancer Profile, Skills & Portfolio
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your trade headline, skills, service location, and malware-scanned work portfolio.
        </p>
      </div>
      <FreelancerProfileView />
    </div>
  );
}
