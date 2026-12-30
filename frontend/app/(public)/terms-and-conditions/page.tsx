import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

const TERMS_CLAUSES = [
  {
    n: "1",
    title: "Acceptance of Terms",
    body: "By registering an account or submitting a project on VORKSY, you explicitly agree to these Terms & Conditions. Merely browsing public pages does not create a service contract.",
  },
  {
    n: "2",
    title: "Platform Eligibility",
    body: "Users must be legally capable of entering binding agreements under Indian law and select an accurate portal role (Customer, Worker with valid specialization, or authorized Administrator).",
  },
  {
    n: "3",
    title: "Customer Responsibilities",
    body: "Customers must provide accurate project scopes, honest site/delivery details, lawful reference files, and timely milestone reviews.",
  },
  {
    n: "4",
    title: "Freelancer Responsibilities",
    body: "Freelancers must register under their true specialization, submit authentic skills/portfolios, hold required licenses for regulated work, and deliver original work.",
  },
  {
    n: "5",
    title: "Project Submission Rules",
    body: "All project submissions must satisfy VORKSY's validation rules and belong to Electrical Services, Media Production, or IT & AI Solutions.",
  },
  {
    n: "6",
    title: "Project Approval",
    body: "Submitted projects enter administrative moderation (`UNDER_REVIEW`) before publication. VORKSY may request changes or reject incomplete or unsafe briefs.",
  },
  {
    n: "7",
    title: "Project Assignment",
    body: "Customers select and assign freelancers from submitted applications. VORKSY is a marketplace intermediary and does not guarantee project awards or freelancer earnings.",
  },
  {
    n: "8",
    title: "Communication Requirements",
    body: "Contact details are governed by VORKSY's controlled reveal rules (BR-004) and must be used strictly for legitimate project evaluation and delivery.",
  },
  {
    n: "9",
    title: "Work Quality and Delivery",
    body: "Freelancers are responsible for the technical quality, safety compliance, and timely delivery of agreed deliverables; VORKSY does not guarantee project completion.",
  },
  {
    n: "10",
    title: "Milestone and Completion Rules",
    body: "Projects proceed through defined milestones. Deliverables undergo customer approval or rework requests before final milestone completion.",
  },
  {
    n: "11",
    title: "Payment Obligations",
    body: "Eligible milestone payments are processed through authorized payment gateways (such as Razorpay) and reconciled against backend payment records.",
  },
  {
    n: "12",
    title: "Platform Commission",
    body: "VORKSY applies a 5% platform commission to eligible projects across all three service categories according to the approved fee policy.",
  },
  {
    n: "13",
    title: "Refund and Cancellation Policy",
    body: "Cancellations and eligible refunds are handled through the platform's workflow and payment-provider reconciliation rules; no automatic or unconditional refunds are promised.",
  },
  {
    n: "14",
    title: "Dispute Resolution",
    body: "Parties may raise disputes with supporting evidence for administrative review. Active disputes restrict milestone payout release until resolved.",
  },
  {
    n: "15",
    title: "Reviews and Ratings",
    body: "Users must submit honest, non-abusive reviews without exposing private contact details.",
  },
  {
    n: "16",
    title: "Intellectual Property",
    body: "Customers retain rights to their pre-existing materials; deliverable IP ownership transfers according to the agreed project terms upon completion.",
  },
  {
    n: "17",
    title: "Prohibited Activities",
    body: "Scraping contact data, bypassing platform workflows, uploading malware, impersonation, or unauthorized system access are strictly prohibited.",
  },
  {
    n: "18",
    title: "Account Suspension",
    body: "VORKSY may suspend accounts for policy violations, security risks, or unresolved compliance concerns.",
  },
  {
    n: "19",
    title: "Account Termination",
    body: "Repeated or severe breaches may result in permanent termination, subject to preservation of required audit and financial records.",
  },
  {
    n: "20",
    title: "Limitation of Liability",
    body: "To the fullest extent permitted by law, VORKSY's liability as a marketplace platform is limited to fees collected for the specific disputed transaction.",
  },
  {
    n: "21",
    title: "Third-Party Service Providers",
    body: "Payment gateways, cloud infrastructure, and authentication providers operate under their respective terms and availability.",
  },
  {
    n: "22",
    title: "Changes to Terms",
    body: "Material updates to these Terms will be versioned with a clear effective date and communicated to users where required.",
  },
  {
    n: "23",
    title: "Contact & Grievance Process",
    body: "Questions or grievances may be directed to support@vorksy.com (administrator-configurable support contact). Final legal text remains subject to legal counsel review.",
  },
] as const;

export default function TermsAndConditionsPage() {
  return (
    <div className="-mx-4 -my-8 bg-spatial-blue/55 text-spatial-text backdrop-blur-sm sm:-mx-6 lg:-mx-8">
      <section className="bg-spatial-navy/45 text-spatial-text backdrop-blur-[2px]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow font-extrabold uppercase text-spatial-text">
              TERMS &amp; CONDITIONS
            </Badge>
            <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-bold uppercase text-spatial-text">
              Last Updated: December 28, 2026 · Subject to Legal Counsel Review
            </Badge>
          </div>
          <h1 className="mt-4 font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">
            MARKETPLACE TERMS &amp; <span className="text-vorksy-orange">PLATFORM RULES.</span>
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
            These Terms govern your access to VORKSY as a Customer, Freelancer, or Administrator
            and distinguish VORKSY&apos;s marketplace role from the direct project obligations between
            customers and freelancers.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="sm">
              <Link href={APP_ROUTES.privacyPolicy}>Privacy &amp; Policies</Link>
            </Button>
            <Button asChild variant="yellow" size="sm">
              <Link href={APP_ROUTES.commissionStructure}>5% Commission Structure</Link>
            </Button>
          </div>
        </div>
        <TornEdgeDivider fillColor="#F7F4ED" />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-2">
          {TERMS_CLAUSES.map((clause) => (
            <article
              key={clause.n}
              className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-5 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-spatial-cyan/25 bg-vorksy-yellow font-mono text-xs font-black text-spatial-text">
                  {clause.n}
                </span>
                <h2 className="font-heading text-base font-black uppercase text-spatial-text">
                  {clause.title}
                </h2>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-spatial-secondary sm:text-sm">
                {clause.body}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
