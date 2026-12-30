import Link from "next/link";
import { FileCheck2, Lock, Scale, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

const POLICY_SECTIONS = [
  { id: "info-collect", label: "3.1 Information We Collect" },
  { id: "info-use", label: "3.2 How Information Is Used" },
  { id: "public-vs-private", label: "3.3 Public vs Private Data" },
  { id: "uploaded-data", label: "3.4 Uploaded Data & Documents" },
  { id: "reviews-policy", label: "3.5 Reviews, Ratings & Testimonials" },
  { id: "data-sharing", label: "3.6 Data Sharing" },
  { id: "data-security", label: "3.7 Data Security" },
  { id: "retention-deletion", label: "3.8 Data Retention & Deletion" },
  { id: "cookies", label: "3.9 Cookies & Session Storage" },
  { id: "privacy-contact", label: "3.10 Privacy Contact" },
  { id: "applicable-law", label: "3.11 Applicable Law & Review Notice" },
] as const;

export default function PrivacyPolicyPage() {
  return (
    <div className="-mx-4 -my-8 bg-spatial-blue/55 text-spatial-text backdrop-blur-sm sm:-mx-6 lg:-mx-8">
      <section className="bg-spatial-navy/45 text-spatial-text backdrop-blur-[2px]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text">
              PRIVACY &amp; POLICIES
            </Badge>
            <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow font-bold uppercase text-spatial-text">
              Last Updated: December 28, 2026 · Draft Pending Legal Counsel Sign-Off
            </Badge>
          </div>

          <h1 className="mt-4 max-w-4xl font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">
            YOUR DATA. YOUR TRUST. <span className="text-vorksy-yellow">OUR RESPONSIBILITY.</span>
          </h1>

          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
            At VORKSY, we believe that trust is the foundation of every professional relationship.
            We aim to handle personal information responsibly, explain how information is used, and
            provide appropriate controls for customers, freelancers, and other platform users.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="sm">
              <Link href={APP_ROUTES.termsAndConditions}>Read Terms &amp; Conditions</Link>
            </Button>
            <Button asChild variant="yellow" size="sm">
              <Link href={APP_ROUTES.workingGuidelines}>Working Guidelines</Link>
            </Button>
          </div>
        </div>
        <TornEdgeDivider fillColor="#F7F4ED" />
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8">
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-5 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-sm font-black uppercase text-spatial-text">
              Policy Contents
            </h2>
            <nav aria-label="Privacy policy sections" className="mt-3 space-y-1.5">
              {POLICY_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block rounded-lg px-2.5 py-1.5 text-xs font-semibold text-spatial-secondary transition-colors hover:bg-vorksy-yellow"
                >
                  {sec.label}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="space-y-6 lg:col-span-8">
          <article id="info-collect" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.1 Information We Collect
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">A. Account Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li>Full name, email address, and mobile number (E.164 / +91).</li>
                  <li>Account portal role (Customer, Worker, or Administrator).</li>
                  <li>Firebase authentication UID (for Email, Google, or GitHub SSO) and verification timestamps.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">B. Customer Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li>Display/company name, optional GSTIN, and contact privacy preferences (`share_phone_on_apply`, `share_address_on_apply`).</li>
                  <li>Project briefs, site addresses/PIN codes, reference files, and milestone approvals.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">C. Freelancer Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li>Locked professional specialization (`electrical`, `media_production`, or `it_solutions`).</li>
                  <li>Skills, portfolio items, service locations, applications, and milestone submissions.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">D. Project Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li><strong>Electrical:</strong> Site scale, point counts, site address, and wiring/panel drawings.</li>
                  <li><strong>Media Production:</strong> Project format, aspect ratio, duration, shoot vs remote-editing mode, and HTTPS footage links.</li>
                  <li><strong>IT &amp; AI:</strong> Solution category, target users, delivery mode, integrations, and technical specs.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">E. Technical Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li>Request IP address, browser User-Agent, active session metadata, and security audit events (`security_events`, `audit_logs`).</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/20 bg-spatial-blue/55 p-4">
                <h3 className="font-heading text-sm font-bold uppercase">F. Payment Information</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-spatial-secondary">
                  <li>Payments are processed via authorized providers such as Razorpay.</li>
                  <li>VORKSY retains order IDs, payment IDs, payment method type, and status—never UPI PINs, banking passwords, or full card credentials.</li>
                </ul>
              </div>
            </div>
          </article>

          <article id="info-use" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.2 How Information Is Used
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              Information is processed strictly for legitimate marketplace operations: account
              registration, OTP/MFA/SSO verification, project moderation, freelancer matching and
              assignment, milestone communication, payment and commission processing, dispute
              resolution, fraud prevention, and statutory compliance. Personal data is not used for
              unrelated purposes without notice and a valid legal basis.
            </p>
          </article>

          <article id="public-vs-private" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.3 Public Data vs Private Data
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-spatial-cyan/25 bg-vorksy-lime p-4">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  <h3 className="font-heading text-sm font-black uppercase">Public Information</h3>
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs font-medium text-spatial-text">
                  <li>Approved public project scopes (zero private contact PII).</li>
                  <li>Public service listings &amp; published showcase products.</li>
                  <li>Approved freelancer portfolios and published community reviews.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-spatial-cyan/25 bg-vorksy-yellow p-4">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <h3 className="font-heading text-sm font-black uppercase">Private Information</h3>
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs font-medium text-spatial-text">
                  <li>Passwords, Argon2id hashes, TOTP secrets, and session tokens.</li>
                  <li>Customer phone numbers &amp; street addresses (revealed strictly under BR-004 application rules).</li>
                  <li>Private project attachments, payment credentials, and admin audit records.</li>
                </ul>
              </div>
            </div>
            <p className="mt-3 text-xs font-semibold text-spatial-secondary">
              Uploading a file to VORKSY does not automatically grant permission to publish it
              publicly. Public display requires explicit approval and visibility consent.
            </p>
          </article>

          <article id="uploaded-data" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.4 Uploaded Data &amp; Document Usage
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              Uploaded site drawings, reference photos, and deliverables enter private quarantine
              storage (`quarantine/`) and are scanned before clean-object access (`clean/`). Only the
              uploading owner, authorized Project Reviewers during moderation, and assigned
              freelancers (where scoped) can request short-lived authorized download URLs. Deleted
              records may remain in encrypted database/storage backups until scheduled backup expiry.
            </p>
          </article>

          <article id="reviews-policy" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.5 Reviews, Ratings &amp; Testimonials
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              Contract parties can submit 5-dimension mutual reviews under a 14-day blind-reveal
              window, and visitors/clients may post public service feedback on the landing page.
              Fake, misleading, abusive, or defamatory reviews are prohibited, and personal contact
              details must never be shared inside public reviews. Users may report or dispute
              improper reviews through platform support.
            </p>
          </article>

          <article id="data-sharing" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.6 Data Sharing
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              VORKSY shares necessary project information only with assigned freelancers/clients,
              authorized administrators, payment processors (such as Razorpay), hosting/cloud
              infrastructure providers (Vercel, Render, Neon, AWS), and legal authorities when
              required by law. <strong>VORKSY does not sell personal data to advertisers.</strong>
            </p>
          </article>

          <article id="data-security" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-vorksy-orange" aria-hidden="true" />
              <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
                3.7 Data Security
              </h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              Implemented safeguards include Argon2id password hashing, RS256 JWT access tokens with
              `HttpOnly` refresh rotation, PostgreSQL Row-Level Security (`vorksy_app_rw` with
              `NOBYPASSRLS`), append-only audit triggers, TLS encryption in transit, PyOTP Admin MFA,
              and fail-closed upload quarantine scanning. VORKSY does not claim third-party
              certifications (such as ISO 27001 or SOC 2) that have not been formally audited.
            </p>
          </article>

          <article id="retention-deletion" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.8 Data Retention &amp; Deletion
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              Account, project, payment, security log, and uploaded file records are retained while
              your account is active and as required for financial accounting, dispute resolution,
              and legal compliance. Users may request data correction, access, or account deletion
              through our support contact below; immutable audit and financial ledger records are
              retained where legally mandated.
            </p>
          </article>

          <article id="cookies" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.9 Cookies &amp; Session Technologies
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              VORKSY uses strictly necessary cookies for authentication refresh (`HttpOnly`), CSRF
              double-submit protection (`vorksy_csrf_token`), and non-secret UI role routing
              (`vorksy_session`, `vorksy_role`). VORKSY does not deploy third-party advertising
              trackers.
            </p>
          </article>

          <article id="privacy-contact" className="rounded-2xl border border-spatial-cyan/25 bg-vorksy-yellow p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              3.10 Privacy &amp; Grievance Contact
            </h2>
            <p className="mt-2 text-sm text-spatial-secondary">
              For privacy inquiries, data access/correction requests, or grievance escalation,
              contact our administrator-managed support desk:
            </p>
            <p className="mt-2 font-mono text-sm font-bold text-spatial-text">
              support@vorksy.com (Administrator-Configurable Support Contact)
            </p>
          </article>

          <article id="applicable-law" className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-vorksy-orange" aria-hidden="true" />
              <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
                3.11 Applicable Law &amp; Legal Review Notice
              </h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              VORKSY initially serves users in India and is structured with reference to the Digital
              Personal Data Protection Act, 2023 (DPDPA) and the Information Technology Act, 2000.
              Publication of this policy document does not itself constitute legal certification;
              final production legal terms remain subject to formal review by qualified legal
              counsel.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
