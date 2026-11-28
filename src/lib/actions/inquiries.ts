"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { fail, ok, type ActionResult } from "@/lib/actions/types";
import { firstError, sendMessageSchema } from "@/lib/validations";
import {
  canPostMessage,
  closeReasonFor,
  nextInquiryStatusAfterClose,
  nextInquiryStatusAfterLock,
  nextInquiryStatusAfterUnlock,
  nextStatusAfterLock,
  nextStatusAfterSold,
  nextStatusAfterUnlock,
  systemMessageForListingUpdate,
} from "@/lib/domain";
import type { Inquiry, Listing, Message } from "@/lib/types";

async function getViewer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

async function loadInquiry(
  supabase: Awaited<ReturnType<typeof createClient>>,
  inquiryId: string,
) {
  const { data } = await supabase.from("inquiries").select("*").eq("id", inquiryId).maybeSingle();
  return (data as Inquiry | null) ?? null;
}

async function loadListing(
  supabase: Awaited<ReturnType<typeof createClient>>,
  listingId: string,
) {
  const { data } = await supabase.from("listings").select("*").eq("id", listingId).maybeSingle();
  return (data as Listing | null) ?? null;
}

/**
 * Buyer requests an item. One inquiry per (listing, buyer) — repeat clicks
 * reuse the existing thread instead of creating a duplicate.
 */
export async function requestItem(listingId: string): Promise<ActionResult<{ inquiryId: string }>> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in before requesting an item.");

  const listing = await loadListing(supabase, listingId);
  if (!listing) return fail("That item no longer exists.");
  if (listing.seller_id === user.id) return fail("This is your own listing.");
  if (listing.status !== "active") {
    return fail(
      listing.status === "locked"
        ? "This item is already reserved for someone else."
        : "This item is no longer available.",
    );
  }

  const { data: existing } = await supabase
    .from("inquiries")
    .select("id")
    .eq("listing_id", listingId)
    .eq("buyer_id", user.id)
    .maybeSingle();

  if (existing) {
    return ok({ inquiryId: existing.id });
  }

  const { data: inserted, error } = await supabase
    .from("inquiries")
    .insert({
      listing_id: listingId,
      buyer_id: user.id,
      seller_id: listing.seller_id,
      status: "open",
    })
    .select("id")
    .single();

  if (error) {
    console.error("[requestItem]", error.message);
    return fail("We couldn't send your request. Please try again.");
  }

  revalidatePath(`/items/${listingId}`);
  revalidatePath("/inbox");
  revalidatePath("/my-items");
  return ok({ inquiryId: inserted.id });
}

/** Posts a categorized message in a thread. */
export async function sendMessage(input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) {
    return fail(firstError(parsed.error), { body: firstError(parsed.error) });
  }

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in to send a message.");

  const { inquiryId, category, body } = parsed.data;
  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That conversation no longer exists.");

  const allowed = canPostMessage({
    inquiryStatus: inquiry.status,
    viewerId: user.id,
    buyerId: inquiry.buyer_id,
    sellerId: inquiry.seller_id,
  });

  if (!allowed) {
    if (inquiry.status === "closed") {
      return fail("This conversation is closed. Start a new request if the item is still available.");
    }
    if (user.id === inquiry.seller_id) {
      return fail("You can reply once you've locked this item to a buyer.");
    }
    return fail("You can't post in this conversation.");
  }

  const { data: inserted, error } = await supabase
    .from("messages")
    .insert({ inquiry_id: inquiryId, author_id: user.id, category, body })
    .select("id")
    .single();

  if (error) {
    console.error("[sendMessage]", error.message);
    return fail("We couldn't send your message. Please try again.");
  }

  revalidatePath(`/threads/${inquiryId}`);
  revalidatePath("/inbox");
  return ok({ id: inserted.id });
}

/** Owner locks the listing to one buyer. */
export async function lockInquiry(inquiryId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in.");

  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That request no longer exists.");
  if (inquiry.seller_id !== user.id) return fail("Only the owner can lock this item.");

  const listing = await loadListing(supabase, inquiry.listing_id);
  if (!listing) return fail("That item no longer exists.");

  const inquiryTransition = nextInquiryStatusAfterLock(inquiry.status);
  if (!inquiryTransition.ok) return fail(inquiryTransition.error);

  const listingTransition = nextStatusAfterLock(listing.status);
  if (!listingTransition.ok) return fail(listingTransition.error);

  // Any other locked inquiry on this listing must be reopened first.
  const { data: otherLocked } = await supabase
    .from("inquiries")
    .select("id")
    .eq("listing_id", listing.id)
    .eq("status", "locked")
    .neq("id", inquiry.id);

  if (otherLocked && otherLocked.length > 0) {
    return fail("Another buyer is already locked to this item. Unlock them first.");
  }

  const { error: inquiryError } = await supabase
    .from("inquiries")
    .update({ status: inquiryTransition.next, locked_at: new Date().toISOString(), closed_reason: null })
    .eq("id", inquiry.id);

  if (inquiryError) {
    console.error("[lockInquiry] inquiry update", inquiryError.message);
    return fail("We couldn't lock this request. Please try again.");
  }

  const { error: listingError } = await supabase
    .from("listings")
    .update({ status: listingTransition.next, locked_to: inquiry.buyer_id })
    .eq("id", listing.id);

  if (listingError) {
    console.error("[lockInquiry] listing update", listingError.message);
    // Roll the inquiry back so the two stay consistent.
    await supabase.from("inquiries").update({ status: "open", locked_at: null }).eq("id", inquiry.id);
    return fail("We couldn't reserve this item. Please try again.");
  }

  revalidatePath(`/items/${listing.id}`);
  revalidatePath(`/threads/${inquiry.id}`);
  revalidatePath("/inbox");
  revalidatePath("/my-items");
  return ok();
}

