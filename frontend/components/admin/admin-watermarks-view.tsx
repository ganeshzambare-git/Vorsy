"use client";

import * as React from "react";
import { CheckCircle2, Eye, Layers, Play, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { watermarksApi } from "@/lib/api/products";
import type {
  ReprocessResponse,
  WatermarkConfigResponse,
  WatermarkLayerSettings,
  WatermarkPreviewResponse,
} from "@/types/marketplace";

const DEFAULT_LAYERS: WatermarkLayerSettings = {
  text: "VORKSY VERIFIED",
  font_family: "sans",
  font_size: 28,
  font_weight: "bold",
  text_color: "#FFFFFF",
  alignment: "right",
  logo_asset: "vorksy-full-watermark.png",
  sponsor_enabled: false,
  sponsor_name: "Vinay Electrical Parts Provider",
  sponsor_position: "bottom-left",
  sponsor_opacity: 0.9,
  repeat_pattern: false,
};

export function AdminWatermarksView() {
  const { toast } = useToast();
  const [configs, setConfigs] = React.useState<WatermarkConfigResponse[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [name, setName] = React.useState("VORKSY Product Watermark");
  const [watermarkType, setWatermarkType] = React.useState<
    "text" | "logo" | "sponsor" | "combined"
  >("combined");
  const [position, setPosition] = React.useState<
    "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center"
  >("bottom-right");
  const [opacity, setOpacity] = React.useState(0.45);
  const [widthRatio, setWidthRatio] = React.useState(0.2);
  const [marginX, setMarginX] = React.useState(16);
  const [marginY, setMarginY] = React.useState(16);
  const [rotation, setRotation] = React.useState(0);
  const [isEnabled, setIsEnabled] = React.useState(true);
  const [scope, setScope] = React.useState<"product" | "service" | "showcase">("product");
  const [serviceSlug, setServiceSlug] = React.useState<
    "" | "electrical" | "media-production" | "it-solutions"
  >("");
  const [pubStatus, setPubStatus] = React.useState<"draft" | "active" | "inactive">("draft");
  const [layers, setLayers] = React.useState<WatermarkLayerSettings>(DEFAULT_LAYERS);

  const [saving, setSaving] = React.useState(false);
  const [previewing, setPreviewing] = React.useState(false);
  const [preview, setPreview] = React.useState<WatermarkPreviewResponse | null>(null);
  const [reprocessDry, setReprocessDry] = React.useState<ReprocessResponse | null>(null);
  const [reprocessing, setReprocessing] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await watermarksApi.listConfigs();
        if (!active) return;
        setConfigs(res);
        setError(null);
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Failed to load watermark configurations.",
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
  }, [reloadTick]);

  const loadIntoEditor = (cfg: WatermarkConfigResponse) => {
    setSelectedId(cfg.id);
    setName(cfg.name);
    setWatermarkType(cfg.watermark_type);
    setPosition(cfg.position);
    setOpacity(cfg.opacity);
    setWidthRatio(cfg.width_ratio);
    setMarginX(cfg.margin_x);
    setMarginY(cfg.margin_y);
    setRotation(cfg.rotation);
    setIsEnabled(cfg.is_enabled);
    setScope(cfg.application_scope);
    setServiceSlug(cfg.service_slug ?? "");
    setPubStatus(cfg.publication_status);
    setLayers({ ...DEFAULT_LAYERS, ...cfg.layers });
    setReprocessDry(null);
  };

  const resetDefaults = () => {
    setSelectedId(null);
    setName("VORKSY Product Watermark");
    setWatermarkType("combined");
    setPosition("bottom-right");
    setOpacity(0.45);
    setWidthRatio(0.2);
    setMarginX(16);
    setMarginY(16);
    setRotation(0);
    setIsEnabled(true);
    setScope("product");
    setServiceSlug("");
    setPubStatus("draft");
    setLayers(DEFAULT_LAYERS);
    setReprocessDry(null);
  };

  const handlePreview = async () => {
    setPreviewing(true);
    try {
      const res = await watermarksApi.preview({
        service_slug: serviceSlug || null,
        watermark_type: watermarkType,
        position,
        opacity,
        width_ratio: widthRatio,
        margin_x: marginX,
        margin_y: marginY,
        rotation,
        is_enabled: isEnabled,
        layers,
      });
      setPreview(res);
    } catch (err) {
      toast({
        title: "Preview failed",
        description: err instanceof ApiClientError ? err.message : "Could not render preview.",
        variant: "destructive",
      });
    } finally {
      setPreviewing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        watermark_type: watermarkType,
        position,
        opacity,
        width_ratio: widthRatio,
        margin_x: marginX,
        margin_y: marginY,
        rotation,
        is_enabled: isEnabled,
        application_scope: scope,
        service_slug: serviceSlug || null,
        publication_status: pubStatus,
        layers,
      };
      const saved = selectedId
        ? await watermarksApi.updateConfig(selectedId, payload)
        : await watermarksApi.createConfig(payload);
      loadIntoEditor(saved);
      setReloadTick((t) => t + 1);
      toast({
        title: selectedId ? "Configuration updated" : "Configuration created",
        description: `${saved.name} (v${saved.version}) saved.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof ApiClientError ? err.message : "Could not save config.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async (confirm: boolean) => {
    if (!selectedId) return;
    setReprocessing(true);
    try {
      const res = await watermarksApi.reprocess({ config_id: selectedId, confirm });
      if (!confirm) {
        setReprocessDry(res);
      } else {
        setReprocessDry(null);
        toast({
          title: "Bulk reprocessing complete",
          description: `${res.processed_count}/${res.affected_count} images updated cleanly.`,
          variant: res.failed_count > 0 ? "destructive" : "success",
        });
      }
    } catch (err) {
      toast({
        title: "Reprocessing failed",
        description: err instanceof ApiClientError ? err.message : "Reprocess request failed.",
        variant: "destructive",
      });
    } finally {
      setReprocessing(false);
    }
  };

  if (loading) return <Skeleton className="h-72 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Unable to load Watermark Console"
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
            Centralized Watermark Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure Pillow server-side text, logo, and Electrical-only sponsor watermarks with
            live comparison preview.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={resetDefaults}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            New / Reset Defaults
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-6">
          <h2 className="font-heading text-base font-bold text-brand-primary">
            {selectedId ? "Edit Watermark Configuration" : "Create Watermark Configuration"}
          </h2>

          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="wm-name">Configuration Name</Label>
                <Input
                  id="wm-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-type">Watermark Type</Label>
                <select
                  id="wm-type"
                  value={watermarkType}
                  onChange={(e) =>
                    setWatermarkType(
                      e.target.value as "text" | "logo" | "sponsor" | "combined",
                    )
                  }
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="combined">Combined (Logo + Text + Sponsor)</option>
                  <option value="logo">Logo Only</option>
                  <option value="text">Text Only</option>
                  <option value="sponsor">Sponsor Only (Electrical)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="wm-pos">Position</Label>
                <select
                  id="wm-pos"
                  value={position}
                  onChange={(e) =>
                    setPosition(
                      e.target.value as
                        | "top-left"
                        | "top-right"
                        | "bottom-left"
                        | "bottom-right"
                        | "center",
                    )
                  }
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                  <option value="center">Center</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-scope">Application Scope</Label>
                <select
                  id="wm-scope"
                  value={scope}
                  onChange={(e) =>
                    setScope(e.target.value as "product" | "service" | "showcase")
                  }
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="product">Product Images</option>
                  <option value="service">Service Images</option>
                  <option value="showcase">Showcase Images</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-service">Service Vertical Rule</Label>
                <select
                  id="wm-service"
                  value={serviceSlug}
                  onChange={(e) =>
                    setServiceSlug(
                      e.target.value as
                        | ""
                        | "electrical"
                        | "media-production"
                        | "it-solutions",
                    )
                  }
                  className="flex h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
                >
                  <option value="">Global (All Services)</option>
                  <option value="electrical">Electrical Services (Sponsor Eligible)</option>
                  <option value="media-production">Media Production (No Sponsor)</option>
                  <option value="it-solutions">IT Solutions (No Sponsor)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="wm-op">Opacity ({opacity})</Label>
                <Input
                  id="wm-op"
                  type="number"
                  step="0.05"
                  min={0.05}
                  max={1}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-wr">Width Ratio</Label>
                <Input
                  id="wm-wr"
                  type="number"
                  step="0.02"
                  min={0.05}
                  max={0.6}
                  value={widthRatio}
                  onChange={(e) => setWidthRatio(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-mx">Margin X (px)</Label>
                <Input
                  id="wm-mx"
                  type="number"
                  min={0}
                  max={200}
                  value={marginX}
                  onChange={(e) => setMarginX(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-rot">Rotation (deg)</Label>
                <Input
                  id="wm-rot"
                  type="number"
                  min={-45}
                  max={45}
                  value={rotation}
                  onChange={(e) => setRotation(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="wm-text">Watermark Text</Label>
                <Input
                  id="wm-text"
                  value={layers.text}
                  onChange={(e) => setLayers({ ...layers, text: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-color">Text Color</Label>
                <Input
                  id="wm-color"
                  value={layers.text_color}
                  onChange={(e) => setLayers({ ...layers, text_color: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-fsize">Font Size (px)</Label>
                <Input
                  id="wm-fsize"
                  type="number"
                  min={10}
                  max={120}
                  value={layers.font_size}
                  onChange={(e) => setLayers({ ...layers, font_size: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 rounded-lg border border-border bg-brand-surface/50 p-3">
              <label className="flex items-center gap-2 font-medium text-brand-primary">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                />
                Watermark Enabled
              </label>
              <label className="flex items-center gap-2 font-medium text-brand-primary">
                <input
                  type="checkbox"
                  checked={layers.sponsor_enabled}
                  onChange={(e) => setLayers({ ...layers, sponsor_enabled: e.target.checked })}
                />
                Vinay Electrical Sponsor (Electrical Only)
              </label>
              <label className="flex items-center gap-2 font-medium text-brand-primary">
                <input
                  type="checkbox"
                  checked={layers.repeat_pattern}
                  onChange={(e) => setLayers({ ...layers, repeat_pattern: e.target.checked })}
                />
                Repeat Pattern
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handlePreview()}
                disabled={previewing}
              >
                <Eye className="mr-1.5 h-3.5 w-3.5" />
                {previewing ? "Rendering on Server..." : "Render Server Preview"}
              </Button>
              <Button type="submit" disabled={saving}>
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                {saving ? "Saving..." : selectedId ? "Save Changes" : "Save Configuration"}
              </Button>
              {selectedId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleReprocess(false)}
                  disabled={reprocessing}
                >
                  <Play className="mr-1.5 h-3.5 w-3.5" />
                  Check Bulk Reprocess
                </Button>
              ) : null}
            </div>
          </form>

          {reprocessDry ? (
            <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
              <p className="font-semibold text-amber-900">
                Bulk Reprocess Confirmation: {reprocessDry.affected_count} image(s) match this
                rule (v{reprocessDry.config_version}). Originals remain untouched.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleReprocess(true)}
                disabled={reprocessing || reprocessDry.affected_count === 0}
              >
                Confirm & Reprocess {reprocessDry.affected_count} Image(s)
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-4 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-brand-primary">
              Authentic Server-Rendered Comparison
            </h2>
            {preview ? (
              <div className="flex gap-1.5">
                <Badge variant={preview.watermark_applied ? "success" : "neutral"}>
                  {preview.watermark_applied ? "Watermarked" : "Disabled"}
                </Badge>
                {preview.sponsor_co_branded ? <Badge variant="info">Sponsor Added</Badge> : null}
              </div>
            ) : null}
          </div>

          {!preview ? (
            <EmptyState
              title="No server preview rendered yet"
              description="Adjust watermark layers and click Render Server Preview to compare the untouched original and Pillow-composited output."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  Original (Private Reference)
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview.original_data_url}
                  alt="Original preview sample"
                  className="w-full rounded-lg border border-border object-cover"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-brand-teal">
                  Watermarked Output (Public Derivative)
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview.watermarked_data_url}
                  alt="Server watermarked preview"
                  className="w-full rounded-lg border border-brand-teal/40 object-cover"
                />
              </div>
            </div>
          )}

          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="font-heading text-sm font-bold text-brand-primary">
              Saved Configurations
            </h3>
            {configs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No saved watermark configs yet.</p>
            ) : (
              <div className="space-y-2">
                {configs.map((cfg) => (
                  <div
                    key={cfg.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-brand-teal" />
                        <span className="font-semibold text-brand-primary">{cfg.name}</span>
                        <Badge variant="neutral">v{cfg.version}</Badge>
                        <StatusBadge status={cfg.publication_status} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {cfg.watermark_type} · {cfg.position} ·{" "}
                        {cfg.service_slug ?? cfg.application_scope}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => loadIntoEditor(cfg)}
                      >
                        Load
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={cfg.publication_status === "active" ? "outline" : "default"}
                        onClick={() =>
                          void (async () => {
                            if (cfg.publication_status === "active") {
                              await watermarksApi.deactivateConfig(cfg.id);
                            } else {
                              await watermarksApi.activateConfig(cfg.id);
                            }
                            setReloadTick((t) => t + 1);
                          })()
                        }
                      >
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        {cfg.publication_status === "active" ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
