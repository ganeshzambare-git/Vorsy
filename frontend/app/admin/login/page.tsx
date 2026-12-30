"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { LoginForm, type LoginSubmitPayload } from "@/components/auth/login-form";
import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiRequest, getSafePostAuthRedirect } from "@/lib/apiclient";
import { useAuthStore, type TokenResponsePayload } from "@/stores/use-auth-store";

export default function AdminLoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const handleAdminLogin = async (values: LoginSubmitPayload) => {
    setServerError(null);
    try {
      const result = await apiRequest<TokenResponsePayload>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: values.identifier,
          password: values.password,
          expected_account_type: "admin",
        },
      });
      useAuthStore.getState().setSession(result);

      const nextPath = getSafePostAuthRedirect(null, "admin");
      if (result.mfa_required) {
        router.push(`/admin/mfa-verify?next=${encodeURIComponent(nextPath)}`);
        return;
      }

      toast({
        title: "Administrator Signed In",
        description: `Signed in as ${result.user.full_name}.`,
        variant: "success",
      });
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to complete administrator sign in.");
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-spatial-navy/45">
      <header className="border-b border-spatial-cyan/25 glass-panel-3d">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center py-1">
            <VorksyLogo variant="light" />
          </Link>
          <Link
            href="/login"
            className="text-sm font-semibold text-brand-teal hover:text-brand-primary"
          >
            Standard Sign In
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-12">
        <div className="w-full max-w-md rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-sm sm:p-8">
          <LoginForm
            adminOnlyMode
            onSubmitValues={handleAdminLogin}
            serverError={serverError}
          />
          <div className="mt-6 flex items-center justify-center gap-2 border-t border-spatial-cyan/25 pt-4 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
            <span>Protected by Admin RBAC &amp; Hardware/TOTP MFA</span>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-muted-foreground">
        © 2026 VORKSY · Administrative Governance Portal
      </footer>
    </div>
  );
}
