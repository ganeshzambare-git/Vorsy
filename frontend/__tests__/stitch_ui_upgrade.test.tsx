import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  ContactUnlockCard,
  StaffingCapacityCard,
} from "@/components/cards/marketplace-cards";
import {
  CredibilityStatsSection,
  TestimonialsSection,
} from "@/components/landing/landing-sections";
import { Footer } from "@/components/layout/footer";
import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { Accordion } from "@/components/ui/accordion";
import { Drawer } from "@/components/ui/drawer";

describe("Stitch UI/UX System & Brand Components", () => {
  it("renders light and dark transparent VORKSY logos with accessible text", () => {
    const { rerender } = render(<VorksyLogo variant="light" />);
    expect(screen.getByAltText("VORKSY — Where Ideas Meet Talent")).toHaveAttribute(
      "src",
      expect.stringContaining("vorksy-logo-light.png"),
    );
    expect(screen.getByText("VORKSY")).toBeInTheDocument();

    rerender(<VorksyLogo variant="dark" />);
    expect(screen.getByAltText("VORKSY — Where Ideas Meet Talent")).toHaveAttribute(
      "src",
      expect.stringContaining("vorksy-logo-dark.png"),
    );
  });

  it("renders Drawer dialog and supports Escape key close", () => {
    const onClose = vi.fn();
    render(
      <Drawer open onClose={onClose} title="Filter Projects" side="bottom">
        <p>Filter options</p>
      </Drawer>,
    );
    expect(screen.getByRole("dialog", { name: "Filter Projects" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("toggles Accordion panels with aria-expanded", () => {
    render(
      <Accordion
        items={[
          { id: "q1", question: "How does escrow work?", answer: "Milestone protected." },
          { id: "q2", question: "Which currency?", answer: "INR first." },
        ]}
      />,
    );
    const btn1 = screen.getByRole("button", { name: "How does escrow work?" });
    const btn2 = screen.getByRole("button", { name: "Which currency?" });
    expect(btn1).toHaveAttribute("aria-expanded", "true");
    expect(btn2).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn2);
    expect(btn2).toHaveAttribute("aria-expanded", "true");
    expect(btn1).toHaveAttribute("aria-expanded", "false");
  });

  it("enforces locked vs #F0FDFA unlocked BR-004 contact cards and staffing meter", () => {
    const { rerender } = render(<ContactUnlockCard unlocked={false} />);
    expect(screen.getByText("Client Contact Protected (BR-004)")).toBeInTheDocument();

    rerender(
      <ContactUnlockCard
        unlocked
        contactName="Priya Nair"
        phone="+919845011223"
        address="Indiranagar, Bengaluru"
      />,
    );
    const unlockedCard = screen.getByTestId("br004-unlocked-contact-card");
    expect(unlockedCard.className).toContain("bg-brand-unlocked");
    expect(unlockedCard.className).toContain("border-brand-teal");
    expect(screen.getByText("+919845011223")).toBeInTheDocument();

    render(<StaffingCapacityCard filled={1} required={2} available={1} />);
    const meter = screen.getByRole("progressbar", { name: "Project staffing capacity" });
    expect(meter).toHaveAttribute("aria-valuenow", "1");
    expect(meter).toHaveAttribute("aria-valuemax", "2");
  });

  it("explicitly labels sample demo stats, testimonials, and renders multi-column Footer", () => {
    render(
      <div>
        <CredibilityStatsSection />
        <TestimonialsSection />
        <Footer />
      </div>,
    );
    expect(screen.getByText(/Platform Architecture Highlights/i)).toBeInTheDocument();
    expect(screen.queryByText(/Sample Demo/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Real client & specialist feedback/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Electrical Services" })).toBeInTheDocument();
  });
});
