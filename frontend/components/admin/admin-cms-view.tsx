"use client";

import * as React from "react";
import { CheckCircle2, History, RefreshCw, RotateCcw, Save } from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import {
  cmsApi,
  type CmsDocumentSlug,
  type HomepageCmsAdminConfig,
  type HomepageCmsRevision,
} from "@/lib/api/cms";

const CMS_DOCUMENT_OPTIONS: { slug: CmsDocumentSlug; label: string }[] = [
  { slug: "default", label: "Homepage Announcements" },
  { slug: "privacy-policy", label: "Privacy Policy" },
  { slug: "terms-and-conditions", label: "Terms & Conditions" },
  { slug: "working-guidelines", label: "Working Guidelines" },
  { slug: "about-team", label: "About & Leadership Team" },
];

export function AdminCmsView() {
  const { toast } = useToast();
  const [activeSlug, setActiveSlug] = React.useState<CmsDocumentSlug>("default");
  const [data, setData] = React.useState<HomepageCmsAdminConfig | null>(null);
  const [revisions, setRevisions] = React.useState<HomepageCmsRevision[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);

  // Editable fields
  const [heroHeadline, setHeroHeadline] = React.useState("");
  const [heroSubheadline, setHeroSubheadline] = React.useState("");
  const [primaryCta, setPrimaryCta] = React.useState("");
  const [secondaryCta, setSecondaryCta] = React.useState("");
  const [heroImageUrl, setHeroImageUrl] = React.useState("");
  const [feeTitle, setFeeTitle] = React.useState("");
  const [feeDesc, setFeeDesc] = React.useState("");
  const [referralTitle, setReferralTitle] = React.useState("");
  const [referralDesc, setReferralDesc] = React.useState("");
  const [referralBadge, setReferralBadge] = React.useState("");
  const [offersTitle, setOffersTitle] = React.useState("");
  const [offersDesc, setOffersDesc] = React.useState("");
  const [offersBadge, setOffersBadge] = React.useState("");
  const [referralDisclosure, setReferralDisclosure] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [cfg, revs] = await Promise.all([
          cmsApi.getAdminHomepageCms(activeSlug),
          cmsApi.listRevisions(activeSlug),
        ]);
        if (!active) return;
        setData(cfg);
        setRevisions(revs);
        setHeroHeadline(cfg.hero_headline);
        setHeroSubheadline(cfg.hero_subheadline);
        setPrimaryCta(cfg.hero_primary_cta_label);
        setSecondaryCta(cfg.hero_secondary_cta_label);
        setHeroImageUrl(cfg.hero_image_url ?? "");
        setFeeTitle(cfg.fee_announcement_title);
        setFeeDesc(cfg.fee_announcement_description);
        setReferralTitle(cfg.referral_title);
        setReferralDesc(cfg.referral_description);
        setReferralBadge(cfg.referral_badge_text);
        setOffersTitle(cfg.offers_banner_title);
        setOffersDesc(cfg.offers_banner_description);
        setOffersBadge(cfg.offers_badge_text);
        setReferralDisclosure(
          String(
            cfg.extra_sections?.referral_reward_disclosure ??
              "Referral Reward: Amount Disclosed Soon",
          ),
        );
        setError(null);
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError ? err.message : "Failed to load Homepage CMS settings.",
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
  }, [reloadTick, activeSlug]);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await cmsApi.saveDraft({
        hero_headline: heroHeadline,
        hero_subheadline: heroSubheadline,
        hero_primary_cta_label: primaryCta,
        hero_secondary_cta_label: secondaryCta,
        hero_image_url: heroImageUrl.trim() || null,
        fee_announcement_title: feeTitle,
        fee_announcement_description: feeDesc,
        referral_title: referralTitle,
        referral_description: referralDesc,
        referral_badge_text: referralBadge,
        offers_banner_title: offersTitle,
        offers_banner_description: offersDesc,
        offers_badge_text: offersBadge,
        extra_sections: {
          ...(data?.extra_sections ?? {}),
          referral_reward_disclosure: referralDisclosure,
        },
      }, activeSlug);
      setData(updated);
      setReloadTick((t) => t + 1);
      toast({
        title: "CMS Draft Saved",
        description: `Version ${updated.version} saved as draft. Click Publish to go live.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof ApiClientError ? err.message : "Could not save CMS draft.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const pub = await cmsApi.publish(activeSlug);
      setData(pub);
      setReloadTick((t) => t + 1);
      toast({
        title: "Homepage CMS Published",
        description: `Version ${pub.version} is now live on the public homepage.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Publish failed",
        description: err instanceof ApiClientError ? err.message : "Could not publish CMS.",
        variant: "destructive",
      });
    } finally {
      setPublishing(false);
    }
  };

  if (loading) return <Skeleton className="h-72 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Unable to load Homepage CMS"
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
            Homepage CMS &amp; Business Announcements
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage hero messaging, referral disclosures, and upcoming offers with draft/publish
            controls and revision history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select CMS Document"
            value={activeSlug}
            onChange={(e) => setActiveSlug(e.target.value as CmsDocumentSlug)}
            className="h-9 rounded-md border border-input glass-panel-3d px-2.5 text-xs font-semibold text-brand-primary"
          >
            {CMS_DOCUMENT_OPTIONS.map((opt) => (
              <option key={opt.slug} value={opt.slug}>
                {opt.label}
              </option>
            ))}
          </select>
          {data ? <StatusBadge status={data.status} /> : null}
          {data ? (
            <Badge variant="info">
              Backend Fee Policy: {data.platform_fee_percent}% ({data.platform_fee_bps} bps)
            </Badge>
          ) : null}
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
        <form
          onSubmit={handleSaveDraft}
          className="space-y-4 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-8"
        >
          <div className="space-y-1">
            <Label htmlFor="cms-hero-h">Hero Headline</Label>
            <Input
              id="cms-hero-h"
              value={heroHeadline}
              onChange={(e) => setHeroHeadline(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="cms-hero-sub">Hero Supporting Description</Label>
            <Textarea
              id="cms-hero-sub"
              rows={3}
              value={heroSubheadline}
              onChange={(e) => setHeroSubheadline(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="cms-cta1">Primary CTA</Label>
              <Input
                id="cms-cta1"
                value={primaryCta}
                onChange={(e) => setPrimaryCta(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cms-cta2">Secondary CTA</Label>
              <Input
                id="cms-cta2"
                value={secondaryCta}
                onChange={(e) => setSecondaryCta(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cms-img">Hero Image Path</Label>
              <Input
                id="cms-img"
                value={heroImageUrl}
                onChange={(e) => setHeroImageUrl(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cms-fee-t">Platform Fee Announcement Title</Label>
              <Input
                id="cms-fee-t"
                value={feeTitle}
                onChange={(e) => setFeeTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cms-ref-badge">Referral Status Badge</Label>
              <Input
                id="cms-ref-badge"
                value={referralBadge}
                onChange={(e) => setReferralBadge(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="cms-fee-d">
              Platform Fee Wording (Synced with {data?.platform_fee_percent ?? 5}% Backend Rule)
            </Label>
            <Textarea
              id="cms-fee-d"
              rows={2}
              value={feeDesc}
              onChange={(e) => setFeeDesc(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cms-ref-t">Referral Card Title</Label>
              <Input
                id="cms-ref-t"
                value={referralTitle}
                onChange={(e) => setReferralTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cms-ref-disc">Referral Reward Disclosure</Label>
              <Input
                id="cms-ref-disc"
                value={referralDisclosure}
                onChange={(e) => setReferralDisclosure(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="cms-ref-d">Referral Description</Label>
            <Textarea
              id="cms-ref-d"
              rows={2}
              value={referralDesc}
              onChange={(e) => setReferralDesc(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cms-off-t">Upcoming Offers Headline</Label>
              <Input
                id="cms-off-t"
                value={offersTitle}
                onChange={(e) => setOffersTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cms-off-b">Upcoming Offers Badge</Label>
              <Input
                id="cms-off-b"
                value={offersBadge}
                onChange={(e) => setOffersBadge(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="cms-off-d">Upcoming Offers Description</Label>
            <Textarea
              id="cms-off-d"
              rows={2}
              value={offersDesc}
              onChange={(e) => setOffersDesc(e.target.value)}
              required
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="submit" disabled={saving}>
              <Save className="mr-1.5 h-3.5 w-3.5" />
              {saving ? "Saving Draft..." : "Save Draft"}
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={publishing}
              onClick={() => void handlePublish()}
            >
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
              {publishing ? "Publishing..." : "Publish to Homepage"}
            </Button>
          </div>
        </form>

        <div className="space-y-3 rounded-xl border border-border glass-panel-3d p-5 shadow-sm lg:col-span-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand-teal" />
            <h2 className="font-heading text-base font-bold text-brand-primary">
              Revision History
            </h2>
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No revisions recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {revisions.map((rev) => (
                <div
                  key={rev.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-brand-primary">
                      v{rev.version} · {rev.action}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(rev.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void (async () => {
                        await cmsApi.rollback(rev.id);
                        setReloadTick((t) => t + 1);
                        toast({
                          title: `Rolled back to v${rev.version}`,
                          variant: "success",
                        });
                      })()
                    }
                  >
                    <RotateCcw className="mr-1 h-3 w-3" />
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
