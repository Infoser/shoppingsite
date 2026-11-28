"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/supabase/config";

/** Starts the Google OAuth flow. */
export async function signInWithGoogle(nextPath = "/") {
  if (!isSupabaseConfigured) {
    redirect("/login?error=not-configured");
  }

  const supabase = await createClient();
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  });

  if (error || !data.url) redirect("/login?error=oauth-failed");
  redirect(data.url);
}

/** Signs the current user out. */
export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}

/**
 * Promotes a profile to `admin` when its email is on the server-side
 * allowlist. Runs after the OAuth callback so the role is seeded server-side
 * and can never be set by the client.
 */
export async function syncAdminRole(userId: string, email: string | undefined) {
  if (!isSupabaseConfigured) return;
  const supabase = await createClient();
  const target = email ?? "";

  await supabase
    .from("profiles")
    .update({ role: isAdminEmail(target) ? "admin" : "student" })
    .eq("id", userId)
    .eq("email", target);
}
