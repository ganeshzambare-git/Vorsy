import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import PublicServicesPage from "@/app/(public)/services/page";
import ElectricalServicePage from "@/app/(public)/services/electrical/page";
import ItSolutionsServicePage from "@/app/(public)/services/it-solutions/page";
import MediaProductionServicePage from "@/app/(public)/services/media-production/page";
import HomePage from "@/app/page";

describe("Block 3 Homepage & Three Official Service Verticals", () => {
  it("renders strictly the three official service verticals on HomePage without legacy categories", () => {
    render(<HomePage />);

    expect(screen.getAllByText(/Electrical Services/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Video Editing, Ads & Photography/i).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/IT Freelancing & Enterprise Solutions/i).length,
    ).toBeGreaterThan(0);

    expect(screen.queryByText(/Construction/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Plumbing/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Painting/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Carpentry/i)).not.toBeInTheDocument();
  });

  it("renders the /services hub linking cleanly to all three vertical routes", () => {
    render(<PublicServicesPage />);

    expect(
      screen.getByRole("heading", { name: /Three Official Service Verticals/i }),
    ).toBeInTheDocument();

    const links = screen.getAllByRole("link").map((el) => el.getAttribute("href"));
    expect(links).toContain("/services/electrical");
    expect(links).toContain("/services/media-production");
    expect(links).toContain("/services/it-solutions");
  });

  it("renders the Vinay Electrical Parts Provider sponsor banner strictly on Electrical Services", () => {
    const { unmount } = render(<ElectricalServicePage />);
    expect(
      screen.getByText(/Vinay Electrical Parts Provider/i),
    ).toBeInTheDocument();
    unmount();

    const mediaRender = render(<MediaProductionServicePage />);
    expect(
      screen.queryByText(/Vinay Electrical Parts Provider/i),
    ).not.toBeInTheDocument();
    mediaRender.unmount();

    render(<ItSolutionsServicePage />);
    expect(
      screen.queryByText(/Vinay Electrical Parts Provider/i),
    ).not.toBeInTheDocument();
  });
});
