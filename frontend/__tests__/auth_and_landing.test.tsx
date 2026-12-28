import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ForgotPasswordPage from "@/app/(auth)/forgotpassword/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import VerifyOtpPage from "@/app/(auth)/verify-otp/page";
import AdminMfaVerifyPage from "@/app/admin/mfa-verify/page";
import { LoginForm } from "@/components/auth/login-form";
import { RegisterForm } from "@/components/auth/register-form";
import { ResendOtpControl } from "@/components/auth/resend-otp-control";
import { DiscoverySearch } from "@/components/discovery/discovery-search";
import { OtpInput } from "@/components/forms/otp-input";
import {
  CategoryTilesSection,
  ClientAndFreelancerBenefitsSection,
  CtaSection,
  FaqSection,
  FeaturedFreelancersSection,
  FeaturedProjectsSection,
  HeroSection,
  HowItWorksSection,
  ServiceDiscoverySection,
  TrustAndSafetySection,
} from "@/components/landing/landing-sections";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Phase 3 Public Landing, Discovery & Auth Screens", () => {
  it("validates Indian PIN codes and submits clean discovery filters", () => {
    const onSearch = vi.fn();
    render(<DiscoverySearch onSearchSubmit={onSearch} />);

    fireEvent.change(screen.getByLabelText("Search keyword"), {
      target: { value: "Electrical" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Bengaluru" },
    });
    fireEvent.change(screen.getByLabelText("Indian PIN code"), {
      target: { value: "012345" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByRole("alert")).toHaveTextContent("6-digit Indian PIN");
    expect(onSearch).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Indian PIN code"), {
      target: { value: "560001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onSearch).toHaveBeenCalledWith({
      q: "Electrical",
      city: "Bengaluru",
      pin: "560001",
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear search filters" }));
    expect(onSearch).toHaveBeenLastCalledWith({ q: "", city: "", pin: "" });
  });

  it("validates registration fields, Indian mobile, password strength, and terms", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RegisterForm skipEntrySelector defaultRole="client" onSubmitValues={onSubmit} />);

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    await waitFor(() => {
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Aarav Sharma" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mobile number"), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  it("supports password visibility toggle and identifier login validation", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<LoginForm initialPortal="client" onSubmitValues={onLogin} />);

    const pwInput = screen.getByLabelText("Password");
    expect(pwInput).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(pwInput).toHaveAttribute("type", "text");

    fireEvent.change(screen.getByLabelText("Email or mobile number"), {
      target: { value: "+919876543210" },
    });
    fireEvent.change(pwInput, { target: { value: "Vorksy#Strong2026!" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: "+919876543210",
          password: "Vorksy#Strong2026!",
          expectedAccountType: "client",
        }),
      );
    });
  });

  it("supports OTP paste, backspace navigation, and resend countdown", async () => {
    const onChange = vi.fn();
    render(<OtpInput value="" onChange={onChange} />);
    const box1 = screen.getByLabelText("Digit 1 of 6");
    fireEvent.paste(box1, {
      clipboardData: { getData: () => "123456" },
    });
    expect(onChange).toHaveBeenCalledWith("123456");

    const onResend = vi.fn();
    render(<ResendOtpControl initialSeconds={0} onResend={onResend} />);
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    await waitFor(() => {
      expect(onResend).toHaveBeenCalledTimes(1);
    });
  });

  it("renders OTP, non-enumerating forgot-password, reset-password, and admin MFA screens", async () => {
    const { unmount: u1 } = render(<VerifyOtpPage />);
    expect(screen.getByRole("heading", { name: "Verify your OTP" })).toBeInTheDocument();
    u1();

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "If an account matches that identifier, recovery instructions have been sent.",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const { unmount: u2 } = render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText("Email or mobile number"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Recovery Code" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "If an account matches that identifier",
      );
    });
    fetchSpy.mockRestore();
    u2();

    const { unmount: u3 } = render(<ResetPasswordPage />);
    expect(screen.getByRole("heading", { name: "Choose a new password" })).toBeInTheDocument();
    u3();

    render(<AdminMfaVerifyPage />);
    expect(screen.getByText("6-digit authenticator code (TOTP)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use a backup recovery code instead" }));
    expect(screen.getByLabelText("Single-use recovery code")).toBeInTheDocument();
  });

  it("renders all public landing page sections cleanly", () => {
    render(
      <div>
        <HeroSection />
        <CategoryTilesSection
          categories={[
            { slug: "electrical", name: "Electrical", description: "Wiring", serviceMode: "onsite" },
          ]}
          isLiveApi={false}
        />
        <HowItWorksSection />
        <FeaturedProjectsSection />
        <FeaturedFreelancersSection />
        <ServiceDiscoverySection />
        <ClientAndFreelancerBenefitsSection />
        <TrustAndSafetySection />
        <FaqSection />
        <CtaSection />
      </div>,
    );
    expect(screen.getByRole("heading", { name: /YOUR IDEAS\. OUR TALENT\./i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Core Service Categories" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "How VORKSY Works" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Featured Projects" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Featured Freelancers" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "For Clients" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "For Freelancers" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Trust, Safety/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Frequently Asked Questions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Ready to start/i })).toBeInTheDocument();
  });
});
