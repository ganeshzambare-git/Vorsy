import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import {
  FirstMediaSequenceSection,
  SecondEngineeringSequenceSection,
} from "@/components/landing/six-video-sequences";
import { FeaturedProductsSection } from "@/components/products/featured-products-section";
import {
  CategoryTilesSection,
  ClientAndFreelancerBenefitsSection,
  CommissionStructureSection,
  CredibilityStatsSection,
  CtaSection,
  FaqSection,
  FeaturedFreelancersSection,
  FeaturedProjectsSection,
  HeroSection,
  HowItWorksSection,
  PlatformArchitectureSection,
  SearchSection,
  ServiceDiscoverySection,
  TestimonialsSection,
  ThreeServiceVerticalsSection,
  TrustAndSafetySection,
} from "@/components/landing/landing-sections";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-vorksy-cream text-black">
      {/* 1. Header and navigation */}
      <Header role="public" />
      <main className="flex-1">
        {/* 2. Hero section */}
        <HeroSection />
        {/* 3. Keyword and location search */}
        <SearchSection />
        {/* 3b. First Cinematic Sequence (Videos 01–03: Photography, Video Editing & Advertising) */}
        <FirstMediaSequenceSection />
        {/* 4. Asymmetric credibility & sample targets */}
        <CredibilityStatsSection />
        {/* 5. Three official service cards (Electrical, Media Production, IT Solutions) */}
        <CategoryTilesSection />
        {/* 6. Three dedicated service sections & deliverables */}
        <ThreeServiceVerticalsSection />
        {/* 6b. 5% Commission Structure across all 3 categories */}
        <CommissionStructureSection />
        {/* 6c. Platform Architecture Highlights */}
        <PlatformArchitectureSection />
        {/* 7. How VORKSY works */}
        <HowItWorksSection />
        {/* 8. Featured projects */}
        <FeaturedProjectsSection />
        {/* Featured showcase products (live published only) */}
        <FeaturedProductsSection />
        {/* 9. Featured freelancers */}
        <FeaturedFreelancersSection />
        {/* 10. Service discovery section */}
        <ServiceDiscoverySection />
        {/* 11. Client benefits & Freelancer benefits */}
        <ClientAndFreelancerBenefitsSection />
        {/* 12. Sample community testimonials */}
        <TestimonialsSection />
        {/* 13. Trust and safety section */}
        <TrustAndSafetySection />
        {/* 14. Frequently asked questions */}
        <FaqSection />
        {/* 14b. Second Cinematic Sequence (Videos 04–06: Electrical, IT Systems & Brand Execution) */}
        <SecondEngineeringSequenceSection />
        {/* 15. Call-to-action section */}
        <CtaSection />
      </main>
      {/* 16. Footer */}
      <Footer />
    </div>
  );
}
