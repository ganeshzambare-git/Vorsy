import Link from "next/link";
import { Camera, Code2, Zap } from "lucide-react";

import { CategoryCard } from "@/components/cards/marketplace-cards";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { Button } from "@/components/ui/button";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

const VERTICAL_ICONS = {
  electrical: Zap,
  "media-production": Camera,
  "it-solutions": Code2,
} as const;

export default function PublicServicesPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Home", href: APP_ROUTES.home }, { label: "Services" }]} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl">
            Three Official Service Verticals
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            VORKSY operates across three dedicated service verticals with admin moderation and
            milestone escrow protection.
          </p>
        </div>
        <Button asChild variant="teal" className="rounded-full">
          <Link href={APP_ROUTES.projects}>Explore Open Projects</Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {THREE_SERVICE_VERTICALS.map((vertical) => {
          const Icon = VERTICAL_ICONS[vertical.key];
          return (
            <CategoryCard
              key={vertical.key}
              href={vertical.href}
              icon={<Icon className="h-5 w-5" aria-hidden="true" />}
              title={vertical.title}
              description={vertical.summary}
              badgeLabel={vertical.deliveryModeLabel}
            />
          );
        })}
      </div>
    </div>
  );
}
