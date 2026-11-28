import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PackagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { signInWithGoogle } from "@/lib/actions/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { GoogleMark } from "@/components/google-mark";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to BitMart with your Google account to post items and talk to sellers.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next?.startsWith("/") ? params.next : "/";

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-6xl items-center justify-center px-4 py-12 sm:px-6">
      <div className="grid w-full max-w-4xl items-center gap-8 lg:grid-cols-2">
        <div className="hidden lg:block">
          <p className="inline-flex items-center gap-1.5 rounded-pill border-2 border-accent/30 bg-accent-soft px-3 py-1 text-xs font-bold text-on-accent">
            <Sparkles className="size-3.5" />
            One click, no passwords
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-ink">
            Sign in to <span className="text-primary">BitMart</span>
          </h1>
          <p className="mt-4 text-ink-soft">
            You only need an account to post items, request someone else&apos;s, and talk to
            sellers. Browsing is always open.
          </p>
          <ul className="mt-6 flex flex-col gap-3 text-sm text-ink-soft">
            <li className="flex gap-2.5">
              <ShieldCheck className="mt-0.5 size-4.5 shrink-0 text-success" />
              We never see or store your Google password.
            </li>
            <li className="flex gap-2.5">
              <PackagePlus className="mt-0.5 size-4.5 shrink-0 text-primary" />
              Your listings and conversations stay yours.
            </li>
          </ul>
        </div>

        <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-6 shadow-pop-lg sm:p-8">
          <h2 className="font-display text-2xl font-extrabold text-ink">Welcome to BitMart</h2>
          <p className="mt-1.5 text-sm text-ink-soft">
            Use your Google account to continue. Any email address works.
          </p>

          {params.error === "not-configured" ? (
            <Alert tone="warning" title="Backend not connected yet" className="mt-5">
              Supabase isn&apos;t configured. Add your project keys to{" "}
              <code className="font-semibold">.env.local</code> and restart the dev server.
            </Alert>
          ) : null}
          {params.error === "oauth-failed" ? (
            <Alert tone="danger" title="Sign-in failed" className="mt-5">
              We couldn&apos;t start Google sign-in. Please try again.
            </Alert>
          ) : null}

          <Suspense fallback={null}>
            <form
              action={async () => {
                "use server";
                await signInWithGoogle(nextPath);
              }}
              className="mt-6"
            >
              <Button
                type="submit"
                size="lg"
                variant="outline"
                className="w-full justify-center bg-paper-raised"
                disabled={!isSupabaseConfigured}
              >
                <GoogleMark />
                Continue with Google
              </Button>
            </form>
          </Suspense>

          <p className="mt-4 text-center text-xs text-ink-faint">
            By continuing you agree to keep exchanges respectful and to meet on campus.
          </p>

          <div className="mt-6 border-t border-ink/8 pt-5 text-center">
            <Link href="/" className="text-sm font-semibold text-primary hover:underline">
              ← Back to browsing
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
