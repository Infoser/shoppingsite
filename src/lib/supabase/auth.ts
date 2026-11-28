import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

/**
 * The subset of the Supabase user record this app actually uses.
 *
 * Deliberately narrow: callers get exactly the fields they need instead of a
 * partial `User` cast, so a missing field is a type error rather than an
 * `undefined` at runtime.
 */
export type Viewer = {
  id: string;
  email: string | null;
  fullName: string | null;
  avatarUrl: string | null;
};

/**
 * Returns the signed-in user, verified via `getClaims()` (signature-checked),
 * or null when signed out. Never trusts the raw cookie contents.
 */
export const getUser = cache(async (): Promise<Viewer | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;

  const claims = data.claims as {
    sub: string;
    email?: string;
    // Supabase copies the provider's user metadata into the JWT under
    // `user_metadata`; Google puts the display name in `full_name` and the
    // picture in `avatar_url`.
    user_metadata?: {
      full_name?: string;
      name?: string;
      avatar_url?: string;
      picture?: string;
    };
  };

  const metadata = claims.user_metadata ?? {};

  return {
    id: claims.sub,
    email: claims.email ?? null,
    fullName: metadata.full_name ?? metadata.name ?? null,
    avatarUrl: metadata.avatar_url ?? metadata.picture ?? null,
  };
});
/** Returns the signed-in user's profile row, or null. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (data as Profile | null) ?? null;
});

export const isAdmin = cache(async (): Promise<boolean> => {
  const profile = await getProfile();
  return profile?.role === "admin";
});

/** Redirects to /login when signed out. Returns the user id. */
export async function requireUser(returnTo?: string): Promise<string> {
  const user = await getUser();
  if (!user) {
    const target = returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login";
    redirect(target);
  }
  return user.id;
}

/** Redirects non-admins away from /admin. */
export async function requireAdmin(): Promise<string> {
  const userId = await requireUser("/admin/reports");
  const admin = await isAdmin();
  if (!admin) redirect("/");
  return userId;
}
