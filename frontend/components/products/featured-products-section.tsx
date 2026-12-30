"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowRight, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { productsApi } from "@/lib/api/products";
import { SITE_CONFIG } from "@/config/navigation";
import type { ProductPublicResponse } from "@/types/marketplace";

export function FeaturedProductsSection({
  categorySlug,
  heading = "Featured VORKSY Solutions & Products",
}: {
  categorySlug?: string;
  heading?: string;
}) {
  const [items, setItems] = React.useState<ProductPublicResponse[]>([]);

  React.useEffect(() => {
    let active = true;
    productsApi
      .listPublicProducts({
        category_slug: categorySlug,
        featured_only: true,
        limit: 6,
      })
      .then((res) => {
        if (active) setItems(res);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, [categorySlug]);

  if (items.length === 0) return null;

  const apiOrigin = SITE_CONFIG.apiBaseUrl.replace(/\/api\/v1\/?$/, "");

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8" aria-label={heading}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-unlocked px-3 py-1 text-xs font-semibold text-brand-teal">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Featured Showcase
          </span>
          <h2 className="mt-3 font-heading text-2xl font-bold text-brand-primary sm:text-3xl">
            {heading}
          </h2>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const imgSrc = item.main_image_url
            ? item.main_image_url.startsWith("http")
              ? item.main_image_url
              : `${apiOrigin}${item.main_image_url}`
            : null;
          return (
            <article
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-border glass-panel-3d shadow-sm transition-shadow hover:shadow-md"
            >
              <div>
                {imgSrc ? (
                  <div className="aspect-[16/10] w-full overflow-hidden bg-brand-surface">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgSrc}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}
                <div className="space-y-2.5 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{item.category_name}</Badge>
                    {item.brand ? <Badge variant="neutral">{item.brand}</Badge> : null}
                  </div>
                  <h3 className="font-heading text-lg font-bold text-brand-primary">
                    {item.featured_heading || item.title}
                  </h3>
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {item.featured_description || item.short_description || item.description}
                  </p>
                  {item.highlights ? (
                    <p className="line-clamp-2 text-xs font-medium text-brand-teal">
                      {item.highlights}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="border-t border-border px-5 py-3.5">
                <Button asChild variant="outline" size="sm" className="w-full justify-between">
                  <Link href={`/products/${encodeURIComponent(item.slug)}`}>
                    <span>View Details</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
