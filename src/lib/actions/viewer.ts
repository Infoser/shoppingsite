import { createClient } from "@/lib/supabase/server";

/**
 * Returns a Supabase client bound to the caller's session, plus the
 * authenticated user.
 *
 * Every server action starts with this so that authentication is checked
 * once, at the top, before any data is read or written.
 *
 * The user is resolved with `auth.getUser()`, which re-validates the JWT
 * against the Supabase Auth server — it never trusts the cookie contents.
 *
 * NOTE: this module deliberately has no `"use server"` directive. In a file
 * marked `"use server"`, every export becomes a remotely callable endpoint.
 * `getViewer` returns a live Supabase client, which cannot be serialised
 * and has no business being callable from the browser.
 */
export async function getViewer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}
