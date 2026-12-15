import type { NavItem, UserRole } from "@/types";

export const SITE_CONFIG = {
  name: "VORKSY",
  tagline: "Multi-Service Freelancing Marketplace",
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1",
} as const;

export const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  public: [
    { label: "Explore Services", href: "/services", icon: "compass" },
    { label: "Browse Projects", href: "/projects", icon: "briefcase" },
    { label: "How It Works", href: "/#workflow", icon: "sparkles" },
  ],
  client: [
    { label: "Overview", href: "/client", icon: "layout-dashboard" },
    { label: "My Projects", href: "/client/projects", icon: "briefcase" },
    { label: "Contracts & Milestones", href: "/client/contracts", icon: "file-text" },
    { label: "Payments & Escrow", href: "/client/payments", icon: "wallet" },
    { label: "Settings", href: "/client/settings", icon: "settings" },
  ],
  freelancer: [
    { label: "Overview", href: "/freelancer", icon: "layout-dashboard" },
    { label: "Find Work", href: "/freelancer/projects", icon: "compass" },
    { label: "Proposals", href: "/freelancer/applications", icon: "briefcase" },
    { label: "Contracts & Delivery", href: "/freelancer/contracts", icon: "file-text" },
    { label: "Payouts", href: "/freelancer/payouts", icon: "wallet" },
  ],
  admin: [
    { label: "Moderation Queue", href: "/admin", icon: "shield" },
    { label: "Projects Review", href: "/admin/projects", icon: "folder-check" },
    { label: "Users & KYC", href: "/admin/users", icon: "users" },
    { label: "Disputes & Ledger", href: "/admin/disputes", icon: "wallet" },
    { label: "Audit Logs", href: "/admin/audit", icon: "file-text" },
  ],
};
