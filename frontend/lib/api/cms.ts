import { apiRequest } from "@/lib/apiclient";

export interface HomepageCmsConfig {
  status: string;
  version: number;
  platform_fee_percent: number;
  platform_fee_bps: number;
  hero_headline: string;
  hero_subheadline: string;
  hero_primary_cta_label: string;
  hero_secondary_cta_label: string;
  hero_image_url: string | null;
  fee_announcement_title: string;
  fee_announcement_description: string;
  referral_title: string;
  referral_description: string;
  referral_badge_text: string;
  offers_banner_title: string;
  offers_banner_description: string;
  offers_badge_text: string;
  extra_sections: Record<string, unknown>;
  published_at: string | null;
}

export interface HomepageCmsAdminConfig extends HomepageCmsConfig {
  id: string;
  slug: string;
  updated_by: string | null;
  published_by: string | null;
  updated_at: string;
}

export interface HomepageCmsRevision {
  id: string;
  version: number;
  action: string;
  snapshot: Record<string, unknown>;
  actor_user_id: string;
  created_at: string;
}

export interface PublicServiceReview {
  id: string;
  reviewer_name: string;
  role_label: string;
  service_vertical: "electrical" | "media_production" | "it_solutions";
  rating: number;
  quote: string;
  created_at: string;
}

export const DEFAULT_HOMEPAGE_CMS: HomepageCmsConfig = {
  status: "published",
  version: 1,
  platform_fee_percent: 10,
  platform_fee_bps: 1000,
  hero_headline: "YOUR IDEAS. OUR TALENT. LIMITLESS POSSIBILITIES.",
  hero_subheadline:
    "From electrical projects and photography to AI development and enterprise IT solutions, VORKSY connects you with the right professionals to turn your ideas into reality.",
  hero_primary_cta_label: "Post Your Project",
  hero_secondary_cta_label: "Become a Freelancer",
  hero_image_url: "/images/media/model-photography-editorial.jpg",
  fee_announcement_title: "10% COMMISSION ON SITE OR PROJECT REFERRALS",
  fee_announcement_description:
    "Provide working sites, electrical sites, photography shoots, or AI & IT projects to VORKSY and earn a 10% site or project referral commission.",
  referral_title: "REFER TALENT. EARN REWARDS.",
  referral_description:
    "Know someone who can bring customers, electrical projects, photography assignments, AI projects, or IT freelancing opportunities to VORKSY? Refer them and become part of our growing community.",
  referral_badge_text: "COMING SOON",
  offers_banner_title: "EXCITING OFFERS ARE COMING SOON!",
  offers_banner_description:
    "New opportunities, special launch offers, and exciting rewards are on the way. Stay connected with VORKSY.",
  offers_badge_text: "COMING SOON",
  extra_sections: {
    referral_reward_disclosure: "Referral Reward: Amount Disclosed Soon",
    project_card_title: "BRING YOUR PROJECTS TO VORKSY",
  },
  published_at: null,
};

export type CmsDocumentSlug =
  | "default"
  | "privacy-policy"
  | "terms-and-conditions"
  | "working-guidelines"
  | "about-team";

export const cmsApi = {
  getPublicHomepageConfig(slug: CmsDocumentSlug = "default"): Promise<HomepageCmsConfig> {
    return apiRequest<HomepageCmsConfig>(`/public/homepage-config?slug=${encodeURIComponent(slug)}`);
  },

  getAdminHomepageCms(slug: CmsDocumentSlug = "default"): Promise<HomepageCmsAdminConfig> {
    return apiRequest<HomepageCmsAdminConfig>(
      `/admin/cms/homepage?slug=${encodeURIComponent(slug)}`,
    );
  },

  saveDraft(payload: {
    hero_headline: string;
    hero_subheadline: string;
    hero_primary_cta_label: string;
    hero_secondary_cta_label: string;
    hero_image_url: string | null;
    fee_announcement_title: string;
    fee_announcement_description: string;
    referral_title: string;
    referral_description: string;
    referral_badge_text: string;
    offers_banner_title: string;
    offers_banner_description: string;
    offers_badge_text: string;
    extra_sections: Record<string, unknown>;
  }, slug: CmsDocumentSlug = "default"): Promise<HomepageCmsAdminConfig> {
    return apiRequest<HomepageCmsAdminConfig>(
      `/admin/cms/homepage?slug=${encodeURIComponent(slug)}`,
      {
        method: "PUT",
        body: payload,
      },
    );
  },

  publish(slug: CmsDocumentSlug = "default"): Promise<HomepageCmsAdminConfig> {
    return apiRequest<HomepageCmsAdminConfig>(
      `/admin/cms/homepage/publish?slug=${encodeURIComponent(slug)}`,
      {
        method: "POST",
      },
    );
  },

  listRevisions(slug: CmsDocumentSlug = "default"): Promise<HomepageCmsRevision[]> {
    return apiRequest<HomepageCmsRevision[]>(
      `/admin/cms/homepage/revisions?slug=${encodeURIComponent(slug)}`,
    );
  },

  rollback(revisionId: string): Promise<HomepageCmsAdminConfig> {
    return apiRequest<HomepageCmsAdminConfig>(
      `/admin/cms/homepage/rollback/${encodeURIComponent(revisionId)}`,
      { method: "POST" },
    );
  },

  listPublicReviews(): Promise<PublicServiceReview[]> {
    return apiRequest<PublicServiceReview[]>("/public/testimonials");
  },

  submitPublicReview(payload: {
    reviewer_name: string;
    role_label: string;
    service_vertical: "electrical" | "media_production" | "it_solutions";
    rating: number;
    quote: string;
  }): Promise<PublicServiceReview> {
    return apiRequest<PublicServiceReview>("/public/testimonials", {
      method: "POST",
      body: payload,
    });
  },
};
