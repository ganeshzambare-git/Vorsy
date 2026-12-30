import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Layers } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/config/navigation";
import type { ProductPublicResponse } from "@/types/marketplace";

async function fetchPublicProduct(slug: string): Promise<ProductPublicResponse | null> {
  try {
    const res = await fetch(
      `${SITE_CONFIG.apiBaseUrl}/products/${encodeURIComponent(slug)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    return (await res.json()) as ProductPublicResponse;
  } catch {
    return null;
  }
}

export default async function PublicProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await fetchPublicProduct(slug);
  if (!product) {
    notFound();
  }

  const apiOrigin = SITE_CONFIG.apiBaseUrl.replace(/\/api\/v1\/?$/, "");

  return (
    <div className="flex min-h-screen flex-col bg-brand-surface">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-teal hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to VORKSY
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {product.images.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {product.images.map((img) => {
                  const src = img.processed_url.startsWith("http")
                    ? img.processed_url
                    : `${apiOrigin}${img.processed_url}`;
                  return (
                    <div
                      key={img.id}
                      className={`overflow-hidden rounded-2xl border border-border glass-panel-3d shadow-sm ${
                        img.is_primary ? "sm:col-span-2" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={img.alt_text || product.title}
                        className="h-full max-h-96 w-full object-cover"
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-border glass-panel-3d text-sm text-muted-foreground">
                No product images published yet.
              </div>
            )}
          </div>

          <div className="space-y-5 rounded-2xl border border-border glass-panel-3d p-6 shadow-sm lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{product.category_name}</Badge>
              {product.brand ? <Badge variant="neutral">{product.brand}</Badge> : null}
              {product.featured ? <Badge variant="success">Featured</Badge> : null}
            </div>

            <h1 className="font-heading text-2xl font-bold text-brand-primary">{product.title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {product.full_description || product.description}
            </p>

            {product.highlights ? (
              <div className="rounded-xl bg-brand-unlocked p-4 text-xs text-brand-primary">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-brand-teal">
                  <CheckCircle2 className="h-4 w-4" />
                  Highlights
                </p>
                <p className="whitespace-pre-line">{product.highlights}</p>
              </div>
            ) : null}

            {product.features ? (
              <div className="space-y-1">
                <h2 className="font-heading text-sm font-bold text-brand-primary">Features</h2>
                <p className="whitespace-pre-line text-xs text-muted-foreground">
                  {product.features}
                </p>
              </div>
            ) : null}

            {product.technical_specifications ? (
              <div className="space-y-1 border-t border-border pt-4">
                <h2 className="flex items-center gap-1.5 font-heading text-sm font-bold text-brand-primary">
                  <Layers className="h-4 w-4 text-brand-teal" />
                  Technical Specifications
                </h2>
                <p className="whitespace-pre-line text-xs text-muted-foreground">
                  {product.technical_specifications}
                </p>
              </div>
            ) : null}

            <div className="border-t border-border pt-4">
              <Button asChild className="w-full">
                <Link href={`/services/${product.category_slug}`}>
                  Request Service Inquiry in {product.category_name}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
