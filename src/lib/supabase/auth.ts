import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

/**
 * Returns the signed-in user, verified via `getClaims()` (signature-checked),
 * or null when signed out. Never trusts the raw cookie contents.
 */
export const getUser = cache(async (): Promise<User | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub } as User;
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
