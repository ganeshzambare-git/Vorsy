import * as React from "react";

import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ProjectWizard } from "@/components/projects/project-wizard";
import { Skeleton } from "@/components/ui/skeleton";

export default function NewProjectWizardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Client", href: "/client/dashboard" },
          { label: "8-Step Project Wizard" },
        ]}
      />
      <React.Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        }
      >
        <ProjectWizard />
      </React.Suspense>
    </div>
  );
}
