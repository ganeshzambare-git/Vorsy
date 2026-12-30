import { OrbitContainer, OrbitSectionTransition } from "@/components/3d";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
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
    <div className="relative flex min-h-screen flex-col text-spatial-text">
      {/* 1. Header and navigation */}
      <Header role="public" />
      <main className="flex-1">
        <OrbitContainer>
          {/* 2. Hero section */}
          <OrbitSectionTransition sectionId="hero">
            <HeroSection />
          </OrbitSectionTransition>
          {/* 3. Keyword and location search */}
          <OrbitSectionTransition sectionId="search">
            <SearchSection />
          </OrbitSectionTransition>
          {/* 4. Asymmetric credibility & sample targets */}
          <OrbitSectionTransition sectionId="about">
            <CredibilityStatsSection />
          </OrbitSectionTransition>
          {/* 5. Three official service cards */}
          <OrbitSectionTransition sectionId="categories">
            <CategoryTilesSection />
          </OrbitSectionTransition>
          {/* 6. Three dedicated service sections & deliverables */}
          <OrbitSectionTransition sectionId="verticals">
            <ThreeServiceVerticalsSection />
          </OrbitSectionTransition>
          {/* 6b. 5% Commission Structure */}
          <OrbitSectionTransition sectionId="commission">
            <CommissionStructureSection />
          </OrbitSectionTransition>
          {/* 6c. Platform Architecture Highlights */}
          <OrbitSectionTransition sectionId="architecture">
            <PlatformArchitectureSection />
          </OrbitSectionTransition>
          {/* 7. How VORKSY works */}
          <OrbitSectionTransition sectionId="how-it-works">
            <HowItWorksSection />
          </OrbitSectionTransition>
          {/* 8. Featured projects */}
          <OrbitSectionTransition sectionId="projects">
            <FeaturedProjectsSection />
          </OrbitSectionTransition>
          {/* Featured showcase products */}
          <OrbitSectionTransition sectionId="products">
            <FeaturedProductsSection />
          </OrbitSectionTransition>
          {/* 9. Featured freelancers */}
          <OrbitSectionTransition sectionId="talent">
            <FeaturedFreelancersSection />
          </OrbitSectionTransition>
          {/* 10. Service discovery section */}
          <OrbitSectionTransition sectionId="discovery">
            <ServiceDiscoverySection />
          </OrbitSectionTransition>
          {/* 11. Client & Freelancer benefits */}
          <OrbitSectionTransition sectionId="benefits">
            <ClientAndFreelancerBenefitsSection />
          </OrbitSectionTransition>
          {/* 12. Community testimonials */}
          <OrbitSectionTransition sectionId="testimonials">
            <TestimonialsSection />
          </OrbitSectionTransition>
          {/* 13. Trust and safety */}
          <OrbitSectionTransition sectionId="trust">
            <TrustAndSafetySection />
          </OrbitSectionTransition>
          {/* 14. Frequently asked questions */}
          <OrbitSectionTransition sectionId="faq">
            <FaqSection />
          </OrbitSectionTransition>
          {/* 15. Call-to-action */}
          <OrbitSectionTransition sectionId="cta">
            <CtaSection />
          </OrbitSectionTransition>
        </OrbitContainer>
      </main>
      {/* 16. Footer */}
      <Footer />
    </div>
  );
}
