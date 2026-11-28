import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { syncAdminRole } from "@/lib/actions/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Handles the Google OAuth redirect. Exchanges the `code` for a session and
 * seeds the admin role server-side (the client can never set it).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const safeNext = next && next.startsWith("/") ? next : "/";

  if (!isSupabaseConfigured) {
    return NextResponse.redirect(`${origin}/login?error=not-configured`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("[auth/callback]", error.message);
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await syncAdminRole(user.id, user.email);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