/** Owner releases a lock, reopening the listing for other buyers. */
export async function unlockInquiry(inquiryId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in.");

  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That request no longer exists.");
  if (inquiry.seller_id !== user.id) return fail("Only the owner can unlock this item.");

  const inquiryTransition = nextInquiryStatusAfterUnlock(inquiry.status);
  if (!inquiryTransition.ok) return fail(inquiryTransition.error);

  const listing = await loadListing(supabase, inquiry.listing_id);
  if (!listing) return fail("That item no longer exists.");

  const listingTransition = nextStatusAfterUnlock(listing.status);
  if (!listingTransition.ok) return fail(listingTransition.error);

  const { error: inquiryError } = await supabase
    .from("inquiries")
    .update({ status: inquiryTransition.next, locked_at: null })
    .eq("id", inquiry.id);

  if (inquiryError) {
    console.error("[unlockInquiry] inquiry update", inquiryError.message);
    return fail("We couldn't unlock this request. Please try again.");
  }

  const { error: listingError } = await supabase
    .from("listings")
    .update({ status: listingTransition.next, locked_to: null })
    .eq("id", listing.id);

  if (listingError) {
    console.error("[unlockInquiry] listing update", listingError.message);
    await supabase.from("inquiries").update({ status: "locked" }).eq("id", inquiry.id);
    return fail("We couldn't unlock this item. Please try again.");
  }

  revalidatePath(`/items/${listing.id}`);
  revalidatePath(`/threads/${inquiry.id}`);
  revalidatePath("/inbox");
  revalidatePath("/my-items");
  return ok();
}

/**
 * Owner closes a thread. `action` is one of:
 *  - sold         → the listing is marked sold
 *  - deal_failed  → the deal fell through; the item stays listed
 *  - declined     → the request is declined; the item stays listed
 */
export async function closeInquiry(
  inquiryId: string,
  action: "sold" | "deal_failed" | "declined",
): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in.");

  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That request no longer exists.");
  if (inquiry.seller_id !== user.id) return fail("Only the owner can close this request.");

  const inquiryTransition = nextInquiryStatusAfterClose(inquiry.status);
  if (!inquiryTransition.ok) return fail(inquiryTransition.error);

  const listing = await loadListing(supabase, inquiry.listing_id);
  if (!listing) return fail("That item no longer exists.");

  if (action === "sold") {
    const listingTransition = nextStatusAfterSold(listing.status);
    if (!listingTransition.ok) return fail(listingTransition.error);

    const { error: inquiryError } = await supabase
      .from("inquiries")
      .update({ status: inquiryTransition.next, closed_reason: closeReasonFor(action) })
      .eq("id", inquiry.id);

    if (inquiryError) {
      console.error("[closeInquiry:sold] inquiry update", inquiryError.message);
      return fail("We couldn't close the conversation. Please try again.");
    }

    const { error: listingError } = await supabase
      .from("listings")
      .update({ status: listingTransition.next })
      .eq("id", listing.id);

    if (listingError) {
      console.error("[closeInquiry:sold] listing update", listingError.message);
      await supabase
        .from("inquiries")
        .update({ status: "locked", closed_reason: null })
        .eq("id", inquiry.id);
      return fail("We couldn't mark the item as sold. Please try again.");
    }
  } else {
    const { error } = await supabase
      .from("inquiries")
      .update({ status: inquiryTransition.next, closed_reason: closeReasonFor(action) })
      .eq("id", inquiry.id);

    if (error) {
      console.error("[closeInquiry]", error.message);
      return fail("We couldn't close the conversation. Please try again.");
    }

    // Releasing the lock keeps the item available for other buyers.
    if (listing.status === "locked" && listing.locked_to === inquiry.buyer_id) {
      await supabase.from("listings").update({ status: "active", locked_to: null }).eq("id", listing.id);
    }
  }

  revalidatePath(`/items/${inquiry.listing_id}`);
  revalidatePath(`/threads/${inquiry.id}`);
  revalidatePath("/inbox");
  revalidatePath("/my-items");
  return ok();
}

/**
 * Owner updates the price or pickup area from inside a thread. The change is
 * written to the listing and also posted as a categorized system message so
 * the thread stays self-contained.
 */
export async function updateListingFromThread(
  inquiryId: string,
  change: { priceCents?: number; priceMode?: string; pickupArea?: string },
): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in.");

  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That conversation no longer exists.");
  if (inquiry.seller_id !== user.id) return fail("Only the owner can change the item details.");

  const patch: Record<string, unknown> = {};
  if (change.priceCents !== undefined) patch.price_cents = change.priceCents;
  if (change.priceMode !== undefined) patch.price_mode = change.priceMode;
  if (change.pickupArea !== undefined) patch.pickup_area = change.pickupArea;
  if (change.priceMode === "free") patch.price_cents = 0;

  if (Object.keys(patch).length === 0) return fail("Nothing to update.");

  const { error } = await supabase.from("listings").update(patch).eq("id", inquiry.listing_id);
  if (error) {
    console.error("[updateListingFromThread]", error.message);
    return fail("We couldn't update the item. Please try again.");
  }

  const systemMessage = systemMessageForListingUpdate(change);
  if (systemMessage) {
    await supabase.from("messages").insert({
      inquiry_id: inquiry.id,
      author_id: user.id,
      category: systemMessage.category,
      body: systemMessage.body,
    });
  }

  revalidatePath(`/threads/${inquiry.id}`);
  revalidatePath(`/items/${inquiry.listing_id}`);
  return ok();
}

export type { Message };
