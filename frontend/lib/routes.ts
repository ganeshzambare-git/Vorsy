export type ServiceVerticalKey = "electrical" | "media-production" | "it-solutions";

export interface ServiceVerticalMeta {
  key: ServiceVerticalKey;
  title: string;
  shortLabel: string;
  href: string;
  summary: string;
  heroTagline: string;
  deliveryModeLabel: string;
  deliverables: readonly string[];
  backendCategorySlug: string;
  requiresSponsorBadge: boolean;
}

/**
 * Authoritative VORKSY route constants for the revised 3-service architecture
 * and verified supporting authentication/workspace routes.
 */
export const APP_ROUTES = {
  home: "/",
  servicesHub: "/services",
  serviceElectrical: "/services/electrical",
  serviceMediaProduction: "/services/media-production",
  serviceItSolutions: "/services/it-solutions",
  referralProgram: "/referral-program",
  howItWorks: "/#how-it-works",
  becomeFreelancer: "/register?portal=worker",
  about: "/about",
  contact: "/contact",
  privacyPolicy: "/privacy-policy",
  termsAndConditions: "/terms-and-conditions",
  workingGuidelines: "/working-guidelines",
  commissionStructure: "/commission-structure",
  trustSafety: "/#trust-safety",
  projects: "/projects",
  login: "/login",
  adminLogin: "/admin/login",
  register: "/register",
  verifyOtp: "/verify-otp",
  forgotPassword: "/forgotpassword",
  resetPassword: "/reset-password",
  clientDashboard: "/client/dashboard",
  clientProfile: "/client/profile",
  clientNewProject: "/client/projects/new",
  clientPayments: "/client/payments",
  clientFinance: "/client/finance",
  freelancerDashboard: "/freelancer/dashboard",
  freelancerProfile: "/freelancer/profile",
  freelancerEarnings: "/freelancer/earnings",
  adminOverview: "/admin/overview",
  adminCms: "/admin/cms",
  adminProducts: "/admin/products",
  adminWatermarks: "/admin/watermarks",
  adminApprovals: "/admin/approvals",
  adminPayments: "/admin/payments",
  adminFinance: "/admin/finance",
  adminLedger: "/admin/ledger",
  adminDisputes: "/admin/disputes",
  adminMfaVerify: "/admin/mfa-verify",
} as const;

export const THREE_SERVICE_VERTICALS: readonly ServiceVerticalMeta[] = [
  {
    key: "electrical",
    title: "Electrical Services",
    shortLabel: "Electrical Services",
    href: APP_ROUTES.serviceElectrical,
    summary:
      "Residential, commercial, and industrial wiring, panels, earthing, lighting automation, switchgear, inverters/UPS, and maintenance.",
    heroTagline: "Certified residential, commercial & industrial electrical delivery across India.",
    deliveryModeLabel: "On-Site & Field Engineering",
    deliverables: [
      "Residential electrical works",
      "Commercial electrical installations",
      "Industrial electrical installations",
      "Wiring and cabling",
      "Electrical panels",
      "Earthing",
      "Lighting automation",
      "Switchgear",
      "Inverter and UPS setups",
      "Electrical maintenance and repairs",
    ],
    backendCategorySlug: "electrical",
    requiresSponsorBadge: true,
  },
  {
    key: "media-production",
    title: "Video Editing, Ads & Photography",
    shortLabel: "Media Production",
    href: APP_ROUTES.serviceMediaProduction,
    summary:
      "Short films, commercial & UGC ads, reels, model/wedding/product photography, color grading, sound design, and retouching.",
    heroTagline: "Commercial shoots, brand ads, event photography, and remote post-production.",
    deliveryModeLabel: "On-Location Shoots & Remote Editing",
    deliverables: [
      "Short films",
      "Commercial video advertisements",
      "UGC advertisements",
      "Brand advertising reels",
      "Social media video editing",
      "Model photo shoots",
      "Wedding photography",
      "Pre-wedding photography",
      "Product photography",
      "Event coverage",
      "Color grading",
      "Sound design",
      "Motion graphics",
      "Photo retouching",
      "Album and reel finalization",
    ],
    backendCategorySlug: "media-production",
    requiresSponsorBadge: false,
  },
  {
    key: "it-solutions",
    title: "IT Freelancing & Enterprise Solutions",
    shortLabel: "IT Solutions",
    href: APP_ROUTES.serviceItSolutions,
    summary:
      "Websites, e-commerce, CRM & ERP systems, inventory/billing software, automation, cloud deployment, branding, and UI/UX design.",
    heroTagline: "Full-stack web apps, CRM/ERP software, automation, cloud & product UI/UX.",
    deliveryModeLabel: "Remote & Global Enterprise Delivery",
    deliverables: [
      "Website development",
      "Landing pages",
      "Corporate websites",
      "Portfolios",
      "E-commerce stores",
      "CRM systems",
      "ERP software",
      "Inventory and billing software",
      "Workflow automation",
      "Enterprise applications",
      "Custom web and mobile applications",
      "API integrations",
      "Cloud deployment",
      "Branding and logo design",
      "UI/UX design",
    ],
    backendCategorySlug: "it-solutions",
    requiresSponsorBadge: false,
  },
] as const;

export const WATERMARK_SPEC = {
  brandAssetPath: "/assets/brand/vorksy-full-watermark.png",
  sponsorAssetPath: "/assets/sponsors/vinay-electrical.png",
  sponsorDisplayName: "Vinay Electrical Parts Provider",
  minOpacity: 0.35,
  maxOpacity: 0.55,
  minWidthRatio: 0.18,
  maxWidthRatio: 0.22,
} as const;
