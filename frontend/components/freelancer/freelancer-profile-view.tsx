"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuarantineUploader } from "@/components/uploads/quarantine-uploader";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import {
  freelancerProfileSchema,
  portfolioItemSchema,
  type FreelancerProfileFormValues,
  type PortfolioItemFormValues,
} from "@/lib/validation/profiles";
import type {
  AttachmentSummaryResponse,
  CategoryResponse,
  FreelancerProfileResponse,
  FreelancerSkillResponse,
  PortfolioItemResponse,
} from "@/types/marketplace";

interface DraftSkillRow {
  skill_id?: string | null;
  name: string;
  category_id?: string | null;
  proficiency: "beginner" | "intermediate" | "advanced" | "expert";
  years_experience: number;
}

export function FreelancerProfileView() {
  const { toast } = useToast();
  const [profile, setProfile] = React.useState<FreelancerProfileResponse | null>(null);
  const [hasProfile, setHasProfile] = React.useState(false);
  const [categories, setCategories] = React.useState<CategoryResponse[]>([]);
  const [skills, setSkills] = React.useState<DraftSkillRow[]>([]);
  const [portfolio, setPortfolio] = React.useState<PortfolioItemResponse[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [newSkillName, setNewSkillName] = React.useState("");
  const [newSkillProf, setNewSkillProf] =
    React.useState<DraftSkillRow["proficiency"]>("intermediate");
  const [newSkillYears, setNewSkillYears] = React.useState("2");
  const [savingSkills, setSavingSkills] = React.useState(false);

  const [portfolioAttachments, setPortfolioAttachments] = React.useState<AttachmentSummaryResponse[]>([]);
  const [editingPortfolioId, setEditingPortfolioId] = React.useState<string | null>(null);

  const profileForm = useForm<FreelancerProfileFormValues>({
    resolver: zodResolver(freelancerProfileSchema),
    defaultValues: {
      full_name: "",
      headline: "",
      bio: "",
      primary_category_id: "",
      experience_years: "2",
      availability_status: "available",
      country_code: "IN",
      region_state: "",
      city: "",
      postal_code: "",
      service_radius_km: "25",
      is_remote: true,
    },
  });

  const portfolioForm = useForm<PortfolioItemFormValues>({
    resolver: zodResolver(portfolioItemSchema),
    defaultValues: {
      title: "",
      description: "",
      category_id: "",
      external_url: "",
      is_published: true,
    },
  });

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const cats = await marketplaceApi.listCategories();
        if (!active) return;
        setCategories(cats);

        try {
          const prof = await marketplaceApi.getFreelancerProfile();
          if (!active) return;
          setProfile(prof);
          setHasProfile(true);
          profileForm.reset({
            full_name: prof.full_name,
            headline: prof.headline,
            bio: prof.bio ?? "",
            primary_category_id: prof.primary_category_id ?? "",
            experience_years: String(prof.experience_years),
            availability_status:
              (prof.availability_status as "available" | "limited" | "unavailable") || "available",
            country_code: prof.country_code || "IN",
            region_state: prof.region_state ?? "",
            city: prof.city ?? "",
            postal_code: prof.postal_code ?? "",
            service_radius_km:
              prof.service_radius_km !== null && prof.service_radius_km !== undefined
                ? String(prof.service_radius_km)
                : "",
            is_remote: Boolean(prof.is_remote),
          });

          const [loadedSkills, loadedPortfolio] = await Promise.all([
            marketplaceApi.getFreelancerSkills(),
            marketplaceApi.listFreelancerPortfolio(),
          ]);
          if (!active) return;
          setSkills(
            loadedSkills.map((s: FreelancerSkillResponse) => ({
              skill_id: s.skill_id,
              name: s.name,
              category_id: s.category_id,
              proficiency: s.proficiency as DraftSkillRow["proficiency"],
              years_experience: s.years_experience,
            })),
          );
          setPortfolio(loadedPortfolio);
        } catch (err) {
          if (!active) return;
          if (err instanceof ApiClientError && (err.status === 404 || err.code === "PROFILE_NOT_FOUND")) {
            setHasProfile(false);
            setProfile(null);
          } else {
            throw err;
          }
        }
        if (active) setLoadError(null);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Failed to load freelancer profile.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profileForm, reloadTick]);

  const handleSaveProfile = async (values: FreelancerProfileFormValues) => {
    const payload: Record<string, unknown> = {
      full_name: values.full_name,
      headline: values.headline,
      bio: values.bio || null,
      primary_category_id: values.primary_category_id || null,
      experience_years: Number(values.experience_years) || 0,
      availability_status: values.availability_status,
      country_code: values.country_code,
      region_state: values.region_state || null,
      city: values.city || null,
      postal_code: values.postal_code || null,
      service_radius_km: values.service_radius_km ? Number(values.service_radius_km) : null,
      is_remote: values.is_remote,
    };

    try {
      const saved = hasProfile
        ? await marketplaceApi.updateFreelancerProfile(payload)
        : await marketplaceApi.createFreelancerProfile(payload);
      setProfile(saved);
      setHasProfile(true);
      toast({
        title: hasProfile ? "Freelancer profile updated" : "Freelancer profile created",
        description: "Your specialization, location radius, and availability are saved.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save profile.",
        variant: "destructive",
      });
    }
  };

  const handleSaveSkills = async () => {
    if (!hasProfile) {
      toast({ title: "Create profile first", variant: "destructive" });
      return;
    }
    setSavingSkills(true);
    try {
      const updated = await marketplaceApi.updateFreelancerSkills(
        skills.map((s) => ({
          ...(s.skill_id ? { skill_id: s.skill_id } : {}),
          name: s.name,
          category_id: s.category_id ?? null,
          proficiency: s.proficiency,
          years_experience: s.years_experience,
        })),
      );
      setSkills(
        updated.map((s) => ({
          skill_id: s.skill_id,
          name: s.name,
          category_id: s.category_id,
          proficiency: s.proficiency as DraftSkillRow["proficiency"],
          years_experience: s.years_experience,
        })),
      );
      toast({ title: "Skills updated", variant: "success" });
    } catch (err) {
      toast({
        title: "Unable to save skills",
        description: err instanceof Error ? err.message : "Error saving skills.",
        variant: "destructive",
      });
    } finally {
      setSavingSkills(false);
    }
  };

  const handleSavePortfolio = async (values: PortfolioItemFormValues) => {
    if (!hasProfile) {
      toast({ title: "Create profile first", variant: "destructive" });
      return;
    }
    const imageCover = portfolioAttachments.find((a) => a.mime_type.startsWith("image/"))?.id ?? null;
    const payload: Record<string, unknown> = {
      title: values.title,
      description: values.description,
      category_id: values.category_id || null,
      external_url: values.external_url || null,
      cover_attachment_id: imageCover,
      supporting_attachment_ids: portfolioAttachments.map((a) => a.id),
      is_published: values.is_published,
    };

    try {
      const saved = editingPortfolioId
        ? await marketplaceApi.updatePortfolioItem(editingPortfolioId, payload)
        : await marketplaceApi.createPortfolioItem(payload);
      setPortfolio((prev) =>
        editingPortfolioId ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev],
      );
      setEditingPortfolioId(null);
      setPortfolioAttachments([]);
      portfolioForm.reset({
        title: "",
        description: "",
        category_id: "",
        external_url: "",
        is_published: true,
      });
      toast({
        title: editingPortfolioId ? "Portfolio item updated" : "Portfolio item added",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Unable to save portfolio item",
        description: err instanceof Error ? err.message : "Error saving portfolio item.",
        variant: "destructive",
      });
    }
  };

  const handleDeletePortfolio = async (itemId: string) => {
    try {
      await marketplaceApi.deletePortfolioItem(itemId);
      setPortfolio((prev) => prev.filter((p) => p.id !== itemId));
      toast({ title: "Portfolio item deleted" });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Error deleting item.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (loadError) {
    return (
      <ErrorState
        title="Could not load freelancer workspace"
        message={loadError}
        onRetry={() => {
          setLoading(true);
          setLoadError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  const pErrors = profileForm.formState.errors;
  const itemErrors = portfolioForm.formState.errors;

  return (
    <div className="space-y-6">
      <nav aria-label="Freelancer onboarding stages" className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-brand-primary px-4 py-3 text-white">
          <span className="font-mono text-xs font-bold text-brand-accent">01</span>
          <span className="text-xs font-semibold">Profile &amp; City</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-outline-variant glass-panel-3d px-4 py-3 text-brand-primary">
          <span className="font-mono text-xs font-bold text-brand-teal">02</span>
          <span className="text-xs font-semibold">Skills &amp; Portfolio ({skills.length})</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-brand-teal bg-brand-unlocked px-4 py-3 text-brand-teal">
          <span className="font-mono text-xs font-bold">03</span>
          <span className="text-xs font-semibold">
            KYC: {profile?.kyc_status ?? "pending"}
          </span>
        </div>
      </nav>

      <Tabs defaultValue="profile" className="space-y-4">
      <TabsList>
        <TabsTrigger value="profile">Profile &amp; Specialization</TabsTrigger>
        <TabsTrigger value="skills">Skills ({skills.length})</TabsTrigger>
        <TabsTrigger value="portfolio">Portfolio ({portfolio.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="profile">
        <form
          onSubmit={profileForm.handleSubmit(handleSaveProfile)}
          className="space-y-5 rounded-lg border border-border glass-panel-3d p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <h2 className="font-heading text-lg font-semibold text-brand-primary">
                Service Provider Profile
              </h2>
              <p className="text-xs text-muted-foreground">
                Your locked worker specialization, service radius, and availability.
              </p>
            </div>
            {profile ? (
              <div className="flex flex-wrap items-center gap-2">
                {profile.worker_specialization ? (
                  <span className="rounded-full border border-brand-teal/40 bg-brand-unlocked px-2.5 py-0.5 text-xs font-semibold text-brand-teal">
                    {profile.worker_specialization}
                  </span>
                ) : null}
                <StatusBadge status={profile.availability_status} />
                <StatusBadge status={profile.kyc_status} />
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fl_full_name">Full Name *</Label>
              <Input id="fl_full_name" hasError={Boolean(pErrors.full_name)} {...profileForm.register("full_name")} />
              {pErrors.full_name ? <p className="text-xs text-destructive">{pErrors.full_name.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_headline">Professional Title *</Label>
              <Input
                id="fl_headline"
                placeholder="e.g. Licensed Commercial Electrician & HT Specialist"
                hasError={Boolean(pErrors.headline)}
                {...profileForm.register("headline")}
              />
              {pErrors.headline ? <p className="text-xs text-destructive">{pErrors.headline.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_primary_cat">
                Primary Specialization {profile?.specialization_locked ? "(Admin Locked)" : ""}
              </Label>
              <Controller
                control={profileForm.control}
                name="primary_category_id"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                    disabled={Boolean(profile?.specialization_locked && profile?.primary_category_id)}
                  >
                    <SelectTrigger id="fl_primary_cat">
                      <SelectValue placeholder="Choose category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {profile?.specialization_locked ? (
                <p className="text-[11px] text-muted-foreground">
                  Worker specialization can only be changed with Administrator approval.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_availability">Availability Status</Label>
              <Controller
                control={profileForm.control}
                name="availability_status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="fl_availability">
                      <SelectValue placeholder="Availability" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="available">Available Now</SelectItem>
                      <SelectItem value="limited">Limited Availability</SelectItem>
                      <SelectItem value="unavailable">Unavailable</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fl_bio">About Your Services & Certifications</Label>
            <textarea
              id="fl_bio"
              rows={3}
              className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
              {...profileForm.register("bio")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fl_exp">Experience (Years)</Label>
              <Input id="fl_exp" type="number" min={0} max={70} className="font-mono" {...profileForm.register("experience_years")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_radius">Service Radius (km)</Label>
              <Input id="fl_radius" type="number" min={0} className="font-mono" {...profileForm.register("service_radius_km")} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="fl_city">City</Label>
              <Input id="fl_city" {...profileForm.register("city")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_state">State</Label>
              <Input id="fl_state" {...profileForm.register("region_state")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_pin">PIN Code</Label>
              <Input id="fl_pin" className="font-mono" hasError={Boolean(pErrors.postal_code)} {...profileForm.register("postal_code")} />
              {pErrors.postal_code ? <p className="text-xs text-destructive">{pErrors.postal_code.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl_country">Country</Label>
              <Input id="fl_country" maxLength={2} className="font-mono uppercase" {...profileForm.register("country_code")} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <Controller
              control={profileForm.control}
              name="is_remote"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm text-brand-primary">
                  <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(Boolean(c))} />
                  <span>Available for remote consultations / scoping</span>
                </label>
              )}
            />
            <Button type="submit" isLoading={profileForm.formState.isSubmitting}>
              {hasProfile ? "Save Freelancer Profile" : "Create Freelancer Profile"}
            </Button>
          </div>
        </form>
      </TabsContent>

      <TabsContent value="skills">
        <div className="space-y-4 rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-4">
            <Input
              placeholder="Skill name (e.g. Industrial Wiring)"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
            />
            <Select
              value={newSkillProf}
              onValueChange={(v) => setNewSkillProf(v as DraftSkillRow["proficiency"])}
            >
              <SelectTrigger>
                <SelectValue placeholder="Proficiency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="beginner">Beginner</SelectItem>
                <SelectItem value="intermediate">Intermediate</SelectItem>
                <SelectItem value="advanced">Advanced</SelectItem>
                <SelectItem value="expert">Expert</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="number"
              min={0}
              max={70}
              placeholder="Years"
              className="font-mono"
              value={newSkillYears}
              onChange={(e) => setNewSkillYears(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const name = newSkillName.trim();
                if (!name) return;
                setSkills((prev) => [
                  ...prev,
                  {
                    name,
                    proficiency: newSkillProf,
                    years_experience: Number(newSkillYears) || 0,
                  },
                ]);
                setNewSkillName("");
              }}
            >
              <Plus className="h-4 w-4" />
              Add Skill
            </Button>
          </div>

          <ul className="space-y-2">
            {skills.map((skill, idx) => (
              <li
                key={`${skill.name}-${idx}`}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium text-brand-primary">{skill.name}</span>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    {skill.proficiency} · {skill.years_experience} yrs
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSkills((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </li>
            ))}
          </ul>

          <div className="flex justify-end">
            <Button type="button" disabled={!hasProfile} isLoading={savingSkills} onClick={() => void handleSaveSkills()}>
              Save Skills
            </Button>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="portfolio" className="space-y-6">
        <form
          onSubmit={portfolioForm.handleSubmit(handleSavePortfolio)}
          className="space-y-4 rounded-lg border border-border glass-panel-3d p-6 shadow-sm"
        >
          <h2 className="font-heading text-lg font-semibold text-brand-primary">
            {editingPortfolioId ? "Edit Portfolio Item" : "Add Portfolio Work Sample"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pf_title">Project Sample Title *</Label>
              <Input id="pf_title" hasError={Boolean(itemErrors.title)} {...portfolioForm.register("title")} />
              {itemErrors.title ? <p className="text-xs text-destructive">{itemErrors.title.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf_ext_url">External Reference URL (Optional)</Label>
              <Input
                id="pf_ext_url"
                placeholder="https://portfolio.example/case-study"
                hasError={Boolean(itemErrors.external_url)}
                {...portfolioForm.register("external_url")}
              />
              {itemErrors.external_url ? (
                <p className="text-xs text-destructive">{itemErrors.external_url.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pf_desc">Work Summary & Outcome *</Label>
            <textarea
              id="pf_desc"
              rows={3}
              className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
              {...portfolioForm.register("description")}
            />
            {itemErrors.description ? (
              <p className="text-xs text-destructive">{itemErrors.description.message}</p>
            ) : null}
          </div>

          <QuarantineUploader
            entityType="portfolio"
            entityId={editingPortfolioId}
            attachments={portfolioAttachments}
            onAttachmentsChange={setPortfolioAttachments}
            disabled={!hasProfile}
          />

          <div className="flex items-center justify-between gap-3 pt-2">
            <Controller
              control={portfolioForm.control}
              name="is_published"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm text-brand-primary">
                  <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(Boolean(c))} />
                  <span>Publish to freelancer profile once all attachments scan clean</span>
                </label>
              )}
            />
            <div className="flex gap-2">
              {editingPortfolioId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingPortfolioId(null);
                    setPortfolioAttachments([]);
                    portfolioForm.reset();
                  }}
                >
                  Cancel Edit
                </Button>
              ) : null}
              <Button type="submit" disabled={!hasProfile} isLoading={portfolioForm.formState.isSubmitting}>
                {editingPortfolioId ? "Update Portfolio Item" : "Save Portfolio Item"}
              </Button>
            </div>
          </div>
        </form>

        <div className="grid gap-4 md:grid-cols-2">
          {portfolio.map((item) => (
            <div key={item.id} className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-heading text-base font-semibold text-brand-primary">{item.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                </div>
                <StatusBadge status={item.is_published && !item.has_unscanned_or_unsafe_files ? "published" : "pending"} />
              </div>

              {item.has_unscanned_or_unsafe_files ? (
                <div className="flex items-center gap-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>Public display is held until every attached file completes malware scanning cleanly.</span>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {item.attachments.map((att) => (
                  <div key={att.id} className="flex items-center gap-1.5 rounded border border-border px-2 py-1 text-xs">
                    <span className="truncate max-w-[140px]">{att.original_filename}</span>
                    <StatusBadge status={att.scan_status} />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingPortfolioId(item.id);
                    portfolioForm.reset({
                      title: item.title,
                      description: item.description,
                      category_id: item.category_id ?? "",
                      external_url: item.external_url ?? "",
                      is_published: item.is_published,
                    });
                    setPortfolioAttachments(item.attachments);
                  }}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleDeletePortfolio(item.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </TabsContent>
    </Tabs>
    </div>
  );
}
