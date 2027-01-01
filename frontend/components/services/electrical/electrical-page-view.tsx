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
    <div className="relative left-1/2 -my-8 w-screen -translate-x-1/2 overflow-x-clip bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <Breadcrumb
          items={[
            { label: "Home", href: APP_ROUTES.home },
            { label: "Services", href: APP_ROUTES.servicesHub },
            { label: "Electrical Services" },
          ]}
        />
      </div>

      <ElectricalHero />

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <SponsorBanner serviceKey="electrical" />
      </div>

      <ElectricalShowcase onSelectScale={handleRequestService} />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <ElectricalProjectForm
          selectedScale={selectedScale}
          onSelectedScaleChange={setSelectedScale}
        />
      </div>
    </div>
  );
}
