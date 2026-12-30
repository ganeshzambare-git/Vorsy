import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AboutPage from "@/app/(public)/about/page";
import CommissionStructurePage from "@/app/(public)/commission-structure/page";
import PrivacyPolicyPage from "@/app/(public)/privacy-policy/page";
import ReferralProgramPage from "@/app/(public)/referral-program/page";
import TermsAndConditionsPage from "@/app/(public)/terms-and-conditions/page";
import WorkingGuidelinesPage from "@/app/(public)/working-guidelines/page";
import { AdminCmsView } from "@/components/admin/admin-cms-view";
import {
  CommissionStructureSection,
  HeroSection,
  PlatformArchitectureSection,
  TestimonialsSection,
} from "@/components/landing/landing-sections";
import { ItShowcaseSections } from "@/components/services/it-solutions/it-showcase-sections";
import { DEFAULT_HOMEPAGE_CMS } from "@/lib/api/cms";

describe("VORKSY UI/UX Redesign, 5% Fee Parity, Referral Program & Admin CMS", () => {
  it("renders first-screen Hero, 3-card announcement panel, 5% fee parity, and upcoming offers strip", () => {
    render(<HeroSection />);
    expect(
      screen.getByRole("heading", { name: /YOUR IDEAS\. OUR TALENT\. LIMITLESS POSSIBILITIES\./i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/BRING YOUR PROJECTS TO VORKSY/i)).toBeInTheDocument();
    expect(screen.getByText(/10% COMMISSION ON SITE OR PROJECT REFERRALS/i)).toBeInTheDocument();
    expect(screen.getByText(/REFER TALENT\. EARN REWARDS\./i)).toBeInTheDocument();
    expect(screen.getByText(/Referral Reward: Amount Disclosed Soon/i)).toBeInTheDocument();
    expect(screen.getByText(/EXCITING OFFERS ARE COMING SOON!/i)).toBeInTheDocument();
  });

  it("renders /referral-program with COMING SOON and undisclosed reward amount", () => {
    render(<ReferralProgramPage />);
    expect(screen.getByText(/YOUR NETWORK\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/REWARD AMOUNT — DISCLOSED SOON/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /withdraw|claim payout/i })).not.toBeInTheDocument();
  });

  it("renders AI Development & Automation section on IT Solutions showcase", () => {
    const onSelectSolution = vi.fn();
    render(<ItShowcaseSections onSelectSolution={onSelectSolution} />);
    expect(
      screen.getByRole("heading", { name: /AI Applications, LLM Agents & Data Intelligence/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Start an AI & Automation Project/i }));
    expect(onSelectSolution).toHaveBeenCalledWith("Custom Application");
  });

  it("loads, saves draft, publishes, and rolls back Homepage CMS in AdminCmsView", async () => {
    const adminPayload = {
      ...DEFAULT_HOMEPAGE_CMS,
      id: "cms-1",
      slug: "default",
      status: "draft" as const,
      version: 1,
      updated_by: "adm-1",
      published_by: null,
      updated_at: "2026-12-28T10:00:00Z",
    };
    const revPayload = [
      {
        id: "rev-1",
        version: 1,
        action: "draft_saved",
        snapshot: { hero_headline: DEFAULT_HOMEPAGE_CMS.hero_headline },
        actor_user_id: "adm-1",
        created_at: "2026-12-28T09:55:00Z",
      },
    ];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      const jsonHeaders = { "Content-Type": "application/json" };
      if (url.includes("/admin/cms/homepage/revisions") && method === "GET") {
        return new Response(JSON.stringify(revPayload), { status: 200, headers: jsonHeaders });
      }
      if (url.includes("/admin/cms/homepage/publish") && method === "POST") {
        return new Response(
          JSON.stringify({ ...adminPayload, version: 2, status: "published" }),
          { status: 200, headers: jsonHeaders },
        );
      }
      if (url.includes("/admin/cms/homepage") && method === "GET") {
        return new Response(JSON.stringify(adminPayload), { status: 200, headers: jsonHeaders });
      }
      if (url.includes("/admin/cms/homepage") && method === "PUT") {
        return new Response(
          JSON.stringify({ ...adminPayload, version: 2, hero_headline: "UPDATED HEADLINE" }),
          { status: 200, headers: jsonHeaders },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    render(<AdminCmsView />);
    await waitFor(() => {
      expect(screen.getByDisplayValue(DEFAULT_HOMEPAGE_CMS.hero_headline)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Draft/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringMatching(/\/admin\/cms\/homepage\?slug=default$/),
        expect.objectContaining({ method: "PUT" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Publish to Homepage/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringMatching(/\/admin\/cms\/homepage\/publish\?slug=default$/),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fetchSpy.mockRestore();
  });

  it("renders community reviews without Sample Demo and posts a new user review", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      const jsonHeaders = { "Content-Type": "application/json" };
      if (url.endsWith("/public/testimonials") && method === "GET") {
        return new Response(JSON.stringify([]), { status: 200, headers: jsonHeaders });
      }
      if (url.endsWith("/public/testimonials") && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "rev-new-1",
            reviewer_name: "Kiran Patil",
            role_label: "Founder · Pune",
            service_vertical: "electrical",
            rating: 5,
            quote: "Super clean concealed wiring and fast inspection by the VORKSY crew.",
            created_at: "2026-12-28T12:00:00Z",
          }),
          { status: 201, headers: jsonHeaders },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    render(<TestimonialsSection />);
    expect(screen.queryByText(/Sample Demo/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Reviewer Name"), {
      target: { value: "Kiran Patil" },
    });
    fireEvent.change(screen.getByLabelText("Role and City"), {
      target: { value: "Founder · Pune" },
    });
    fireEvent.change(screen.getByLabelText("Review Message"), {
      target: { value: "Super clean concealed wiring and fast inspection by the VORKSY crew." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Post Review/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Thank you! Your review is now live in the community carousel\./i),
      ).toBeInTheDocument();
      expect(screen.getByText("Kiran Patil")).toBeInTheDocument();
    });

    fetchSpy.mockRestore();
  });

  it("renders Privacy Policy, Terms, Working Guidelines, Commission Structure, Architecture & 5-member About Team", () => {
    const { unmount: u1 } = render(<PrivacyPolicyPage />);
    expect(screen.getByText(/YOUR DATA\. YOUR TRUST\./i)).toBeInTheDocument();
    expect(screen.getByText(/3\.3 Public Data vs Private Data/i)).toBeInTheDocument();
    u1();

    const { unmount: u2 } = render(<TermsAndConditionsPage />);
    expect(screen.getByText(/MARKETPLACE TERMS/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Platform Commission/i })).toBeInTheDocument();
    u2();

    const { unmount: u3 } = render(<WorkingGuidelinesPage />);
    expect(screen.getByText(/HOW WE WORK\./i)).toBeInTheDocument();
    expect(screen.getByText(/5\.3 Electrical Project Guidelines/i)).toBeInTheDocument();
    u3();

    const { unmount: u4 } = render(<CommissionStructurePage />);
    expect(screen.getByText(/A CLEAR 10% PLATFORM COMMISSION\./i)).toBeInTheDocument();
    expect(screen.getByText(/10% SITE OR PROJECT REFERRAL COMMISSION\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/₹1,000/).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/REFERRAL REWARD AMOUNT — DISCLOSED SOON/i)).toBeInTheDocument();
    u4();

    const { unmount: u5 } = render(<AboutPage />);
    expect(screen.getByText(/WE ARE VORKSY\./i)).toBeInTheDocument();
    expect(screen.getByText("Ganesh Zambare")).toBeInTheDocument();
    expect(screen.getByText(/\[CFO NAME — TO BE PROVIDED\]/i)).toBeInTheDocument();
    u5();

    render(
      <div>
        <CommissionStructureSection />
        <PlatformArchitectureSection />
      </div>,
    );
    expect(screen.getByText(/A CLEAR 10% PLATFORM COMMISSION\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/BUILT ON A STRUCTURED PROJECT AND FREELANCER ECOSYSTEM\./i),
    ).toBeInTheDocument();
  });
});
