import type { Metadata } from "next";

import { ItPageView } from "@/components/services/it-solutions/it-page-view";

export const metadata: Metadata = {
  title: "IT Freelancing & Enterprise Solutions | VORKSY",
  description:
    "Websites, landing pages, CRM/ERP software, enterprise apps, custom SaaS, and branding & UI/UX design briefs on VORKSY.",
};

export default function ItSolutionsServicePage() {
  return <ItPageView />;
}
