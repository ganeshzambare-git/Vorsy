import Link from "next/link";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

export function Footer() {
  return (
    <footer className="border-t border-outline-variant bg-white text-brand-primary">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div className="space-y-3">
          <Link href={APP_ROUTES.home} className="inline-block">
            <VorksyLogo variant="dark" />
          </Link>
          <p className="text-xs leading-relaxed text-muted-foreground">
            India-first freelancing and skilled-services marketplace. Where ideas meet verified
            talent across Electrical Services, Media Production, and IT Solutions.
          </p>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-brand-primary">
            Quick Links
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
            <li>
              <Link href={APP_ROUTES.home} className="hover:text-brand-teal">
                Home
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.about} className="hover:text-brand-teal">
                About
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.contact} className="hover:text-brand-teal">
                Contact &amp; FAQ
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.projects} className="hover:text-brand-teal">
                Browse Open Projects
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-brand-primary">
            Our Services
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
            {THREE_SERVICE_VERTICALS.map((service) => (
              <li key={service.key}>
                <Link href={service.href} className="hover:text-brand-teal">
                  {service.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-brand-primary">
            Workspaces &amp; Trust
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
            <li>
              <Link href={APP_ROUTES.login} className="hover:text-brand-teal">
                Sign In
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.register} className="hover:text-brand-teal">
                Create Free Account
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.clientDashboard} className="hover:text-brand-teal">
                Client Workspace
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.freelancerDashboard} className="hover:text-brand-teal">
                Freelancer Workspace
              </Link>
            </li>
            <li>
              <Link href={APP_ROUTES.trustSafety} className="hover:text-brand-teal">
                Trust &amp; Privacy Architecture
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-outline-variant bg-brand-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <span>© 2026 VORKSY · Where Ideas Meet Talent</span>
          <span className="font-mono">INR · India-First · Enterprise Ready</span>
        </div>
      </div>
    </footer>
  );
}

export { Footer as SiteFooter };
