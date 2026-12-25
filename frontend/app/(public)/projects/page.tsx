import * as React from "react";

import { PublicProjectsView } from "@/components/discovery/public-projects-view";

export default function PublicProjectsPage() {
  return (
    <React.Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Loading project discovery...</div>}
    >
      <PublicProjectsView />
    </React.Suspense>
  );
}
