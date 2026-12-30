"use client";

import * as React from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { productsApi, watermarksApi } from "@/lib/api/products";
import type {
  ProductCategoryResponse,
  ProductDashboardStatsResponse,
  ProductListResponse,
  ProductResponse,
  WatermarkConfigResponse,
} from "@/types/marketplace";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function AdminProductsView() {
  const { toast } = useToast();
  const [stats, setStats] = React.useState<ProductDashboardStatsResponse | null>(null);
  const [categories, setCategories] = React.useState<ProductCategoryResponse[]>([]);
  const [wmConfigs, setWmConfigs] = React.useState<WatermarkConfigResponse[]>([]);
  const [list, setList] = React.useState<ProductListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  // Filters
  const [search, setSearch] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [featuredOnly, setFeaturedOnly] = React.useState<string>("");
  const [sortBy, setSortBy] = React.useState("updated_desc");
  const [page, setPage] = React.useState(1);

  // Drawer state (create / edit / media)
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductResponse | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  // Form fields
  const [formCategory, setFormCategory] = React.useState("");
  const [formWatermarkId, setFormWatermarkId] = React.useState("");
  const [formTitle, setFormTitle] = React.useState("");
  const [formSku, setFormSku] = React.useState("");
  const [formBrand, setFormBrand] = React.useState("");
  const [formShortDesc, setFormShortDesc] = React.useState("");
  const [formDesc, setFormDesc] = React.useState("");
  const [formFullDesc, setFormFullDesc] = React.useState("");
  const [formHighlights, setFormHighlights] = React.useState("");
  const [formSpecs, setFormSpecs] = React.useState("");
  const [formFeatures, setFormFeatures] = React.useState("");
  const [formAdminNotes, setFormAdminNotes] = React.useState("");
  const [formStatus, setFormStatus] = React.useState<"draft" | "published" | "archived">("draft");
  const [formFeatured, setFormFeatured] = React.useState(false);
  const [formFeaturedOrder, setFormFeaturedOrder] = React.useState(0);
  const [formFeaturedHeading, setFormFeaturedHeading] = React.useState("");
  const [formFeaturedDesc, setFormFeaturedDesc] = React.useState("");
  const [altText, setAltText] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [st, cats, wms, prods] = await Promise.all([
          productsApi.getStats(),
          productsApi.listCategories(),
          watermarksApi.listConfigs().catch(() => [] as WatermarkConfigResponse[]),
          productsApi.listProducts({
            search: search.trim() || undefined,
            category_id: categoryId || undefined,
            status: statusFilter || undefined,
            featured: featuredOnly === "" ? undefined : featuredOnly === "true",
            sort_by: sortBy,
            page,
            page_size: 15,
          }),
        ]);
        if (!active) return;
        setStats(st);
        setCategories(cats);
        setWmConfigs(wms);
        setList(prods);
        setError(null);
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError ? err.message : "Failed to load admin product catalog.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [search, categoryId, statusFilter, featuredOnly, sortBy, page, reloadTick]);

  const openCreateDrawer = () => {
    setEditing(null);
    setFormCategory(categories[0]?.id ?? "");
    setFormWatermarkId("");
    setFormTitle("");
    setFormSku("");
    setFormBrand("");
    setFormShortDesc("");
    setFormDesc("");
    setFormFullDesc("");
    setFormHighlights("");
    setFormSpecs("");
    setFormFeatures("");
    setFormAdminNotes("");
    setFormStatus("draft");
    setFormFeatured(false);
    setFormFeaturedOrder(0);
    setFormFeaturedHeading("");
    setFormFeaturedDesc("");
    setDrawerOpen(true);
  };

  const openEditDrawer = (p: ProductResponse) => {
    setEditing(p);
    setFormCategory(p.category_id);
    setFormWatermarkId(p.watermark_config_id ?? "");
    setFormTitle(p.title);
    setFormSku(p.sku ?? "");
    setFormBrand(p.brand ?? "");
    setFormShortDesc(p.short_description ?? "");
    setFormDesc(p.description);
    setFormFullDesc(p.full_description ?? "");
    setFormHighlights(p.highlights ?? "");
    setFormSpecs(p.technical_specifications ?? "");
    setFormFeatures(p.features ?? "");
    setFormAdminNotes(p.admin_notes ?? "");
    setFormStatus((p.status as "draft" | "published" | "archived") ?? "draft");
    setFormFeatured(p.featured);
    setFormFeaturedOrder(p.featured_order);
    setFormFeaturedHeading(p.featured_heading ?? "");
    setFormFeaturedDesc(p.featured_description ?? "");
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCategory || !formTitle.trim() || !formDesc.trim()) {
      toast({
        title: "Missing required fields",
        description: "Category, product title, and description are required.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        category_id: formCategory,
        watermark_config_id: formWatermarkId || null,
        title: formTitle.trim(),
        sku: formSku.trim() || null,
        brand: formBrand.trim() || null,
        short_description: formShortDesc.trim() || null,
        description: formDesc.trim(),
        full_description: formFullDesc.trim() || null,
        highlights: formHighlights.trim() || null,
        technical_specifications: formSpecs.trim() || null,
        features: formFeatures.trim() || null,
        admin_notes: formAdminNotes.trim() || null,
        status: formStatus,
        featured: formFeatured,
        featured_order: Number(formFeaturedOrder) || 0,
        featured_heading: formFeaturedHeading.trim() || null,
        featured_description: formFeaturedDesc.trim() || null,
      };
      const saved = editing
        ? await productsApi.updateProduct(editing.id, payload)
        : await productsApi.createProduct(payload);
      setEditing(saved);
      setReloadTick((t) => t + 1);
      toast({
        title: editing ? "Product updated" : "Product created",
        description: `${saved.title} saved cleanly.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof ApiClientError ? err.message : "Could not save product.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!editing || !files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
          throw new Error(`${file.name}: Only JPEG, PNG, and WebP images are supported.`);
        }
        if (file.size > MAX_IMAGE_BYTES) {
          throw new Error(`${file.name}: File exceeds 10 MB upload limit.`);
        }
        await productsApi.uploadProductImage(editing.id, file, {
          alt_text: altText.trim() || editing.title,
          is_primary: editing.images.length === 0,
        });
      }
      const refreshed = await productsApi.getProduct(editing.id);
      setEditing(refreshed);
      setAltText("");
      setReloadTick((t) => t + 1);
      toast({
        title: "Images processed & watermarked",
        description: "Original files preserved privately; watermarked derivatives generated.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Image upload failed",
        description:
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Upload error.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleQuickAction = async (
    action: () => Promise<ProductResponse>,
    successMsg: string,
  ) => {
    try {
      const updated = await action();
      if (editing?.id === updated.id) setEditing(updated);
      setReloadTick((t) => t + 1);
      toast({ title: "Updated", description: successMsg, variant: "success" });
    } catch (err) {
      toast({
        title: "Action failed",
        description: err instanceof ApiClientError ? err.message : "Could not update product.",
        variant: "destructive",
      });
    }
  };

  if (loading) return <Skeleton className="h-72 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Unable to load Admin Products"
        message={error}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Featured Product Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create, watermark, feature, and publish VORKSY showcase products cleanly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button type="button" size="sm" onClick={openCreateDrawer}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Product
          </Button>
        </div>
      </div>

      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <MetricCard
            label="Total Products"
            value={String(stats.total_products)}
            hint={`${stats.recently_updated_count} updated (7d)`}
            icon={<Layers className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Published"
            value={String(stats.published_products)}
            hint={`${stats.draft_products} drafts`}
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Featured"
            value={String(stats.featured_products)}
            hint="Public showcase"
            icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Missing Images"
            value={String(stats.missing_images_count)}
            hint="Need media upload"
            icon={<ImagePlus className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Watermark Errors"
            value={String(stats.watermark_errors_count)}
            hint="Processing alerts"
            icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      ) : null}

      <div className="grid gap-3 rounded-xl border border-border glass-panel-3d p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label htmlFor="prod-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="prod-search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Title, SKU, brand..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="prod-cat">Category</Label>
          <select
            id="prod-cat"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="prod-status">Status</Label>
          <select
            id="prod-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
          >
            <option value="">All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="prod-featured">Featured</Label>
          <select
            id="prod-featured"
            value={featuredOnly}
            onChange={(e) => {
              setFeaturedOnly(e.target.value);
              setPage(1);
            }}
            className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
          >
            <option value="">All</option>
            <option value="true">Featured Only</option>
            <option value="false">Not Featured</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="prod-sort">Sort</Label>
          <select
            id="prod-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
          >
            <option value="updated_desc">Recently Updated</option>
            <option value="featured_order">Featured Order</option>
            <option value="title_asc">Title A–Z</option>
            <option value="created_desc">Newest First</option>
          </select>
        </div>
      </div>

      {!list || list.items.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Create your first product showcase entry or adjust your active filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border glass-panel-3d shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Images</th>
                <th className="px-4 py-3">Featured</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.items.map((p) => (
                <tr key={p.id} className="hover:bg-brand-surface/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-brand-primary">{p.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {p.brand ? `${p.brand} · ` : ""}
                      {p.sku ?? p.slug}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{p.category_name}</td>
                  <td className="px-4 py-3 font-mono">{p.image_count}</td>
                  <td className="px-4 py-3">
                    {p.featured ? (
                      <Badge variant="info">Featured #{p.featured_order}</Badge>
                    ) : (
                      <span className="text-muted-foreground">Standard</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDrawer(p)}
                      >
                        Edit / Media
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void handleQuickAction(
                            () =>
                              p.featured
                                ? productsApi.unfeatureProduct(p.id)
                                : productsApi.featureProduct(p.id),
                            p.featured ? "Removed from featured." : "Marked as featured.",
                          )
                        }
                      >
                        <Star className="mr-1 h-3 w-3" />
                        {p.featured ? "Unfeature" : "Feature"}
                      </Button>
                      {p.status === "published" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void handleQuickAction(
                              () => productsApi.unpublishProduct(p.id),
                              "Reverted to draft.",
                            )
                          }
                        >
                          <EyeOff className="mr-1 h-3 w-3" />
                          Unpublish
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void handleQuickAction(
                              () => productsApi.publishProduct(p.id),
                              "Published to website.",
                            )
                          }
                        >
                          <Eye className="mr-1 h-3 w-3" />
                          Publish
                        </Button>
                      )}
                      {p.status !== "archived" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void handleQuickAction(
                              () => productsApi.archiveProduct(p.id),
                              "Product archived.",
                            )
                          }
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit Product: ${editing.title}` : "Create New Product"}
        description="Showcase catalog only — public responses never expose financial or internal fields."
      >
        <div className="space-y-6 text-xs">
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="pf-cat">Category *</Label>
                <select
                  id="pf-cat"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                  required
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pf-wm">Watermark Rule</Label>
                <select
                  id="pf-wm"
                  value={formWatermarkId}
                  onChange={(e) => setFormWatermarkId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="">Default Service / VORKSY Rule</option>
                  {wmConfigs.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.publication_status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-title">Product Title *</Label>
              <Input
                id="pf-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="pf-brand">Brand</Label>
                <Input
                  id="pf-brand"
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pf-sku">Reference / SKU</Label>
                <Input id="pf-sku" value={formSku} onChange={(e) => setFormSku(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-short">Short Description</Label>
              <Input
                id="pf-short"
                value={formShortDesc}
                onChange={(e) => setFormShortDesc(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-desc">Description *</Label>
              <Textarea
                id="pf-desc"
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-highlights">Highlights</Label>
              <Textarea
                id="pf-highlights"
                rows={2}
                value={formHighlights}
                onChange={(e) => setFormHighlights(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-specs">Technical Specifications</Label>
              <Textarea
                id="pf-specs"
                rows={2}
                value={formSpecs}
                onChange={(e) => setFormSpecs(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pf-notes">Internal Admin Notes (Private)</Label>
              <Textarea
                id="pf-notes"
                rows={2}
                value={formAdminNotes}
                onChange={(e) => setFormAdminNotes(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="pf-status">Publication Status</Label>
                <select
                  id="pf-status"
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as "draft" | "published" | "archived")
                  }
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pf-forder">Featured Priority</Label>
                <Input
                  id="pf-forder"
                  type="number"
                  min={0}
                  value={formFeaturedOrder}
                  onChange={(e) => setFormFeaturedOrder(Number(e.target.value))}
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-brand-primary">
                  <input
                    type="checkbox"
                    checked={formFeatured}
                    onChange={(e) => setFormFeatured(e.target.checked)}
                  />
                  Featured on Website
                </label>
              </div>
            </div>

            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving..." : editing ? "Save Product Changes" : "Create Product"}
            </Button>
          </form>

          {editing ? (
            <div className="space-y-3 border-t border-border pt-4">
              <h3 className="font-heading text-sm font-bold text-brand-primary">
                Product Images & Watermarking
              </h3>
              <div className="space-y-2 rounded-lg border border-dashed border-border bg-brand-surface/40 p-3">
                <Label htmlFor="pf-alt">Image Alt Text</Label>
                <Input
                  id="pf-alt"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="Accessible description of product image"
                />
                <Label htmlFor="pf-upload" className="block pt-1">
                  Upload JPEG / PNG / WebP (Max 10 MB — server-watermarked automatically)
                </Label>
                <input
                  id="pf-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading}
                  onChange={(e) => void handleImageUpload(e.target.files)}
                  className="block w-full text-xs"
                />
              </div>

              {editing.images.length === 0 ? (
                <p className="text-muted-foreground">No images uploaded yet.</p>
              ) : (
                <div className="space-y-2">
                  {editing.images.map((img) => (
                    <div
                      key={img.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border glass-panel-3d p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-brand-primary">
                          {img.original_filename}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {img.processing_status} ·{" "}
                          {img.watermark_applied ? "Watermarked v" + img.watermark_version : "Raw"}
                          {img.sponsor_co_branded ? " · Electrical Sponsor" : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {img.is_primary ? (
                          <Badge variant="success">Primary</Badge>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void (async () => {
                                await productsApi.setPrimaryImage(editing.id, img.id);
                                setEditing(await productsApi.getProduct(editing.id));
                                setReloadTick((t) => t + 1);
                              })()
                            }
                          >
                            Set Primary
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void (async () => {
                              await productsApi.deleteProductImage(editing.id, img.id);
                              setEditing(await productsApi.getProduct(editing.id));
                              setReloadTick((t) => t + 1);
                            })()
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </Drawer>
    </div>
  );
}
