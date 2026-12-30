import Link from "next/link";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

export function Footer() {
  return (
    <footer className="relative z-10 border-t border-spatial-teal-light/20 bg-spatial-navy/95 text-spatial-text backdrop-blur-xl">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8">
        <div className="space-y-3 sm:col-span-2 lg:col-span-1">
          <Link href={APP_ROUTES.home} className="inline-block">
            <VorksyLogo variant="light" />
          </Link>
          <p className="text-xs leading-relaxed text-spatial-secondary">
            Connecting Skills. Creating Opportunities. India-first marketplace for Electrical
            Services, Media Production, and IT &amp; AI Solutions with a 5% platform commission and
            upcoming referral rewards.
          </p>
          <p className="font-mono text-[11px] text-spatial-cyan">support@vorksy.com</p>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-spatial-cyan">
            Company
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-spatial-secondary">
            <li>
              <Link href={APP_ROUTES.about} className="hover:text-spatial-teal-light">
                About VORKSY
              </Link>
            </li>
            <li>
              <Link href={`${APP_ROUTES.about}#our-team`} className="hover:text-spatial-teal-light">
                Our Team
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.contact} className="hover:text-spatial-teal-light">
                Contact &amp; FAQ
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-spatial-cyan">
            Services
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-spatial-secondary">
            {THREE_SERVICE_VERTICALS.map((service) => (
              <li key={service.key}>
                <Link href={service.href} className="hover:text-spatial-teal-light">
                  {service.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-spatial-cyan">
            Opportunities
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-spatial-secondary">
            <li>
              <Link href={APP_ROUTES.becomeFreelancer} className="hover:text-spatial-teal-light">
                Become a Freelancer
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.referralProgram} className="hover:text-spatial-teal-light">
                Referral Program
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.commissionStructure} className="hover:text-spatial-teal-light">
                Commission Structure
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.projects} className="hover:text-spatial-teal-light">
                Browse Open Projects
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-spatial-cyan">
            Policies
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-spatial-secondary">
            <li>
              <Link href={APP_ROUTES.privacyPolicy} className="hover:text-spatial-teal-light">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.termsAndConditions} className="hover:text-spatial-teal-light">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.workingGuidelines} className="hover:text-spatial-teal-light">
                Working Guidelines
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-spatial-teal-light/15 bg-spatial-blue/90">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-spatial-muted sm:flex-row sm:px-6 lg:px-8">
          <span>© 2026 VORKSY · Connecting Skills. Creating Opportunities.</span>
          <span className="font-mono text-spatial-teal-light">
            5% Platform Commission · India-First · Enterprise Ready
          </span>
        </div>
      </div>
    </footer>
  );
}

export { Footer as SiteFooter };
