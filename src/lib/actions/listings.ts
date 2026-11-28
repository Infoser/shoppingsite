"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createListingSchema, firstError, updateListingSchema } from "@/lib/validations";
import { fail, ok, type ActionResult } from "@/lib/actions/types";
import { nextStatusAfterHide } from "@/lib/domain";
import type { Listing } from "@/lib/types";

export type CreateListingResult = ActionResult<{ id: string }>;

export async function createListing(input: unknown): Promise<CreateListingResult> {
  if (!isSupabaseConfigured) {
    return fail("Supabase is not configured yet. Add your project keys to .env.local.");
  }

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) {
    return fail(firstError(parsed.error), { form: firstError(parsed.error) });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in before posting an item.");

  const data = parsed.data;
  const { data: inserted, error } = await supabase
    .from("listings")
    .insert({
      seller_id: user.id,
      title: data.title,
      description: data.description,
      category: data.category,
      condition: data.condition,
      price_cents: data.priceMode === "free" ? 0 : data.priceCents,
      price_mode: data.priceMode,
      pickup_area: data.pickupArea,
      status: "active",
    })
    .select("id")
    .single();

  if (error) {
    console.error("[createListing]", error.message);
    return fail("We couldn't save your listing. Please try again.");
  }

  revalidatePath("/");
  revalidatePath("/my-items");
  return ok({ id: inserted.id });
}

export async function updateListing(
  listingId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const parsed = updateListingSchema.safeParse(input);
  if (!parsed.success) {
    return fail(firstError(parsed.error), { form: firstError(parsed.error) });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in to edit a listing.");

  const { data: existing } = await supabase
    .from("listings")
    .select("id, seller_id, status")
    .eq("id", listingId)
    .maybeSingle();

  if (!existing) return fail("That listing no longer exists.");
  if (existing.seller_id !== user.id) return fail("You can only edit your own listings.");
  if (existing.status === "sold") return fail("Sold listings can no longer be edited.");

  const data = parsed.data;
  const patch: Record<string, unknown> = {};
  if (data.title !== undefined) patch.title = data.title;
  if (data.description !== undefined) patch.description = data.description;
  if (data.category !== undefined) patch.category = data.category;
  if (data.condition !== undefined) patch.condition = data.condition;
  if (data.pickupArea !== undefined) patch.pickup_area = data.pickupArea;
  if (data.priceMode !== undefined) patch.price_mode = data.priceMode;
  if (data.priceCents !== undefined) patch.price_cents = data.priceCents;

  // "Free" always means a zero price, and changing the amount of a free
  // item implicitly makes it priced — a "free" listing cannot carry a
  // price (the database rejects it).
  const { data: current } = await supabase
    .from("listings")
    .select("price_cents, price_mode")
    .eq("id", listingId)
    .maybeSingle();

  if (!current) return fail("That listing no longer exists.");

  if (data.priceMode === "free") {
    patch.price_cents = 0;
  } else if (data.priceCents !== undefined && current.price_mode === "free") {
    patch.price_mode = "fixed";
  } else if (data.priceMode !== undefined && data.priceCents === undefined) {
    // Switching from "free" to a priced mode without an amount would leave
    // the listing at ₹0.
    if (current.price_cents === 0) {
      return fail("Enter a price when switching to a priced option.");
    }
  }

  const { error } = await supabase.from("listings").update(patch).eq("id", listingId);
  if (error) {
    console.error("[updateListing]", error.message);
    return fail("We couldn't update the listing. Please try again.");
  }

  revalidatePath(`/items/${listingId}`);
  revalidatePath("/");
  revalidatePath("/my-items");
  return ok({ id: listingId });
}

/** Soft-deletes a listing (status → hidden). Never hard-deletes. */
export async function hideListing(listingId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in.");

  const { data: existing } = await supabase
    .from("listings")
    .select("seller_id, status")
    .eq("id", listingId)
    .maybeSingle();

  if (!existing) return fail("That listing no longer exists.");
  if (existing.seller_id !== user.id) return fail("You can only remove your own listings.");

  const transition = nextStatusAfterHide(existing.status as Listing["status"]);
  if (!transition.ok) return fail(transition.error);

  const { error } = await supabase
    .from("listings")
    .update({ status: transition.next, locked_to: null })
    .eq("id", listingId);

  if (error) {
    console.error("[hideListing]", error.message);
    return fail("We couldn't remove the listing. Please try again.");
  }

  revalidatePath("/");
  revalidatePath("/my-items");
  revalidatePath(`/items/${listingId}`);
  return ok();
}

export async function redirectToListing(listingId: string): Promise<never> {
  redirect(`/items/${listingId}`);
}
