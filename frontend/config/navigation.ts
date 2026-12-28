import { APP_ROUTES } from "@/lib/routes";
import type { NavItem, UserRole } from "@/types";

export const SITE_CONFIG = {
  name: "VORKSY",
  tagline: "Where Ideas Meet Talent",
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1",
} as const;

export const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  public: [
    { label: "Home", href: APP_ROUTES.home, icon: "layout-dashboard" },
    { label: "Electrical Services", href: APP_ROUTES.serviceElectrical, icon: "sparkles" },
    { label: "Media Production", href: APP_ROUTES.serviceMediaProduction, icon: "compass" },
    { label: "IT Solutions", href: APP_ROUTES.serviceItSolutions, icon: "briefcase" },
    { label: "About", href: APP_ROUTES.about, icon: "users" },
    { label: "Contact", href: APP_ROUTES.contact, icon: "file-text" },
  ],
  client: [
    { label: "Dashboard", href: APP_ROUTES.clientDashboard, icon: "layout-dashboard" },
    { label: "New Project", href: APP_ROUTES.clientNewProject, icon: "briefcase" },
    { label: "Payments", href: APP_ROUTES.clientPayments, icon: "wallet" },
    { label: "Profile & Privacy", href: APP_ROUTES.clientProfile, icon: "settings" },
  ],
  freelancer: [
    { label: "Dashboard", href: APP_ROUTES.freelancerDashboard, icon: "layout-dashboard" },
    { label: "Profile & Portfolio", href: APP_ROUTES.freelancerProfile, icon: "users" },
    { label: "Find Work", href: APP_ROUTES.projects, icon: "compass" },
  ],
  admin: [
    { label: "Overview", href: APP_ROUTES.adminOverview, icon: "layout-dashboard" },
    { label: "Products", href: APP_ROUTES.adminProducts, icon: "briefcase" },
    { label: "Watermarks", href: APP_ROUTES.adminWatermarks, icon: "sparkles" },
    { label: "Approval Queue", href: APP_ROUTES.adminApprovals, icon: "folder-check" },
    { label: "Payments", href: APP_ROUTES.adminPayments, icon: "wallet" },
    { label: "Finance Summary", href: APP_ROUTES.adminFinance, icon: "wallet" },
    { label: "Admin Ledger", href: APP_ROUTES.adminLedger, icon: "file-text" },
    { label: "Disputes Queue", href: APP_ROUTES.adminDisputes, icon: "shield" },
    { label: "MFA Security", href: APP_ROUTES.adminMfaVerify, icon: "settings" },
  ],
};
