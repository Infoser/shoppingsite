import { getProfile, getUser } from "@/lib/supabase/auth";
import { SiteHeaderNav, type HeaderUser } from "@/components/site-header";

/**
 * Server wrapper around the header: reads the session and hands the signed-in
 * state to the client nav. Keeps `server-only` auth code out of the client
 * bundle.
 */
export async function SiteHeader() {
  const [user, profile] = await Promise.all([getUser(), getProfile()]);

  const headerUser: HeaderUser = user
    ? {
        id: user.id,
        name: profile?.full_name ?? (user.user_metadata?.full_name as string) ?? null,
        email: user.email ?? "",
        avatarUrl: profile?.avatar_url ?? (user.user_metadata?.avatar_url as string) ?? null,
        role: profile?.role ?? "student",
      }
    : null;

  return <SiteHeaderNav user={headerUser} />;
}
