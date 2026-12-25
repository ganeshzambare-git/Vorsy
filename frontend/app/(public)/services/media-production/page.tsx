import type { Metadata } from "next";

import { MediaProductionPageView } from "@/components/services/media-production/media-production-page-view";

export const metadata: Metadata = {
  title: "Video Editing, Ads & Photography | VORKSY",
  description:
    "Commercial video production, UGC ads, photography shoots, and remote post-production creative briefs on VORKSY.",
};

export default function MediaProductionServicePage() {
  return <MediaProductionPageView />;
}
