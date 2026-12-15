import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function RegisterPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-xl font-bold text-brand-primary">Join VORKSY</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose your primary marketplace role. Registration workflows will activate in Block 1.2.
        </p>
      </div>
      <div className="grid gap-3">
        <Button asChild variant="default">
          <Link href="/login">Continue as Client</Link>
        </Button>
        <Button asChild variant="teal">
          <Link href="/login">Continue as Freelancer</Link>
        </Button>
      </div>
    </div>
  );
}
