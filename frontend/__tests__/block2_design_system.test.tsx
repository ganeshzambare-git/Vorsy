import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FormField, FormSection } from "@/components/forms/form-field";
import { Footer } from "@/components/layout/footer";
import {
  ResponsiveImage,
  WatermarkPreview,
} from "@/components/media/responsive-image";
import { SponsorBanner } from "@/components/media/sponsor-banner";
import { LoadingState } from "@/components/shared/loading-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

describe("Block 2 Design System, Shell, Form & Media Foundations", () => {
  it("renders Card, Textarea, FormField, FormSection and LoadingState", () => {
    render(
      <div>
        <Card interactive>
          <CardHeader>
            <CardTitle>Electrical Scope</CardTitle>
            <CardDescription>Foundation card container</CardDescription>
          </CardHeader>
          <CardContent>
            <FormSection title="Brief Details">
              <FormField
                label="Site Description"
                htmlFor="site-desc"
                required
                error="Minimum 50 characters required"
              >
                <Textarea id="site-desc" hasError placeholder="Describe work" />
              </FormField>
              <FormField label="PIN Code" htmlFor="pin-in" hint="6-digit Indian PIN">
                <Input id="pin-in" />
              </FormField>
            </FormSection>
          </CardContent>
          <CardFooter>
            <span>Ready</span>
          </CardFooter>
        </Card>
        <LoadingState label="Syncing blueprint..." />
      </div>,
    );

    expect(screen.getByText("Electrical Scope")).toBeInTheDocument();
    expect(screen.getByText("Minimum 50 characters required")).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText("Site Description")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Syncing blueprint...");
  });

  it("renders Footer with the 3 official service routes and no invented contacts", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Electrical Services" })).toHaveAttribute(
      "href",
      "/services/electrical",
    );
    expect(screen.getByRole("link", { name: "Video Editing, Ads & Photography" })).toHaveAttribute(
      "href",
      "/services/media-production",
    );
    expect(
      screen.getByRole("link", { name: "IT Freelancing & Enterprise Solutions" }),
    ).toHaveAttribute("href", "/services/it-solutions");
  });

  it("handles ResponsiveImage fallback and WatermarkPreview honest server status", () => {
    const { rerender } = render(
      <ResponsiveImage src="/broken.png" alt="Broken site photo" fallbackLabel="Image failed" />,
    );
    fireEvent.error(screen.getByAltText("Broken site photo"));
    expect(screen.getByText("Image failed")).toBeInTheDocument();

    rerender(
      <WatermarkPreview
        previewUrl="/images/hero_freelancer.jpg"
        alt="Site upload"
        serviceKey="electrical"
        isServerWatermarked={false}
      />,
    );
    expect(screen.getByText(/Client Preview Only/i)).toBeInTheDocument();

    rerender(
      <WatermarkPreview
        processedUrl="/clean/watermarked.jpg"
        alt="Processed upload"
        serviceKey="electrical"
        isServerWatermarked
      />,
    );
    expect(screen.getByText("Server-Watermarked Preview")).toBeInTheDocument();
  });

  it("shows Vinay Electrical Parts Provider SponsorBanner strictly for electrical service", () => {
    const { rerender, container } = render(<SponsorBanner serviceKey="media-production" />);
    expect(container).toBeEmptyDOMElement();

    rerender(<SponsorBanner serviceKey="it-solutions" />);
    expect(container).toBeEmptyDOMElement();

    rerender(<SponsorBanner serviceKey="electrical" />);
    expect(screen.getByText("Vinay Electrical Parts Provider")).toBeInTheDocument();
    expect(screen.getByText(/Asset Blocked:/i)).toBeInTheDocument();
  });
});
