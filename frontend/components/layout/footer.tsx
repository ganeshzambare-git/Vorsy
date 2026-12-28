import Link from "next/link";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

export function Footer() {
  return (
    <footer className="border-t-4 border-vorksy-orange bg-black text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div className="space-y-3">
          <Link href={APP_ROUTES.home} className="inline-block">
            <VorksyLogo variant="light" />
          </Link>
          <p className="text-xs leading-relaxed text-white/75">
            Where Ideas Meet Talent. India-first marketplace for Electrical Services, Media
            Production, and AI &amp; IT Solutions with a 5% site referral commission.
          </p>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-vorksy-yellow">
            Quick Links
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li>
              <Link href={APP_ROUTES.home} className="hover:text-vorksy-lime">
                Home
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.howItWorks} className="hover:text-vorksy-lime">
                How It Works
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.referralProgram} className="hover:text-vorksy-lime">
                Referral Program
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.contact} className="hover:text-vorksy-lime">
                Contact &amp; FAQ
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
            Our Services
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
            Workspaces &amp; Trust
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li>
              <Link href={APP_ROUTES.login} className="hover:text-vorksy-lime">
                Sign In
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.register} className="hover:text-vorksy-lime">
                Create Free Account
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.clientDashboard} className="hover:text-vorksy-lime">
                Client Workspace
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.freelancerDashboard} className="hover:text-vorksy-lime">
                Freelancer Workspace
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.trustSafety} className="hover:text-vorksy-lime">
                Trust &amp; Privacy Architecture
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/15 bg-neutral-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-white/70 sm:flex-row sm:px-6 lg:px-8">
          <span>© 2026 VORKSY · Where Ideas Meet Talent</span>
          <span className="font-mono text-vorksy-lime">
            5% Site Referral Commission · India-First · Enterprise Ready
          </span>
        </div>
      </div>
    </footer>
  );
}

export { Footer as SiteFooter };
