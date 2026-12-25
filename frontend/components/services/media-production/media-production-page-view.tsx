"use client";

import * as React from "react";

import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { CreativeProjectForm } from "@/components/services/media-production/creative-project-form";
import { MediaHero } from "@/components/services/media-production/media-hero";
import { MediaShowcaseSections } from "@/components/services/media-production/media-showcase-sections";
import { APP_ROUTES } from "@/lib/routes";
import type { MediaProjectType } from "@/lib/validation/services";

export function MediaProductionPageView() {
  const [projectType, setProjectType] = React.useState<MediaProjectType | "">("");
  const [remoteEditingOnly, setRemoteEditingOnly] = React.useState(false);

  const handleSelectProjectType = (
    type: MediaProjectType,
    options?: { enableRemote?: boolean },
  ) => {
    setProjectType(type);
    if (options?.enableRemote !== undefined) {
      setRemoteEditingOnly(options.enableRemote);
    }
    if (typeof document !== "undefined") {
      const formEl = document.getElementById("media-project-form");
      if (formEl && typeof formEl.scrollIntoView === "function") {
        formEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  return (
    <div className="space-y-12">
      <Breadcrumb
        items={[
          { label: "Home", href: APP_ROUTES.home },
          { label: "Services", href: APP_ROUTES.servicesHub },
          { label: "Video Editing, Ads & Photography" },
        ]}
      />

      <MediaHero />

      <MediaShowcaseSections onSelectProjectType={handleSelectProjectType} />

      <CreativeProjectForm
        projectType={projectType}
        onProjectTypeChange={setProjectType}
        remoteEditingOnly={remoteEditingOnly}
        onRemoteEditingOnlyChange={setRemoteEditingOnly}
      />
    </div>
  );
}
