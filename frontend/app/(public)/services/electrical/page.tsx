import type { Metadata } from "next";

import { ElectricalPageView } from "@/components/services/electrical/electrical-page-view";

export const metadata: Metadata = {
  title: "Electrical Services | VORKSY",
  description:
    "Residential, commercial, and industrial electrical services, wiring, control panels, and verified project submission on VORKSY.",
};

export default function ElectricalServicePage() {
  return <ElectricalPageView />;
}
