export type UserRole = "public" | "client" | "freelancer" | "admin";

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface NavItem {
  label: string;
  href: string;
  icon:
    | "compass"
    | "briefcase"
    | "file-text"
    | "wallet"
    | "shield"
    | "users"
    | "folder-check"
    | "settings"
    | "layout-dashboard"
    | "sparkles";
  badge?: string;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "destructive";
}
