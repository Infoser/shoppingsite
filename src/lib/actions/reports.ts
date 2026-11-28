"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { fail, ok, type ActionResult } from "@/lib/actions/types";
import { firstError, reportThreadSchema } from "@/lib/validations";
import type { Report } from "@/lib/types";

/** Reports a thread. The reporter must be a participant in it. */
export async function reportThread(input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const parsed = reportThreadSchema.safeParse(input);
  if (!parsed.success) {
    return fail(firstError(parsed.error), { reason: firstError(parsed.error) });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in to report a conversation.");

  const { inquiryId, reason } = parsed.data;

  const { data: inquiry } = await supabase
    .from("inquiries")
    .select("id, buyer_id, seller_id, listing_id")
    .eq("id", inquiryId)
    .maybeSingle();

  if (!inquiry) return fail("That conversation no longer exists.");
  if (inquiry.buyer_id !== user.id && inquiry.seller_id !== user.id) {
    return fail("You can only report a conversation you are part of.");
  }

  const { data: inserted, error } = await supabase
    .from("reports")
    .insert({ inquiry_id: inquiryId, reporter_id: user.id, reason })
    .select("id")
    .single();

  if (error) {
    // A duplicate report by the same user is not an error worth surfacing.
    if (error.code === "23505") return ok({ id: inquiryId });
    console.error("[reportThread]", error.message);
    return fail("We couldn't send your report. Please try again.");
  }

  revalidatePath("/admin/reports");
  return ok({ id: inserted.id });
}

/** Admin dismisses a report. */
export async function dismissReport(reportId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") return fail("Only admins can dismiss reports.");

  const { error } = await supabase.from("reports").delete().eq("id", reportId);
  if (error) {
    console.error("[dismissReport]", error.message);
    return fail("We couldn't dismiss that report. Please try again.");
  }

  revalidatePath("/admin/reports");
  return ok();
}

export type { Report };
