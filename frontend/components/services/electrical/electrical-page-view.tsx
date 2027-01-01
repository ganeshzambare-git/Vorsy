"use client";

import * as React from "react";

import { SponsorBanner } from "@/components/media/sponsor-banner";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ElectricalHero } from "@/components/services/electrical/electrical-hero";
import { ElectricalProjectForm } from "@/components/services/electrical/electrical-project-form";
import { ElectricalShowcase } from "@/components/services/electrical/electrical-showcase";
import { APP_ROUTES } from "@/lib/routes";
import type { ElectricalScale } from "@/lib/validation/services";

export function ElectricalPageView() {
  const [selectedScale, setSelectedScale] = React.useState<ElectricalScale | "">("");

  const handleRequestService = (scale: ElectricalScale) => {
    setSelectedScale(scale);
    if (typeof document !== "undefined") {
      const formEl = document.getElementById("electrical-project-form");
      if (formEl && typeof formEl.scrollIntoView === "function") {
        formEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  return (
    <div className="space-y-12 overflow-x-clip">
      <Breadcrumb
        items={[
          { label: "Home", href: APP_ROUTES.home },
          { label: "Services", href: APP_ROUTES.servicesHub },
          { label: "Electrical Services" },
        ]}
      />

      <ElectricalHero />

      <SponsorBanner serviceKey="electrical" />

      <ElectricalShowcase onSelectScale={handleRequestService} />

      <ElectricalProjectForm
        selectedScale={selectedScale}
        onSelectedScaleChange={setSelectedScale}
      />
    </div>
  );
}
