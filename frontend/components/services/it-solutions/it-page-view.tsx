"use client";

import * as React from "react";

import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ItHero } from "@/components/services/it-solutions/it-hero";
import { ItProjectForm } from "@/components/services/it-solutions/it-project-form";
import { ItShowcaseSections } from "@/components/services/it-solutions/it-showcase-sections";
import { APP_ROUTES } from "@/lib/routes";
import type { ItSolutionCategory } from "@/lib/validation/services";

export function ItPageView() {
  const [solutionCategory, setSolutionCategory] = React.useState<ItSolutionCategory | "">("");

  const handleSelectSolution = (category: ItSolutionCategory) => {
    setSolutionCategory(category);
    if (typeof document !== "undefined") {
      const formEl = document.getElementById("it-project-form");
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
          { label: "IT Freelancing & Enterprise Solutions" },
        ]}
      />

      <ItHero />

      <ItShowcaseSections onSelectSolution={handleSelectSolution} />

      <ItProjectForm
        solutionCategory={solutionCategory}
        onSolutionCategoryChange={setSolutionCategory}
      />
    </div>
  );
}
