"use client";

import * as React from "react";

import { SearchInput } from "@/components/forms/search-input";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";

export default function PublicProjectsPage() {
  const [query, setQuery] = React.useState("");

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Browse Projects" }]} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">Open Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Moderated client projects across digital and on-site service categories.
          </p>
        </div>
        <StatusBadge status="approved" />
      </div>

      <SearchInput value={query} onChange={setQuery} className="max-w-md" />

      <EmptyState
        title="Marketplace Catalog Ready"
        description={
          query
            ? `No live listings matched "${query}" yet. Project publishing endpoints will connect in the next block.`
            : "Approved public projects will list here once project publishing workflows are enabled."
        }
      />
    </div>
  );
}
