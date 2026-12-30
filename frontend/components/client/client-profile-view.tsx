"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, ShieldCheck } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import { clientProfileSchema, type ClientProfileFormValues } from "@/lib/validation/profiles";
import type { ClientProfileResponse } from "@/types/marketplace";

export function ClientProfileView() {
  const { toast } = useToast();
  const [profile, setProfile] = React.useState<ClientProfileResponse | null>(null);
  const [hasProfile, setHasProfile] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [privacySaving, setPrivacySaving] = React.useState(false);
  const [sharePhone, setSharePhone] = React.useState(false);
  const [shareAddress, setShareAddress] = React.useState(false);

  const form = useForm<ClientProfileFormValues>({
    resolver: zodResolver(clientProfileSchema),
    defaultValues: {
      display_name: "",
      company_name: "",
      contact_person: "",
      client_type: "individual",
      business_type: "",
      bio: "",
      country_code: "IN",
      region_state: "",
      city: "",
      postal_code: "",
      business_address: "",
      website_url: "",
      gstin: "",
    },
  });

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await marketplaceApi.getClientProfile();
        if (!active) return;
        setProfile(data);
        setHasProfile(true);
        setSharePhone(data.share_phone_on_apply);
        setShareAddress(data.share_address_on_apply);
        form.reset({
          display_name: data.display_name,
          company_name: data.company_name ?? "",
          contact_person: data.contact_person ?? "",
          client_type: (data.client_type as "individual" | "business" | "agency") || "individual",
          business_type: data.business_type ?? "",
          bio: data.bio ?? "",
          country_code: data.country_code || "IN",
          region_state: data.region_state ?? "",
          city: data.city ?? "",
          postal_code: data.postal_code ?? "",
          business_address: data.business_address ?? "",
          website_url: data.website_url ?? "",
          gstin: "",
        });
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && (err.status === 404 || err.code === "PROFILE_NOT_FOUND")) {
          setHasProfile(false);
          setProfile(null);
        } else {
          setLoadError(err instanceof Error ? err.message : "Failed to load client profile.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [form, reloadTick]);

  const onSubmitProfile = async (values: ClientProfileFormValues) => {
    const payload: Record<string, unknown> = {
      display_name: values.display_name,
      company_name: values.company_name || null,
      contact_person: values.contact_person || null,
      client_type: values.client_type,
      business_type: values.business_type || null,
      bio: values.bio || null,
      country_code: values.country_code,
      region_state: values.region_state || null,
      city: values.city || null,
      postal_code: values.postal_code || null,
      business_address: values.business_address || null,
      website_url: values.website_url || null,
      ...(values.gstin ? { gstin: values.gstin } : {}),
    };

    try {
      const saved = hasProfile
        ? await marketplaceApi.updateClientProfile(payload)
        : await marketplaceApi.createClientProfile(payload);
      setProfile(saved);
      setHasProfile(true);
      setSharePhone(saved.share_phone_on_apply);
      setShareAddress(saved.share_address_on_apply);
      form.setValue("gstin", "");
      toast({
        title: hasProfile ? "Client profile updated" : "Client profile created",
        description: "Your business and location details have been saved.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Unable to save client profile",
        description: err instanceof Error ? err.message : "Validation or server error.",
        variant: "destructive",
      });
    }
  };

  const handleSavePrivacy = async () => {
    if (!hasProfile) {
      toast({
        title: "Create profile first",
        description: "Save your client profile details before configuring contact privacy.",
        variant: "destructive",
      });
      return;
    }
    setPrivacySaving(true);
    try {
      const updated = await marketplaceApi.updateClientPrivacy({
        share_phone_on_apply: sharePhone,
        share_address_on_apply: shareAddress,
      });
      setProfile(updated);
      setSharePhone(updated.share_phone_on_apply);
      setShareAddress(updated.share_address_on_apply);
      toast({
        title: "Privacy governance updated",
        description: "Backend contact-sharing preferences now reflect your selection.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Failed to update privacy",
        description: err instanceof Error ? err.message : "Could not update privacy settings.",
        variant: "destructive",
      });
    } finally {
      setPrivacySaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <ErrorState
        title="Could not load client profile"
        message={loadError}
        onRetry={() => {
          setLoading(true);
          setLoadError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  const errors = form.formState.errors;

  return (
    <div className="space-y-6">
      <nav aria-label="Client onboarding stages" className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-brand-primary px-4 py-3 text-white">
          <span className="font-mono text-xs font-bold text-brand-accent">01</span>
          <span className="text-xs font-semibold">Organization &amp; City</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-outline-variant glass-panel-3d px-4 py-3 text-brand-primary">
          <span className="font-mono text-xs font-bold text-brand-teal">02</span>
          <span className="text-xs font-semibold">GSTIN &amp; Tax Metadata</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-brand-teal bg-brand-unlocked px-4 py-3 text-brand-teal">
          <span className="font-mono text-xs font-bold">03</span>
          <span className="text-xs font-semibold">BR-004 Contact Privacy</span>
        </div>
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={form.handleSubmit(onSubmitProfile)}
        className="space-y-5 rounded-2xl border border-outline-variant glass-panel-3d p-6 shadow-sm lg:col-span-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h2 className="font-heading text-lg font-semibold text-brand-primary">
              Organization & Contact Details
            </h2>
            <p className="text-xs text-muted-foreground">
              Used for project attribution, invoicing compliance, and verified client identity.
            </p>
          </div>
          {profile ? <StatusBadge status={profile.verification_status} /> : null}
        </div>

        {profile ? (
          <div className="grid gap-3 rounded-md border border-border bg-brand-surface/60 p-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">Registered Email:</span>
              <p className="font-mono font-medium text-brand-primary">{profile.email ?? "Not verified"}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Registered Phone:</span>
              <p className="font-mono font-medium text-brand-primary">{profile.phone_e164 ?? "Not verified"}</p>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="display_name">Client / Display Name *</Label>
            <Input id="display_name" hasError={Boolean(errors.display_name)} {...form.register("display_name")} />
            {errors.display_name ? <p className="text-xs text-destructive">{errors.display_name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="company_name">Company Name</Label>
            <Input id="company_name" {...form.register("company_name")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contact_person">Primary Contact Person</Label>
            <Input id="contact_person" {...form.register("contact_person")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="client_type">Account Category</Label>
            <Controller
              control={form.control}
              name="client_type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="client_type">
                    <SelectValue placeholder="Select client type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Individual</SelectItem>
                    <SelectItem value="business">Business</SelectItem>
                    <SelectItem value="agency">Agency</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="business_type">Industry / Business Type</Label>
            <Input id="business_type" placeholder="e.g. Commercial Construction" {...form.register("business_type")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gstin">
              GSTIN {profile?.gstin_masked ? `(Saved: ${profile.gstin_masked})` : "(Optional)"}
            </Label>
            <Input
              id="gstin"
              placeholder="27AAPFU0939F1ZV"
              className="font-mono uppercase"
              hasError={Boolean(errors.gstin)}
              {...form.register("gstin")}
            />
            {errors.gstin ? (
              <p className="text-xs text-destructive">{errors.gstin.message}</p>
            ) : profile ? (
              <p className="text-xs text-muted-foreground">
                Format verification status: <span className="font-medium">{profile.gstin_verification_status}</span>
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="business_address">Business / Site Billing Address</Label>
          <Input id="business_address" {...form.register("business_address")} />
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" {...form.register("city")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="region_state">State</Label>
            <Input id="region_state" {...form.register("region_state")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="postal_code">PIN Code</Label>
            <Input id="postal_code" className="font-mono" hasError={Boolean(errors.postal_code)} {...form.register("postal_code")} />
            {errors.postal_code ? <p className="text-xs text-destructive">{errors.postal_code.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="country_code">Country</Label>
            <Input id="country_code" maxLength={2} className="font-mono uppercase" hasError={Boolean(errors.country_code)} {...form.register("country_code")} />
            {errors.country_code ? <p className="text-xs text-destructive">{errors.country_code.message}</p> : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="website_url">Website URL</Label>
            <Input id="website_url" placeholder="https://company.example" hasError={Boolean(errors.website_url)} {...form.register("website_url")} />
            {errors.website_url ? <p className="text-xs text-destructive">{errors.website_url.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bio">Company Overview</Label>
            <Input id="bio" {...form.register("bio")} />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" isLoading={form.formState.isSubmitting}>
            {hasProfile ? "Save Client Profile" : "Create Client Profile"}
          </Button>
        </div>
      </form>

      <aside className="space-y-4 rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
        <div className="flex items-start gap-3 border-b border-border pb-4">
          <div className="rounded-md bg-brand-teal/10 p-2 text-brand-teal">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-heading text-base font-semibold text-brand-primary">
              Contact Privacy Governance
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Server-enforced protection controls what freelancers see during application review.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
            <div>
              <Label htmlFor="share_phone_on_apply" className="text-sm font-medium">
                Share phone on application
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Default OFF. When disabled, phone numbers remain masked until an application or contract is approved.
              </p>
            </div>
            <Switch
              id="share_phone_on_apply"
              checked={sharePhone}
              onCheckedChange={setSharePhone}
              disabled={!hasProfile || privacySaving}
            />
          </div>

          <div className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
            <div>
              <Label htmlFor="share_address_on_apply" className="text-sm font-medium">
                Share address on application
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Default OFF. Only city/state is visible publicly unless exact street address sharing is enabled.
              </p>
            </div>
            <Switch
              id="share_address_on_apply"
              checked={shareAddress}
              onCheckedChange={setShareAddress}
              disabled={!hasProfile || privacySaving}
            />
          </div>
        </div>

        <div className="rounded-md bg-brand-surface p-3 text-xs text-brand-secondary">
          <div className="flex items-center gap-1.5 font-semibold text-brand-primary">
            <ShieldCheck className="h-4 w-4 text-brand-teal" aria-hidden="true" />
            <span>Authoritative Backend Status</span>
          </div>
          <p className="mt-1 font-mono">
            Phone visible on apply: {profile?.share_phone_on_apply ? "YES" : "NO"}
          </p>
          <p className="font-mono">
            Address visible on apply: {profile?.share_address_on_apply ? "YES" : "NO"}
          </p>
        </div>

        <Button
          type="button"
          variant="teal"
          className="w-full rounded-full"
          disabled={!hasProfile}
          isLoading={privacySaving}
          onClick={() => void handleSavePrivacy()}
        >
          Save Privacy Settings
        </Button>
      </aside>
    </div>
    </div>
  );
}
