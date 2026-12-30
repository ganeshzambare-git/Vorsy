import Link from "next/link";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

export function Footer() {
  return (
    <footer className="border-t-4 border-vorksy-orange bg-black text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8">
        <div className="space-y-3 sm:col-span-2 lg:col-span-1">
          <Link href={APP_ROUTES.home} className="inline-block">
            <VorksyLogo variant="light" />
          </Link>
          <p className="text-xs leading-relaxed text-white/75">
            Where Ideas Meet Talent. India-first marketplace for Electrical Services, Media
            Production, and IT &amp; AI Solutions with a 10% platform commission and upcoming
            referral rewards.
          </p>
          <p className="font-mono text-[11px] text-vorksy-yellow">support@vorksy.com</p>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-vorksy-yellow">
            Company
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li>
              <Link href={APP_ROUTES.about} className="hover:text-vorksy-lime">
                About VORKSY
              </Link>
            </li>
            <li>
              <Link href={`${APP_ROUTES.about}#our-team`} className="hover:text-vorksy-lime">
                Our Team
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.contact} className="hover:text-vorksy-lime">
                Contact &amp; FAQ
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-vorksy-yellow">
            Services
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            {THREE_SERVICE_VERTICALS.map((service) => (
              <li key={service.key}>
                <Link href={service.href} className="hover:text-vorksy-lime">
                  {service.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-vorksy-yellow">
            Opportunities
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li>
              <Link href={APP_ROUTES.becomeFreelancer} className="hover:text-vorksy-lime">
                Become a Freelancer
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.referralProgram} className="hover:text-vorksy-lime">
                Referral Program
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.commissionStructure} className="hover:text-vorksy-lime">
                Commission Structure
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.projects} className="hover:text-vorksy-lime">
                Browse Open Projects
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-vorksy-yellow">
            Policies
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li>
              <Link href={APP_ROUTES.privacyPolicy} className="hover:text-vorksy-lime">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.termsAndConditions} className="hover:text-vorksy-lime">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.workingGuidelines} className="hover:text-vorksy-lime">
                Working Guidelines
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/15 bg-neutral-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-white/70 sm:flex-row sm:px-6 lg:px-8">
          <span>© 2026 VORKSY · Where Ideas Meet Talent</span>
          <span className="font-mono text-vorksy-lime">
            10% Site or Project Referral Commission · India-First · Enterprise Ready
          </span>
        </div>
      </div>
    </footer>
  );
}

export { Footer as SiteFooter };
