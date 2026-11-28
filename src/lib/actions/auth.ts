"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getViewer } from "@/lib/actions/viewer";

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
 * Syncs the signed-in user's role with the server-owned admin allowlist.
 *
 * The user id comes from the session, never from the caller, so this cannot
 * be used to probe or promote another account. The role itself is decided by
 * the `set_admin_role` SECURITY DEFINER function, which reads an allowlist
 * table that clients cannot read.
 */
export async function syncAdminRole() {
  if (!isSupabaseConfigured) return;

  const { supabase, user } = await getViewer();
  if (!user) return;

  const { error } = await supabase.rpc("set_admin_role", {
    target_user_id: user.id,
  });

  if (error) {
    // A user whose email is not on the allowlist is not an admin, and the
    // function declines to change anything. That is the expected path.
    console.warn("[syncAdminRole]", error.message);
  }
}
