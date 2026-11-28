"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { fail, ok, type ActionResult } from "@/lib/actions/types";
import { getViewer } from "@/lib/actions/viewer";
import { firstError, closeInquiryActionSchema, listingUpdateSchema, sendMessageSchema } from "@/lib/validations";
import {
  canCompleteSale,
  canPostMessage,
  nextInquiryStatusAfterClose,
  nextInquiryStatusAfterLock,
  nextInquiryStatusAfterUnlock,
  nextStatusAfterLock,
  nextStatusAfterUnlock,
  systemMessageForListingUpdate,
} from "@/lib/domain";
import type { Inquiry, Listing, Message } from "@/lib/types";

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
      status: "open",
    })
    .select("id")
    .single();

  if (error) {
    // A concurrent click may have created the inquiry first. The unique
    // constraint rejects the duplicate, so re-read and return that thread
    // instead of showing a spurious error.
    if (error.code === "23505") {
      const { data: raced } = await supabase
        .from("inquiries")
        .select("id")
        .eq("listing_id", listingId)
        .eq("buyer_id", user.id)
        .maybeSingle();
      if (raced) return ok({ inquiryId: raced.id });
    }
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
    const { error: rollbackError } = await supabase
      .from("inquiries")
      .update({ status: "open", locked_at: null })
      .eq("id", inquiry.id);
    if (rollbackError) {
      console.error("[lockInquiry] rollback", rollbackError.message);
    }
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
    const { error: rollbackError } = await supabase
      .from("inquiries")
      .update({ status: "locked", locked_at: inquiry.locked_at })
      .eq("id", inquiry.id);
    if (rollbackError) {
      console.error("[unlockInquiry] rollback", rollbackError.message);
    }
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
 *
 * The database does the whole close in one transaction (the `close_inquiry`
 * function), so the thread and the listing can never end up out of sync.
 */
export async function closeInquiry(
  inquiryId: string,
  action: "sold" | "deal_failed" | "declined",
): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const parsedAction = closeInquiryActionSchema.safeParse(action);
  if (!parsedAction.success) return fail("That's not a valid action.");
  action = parsedAction.data;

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
    // The item must be reserved FOR the buyer in this thread. Otherwise the
    // seller could close one buyer's open request as "sold" and sell an
    // item that belongs to somebody else's reservation.
    if (
      !canCompleteSale({
        listingStatus: listing.status as Listing["status"],
        listingLockedTo: listing.locked_to,
        inquiryStatus: inquiry.status as Inquiry["status"],
        buyerId: inquiry.buyer_id,
      })
    ) {
      return fail("This item is not reserved for this buyer, so it can't be marked as sold.");
    }
  }

  const { error } = await supabase.rpc("close_inquiry", {
    inquiry_uuid: inquiry.id,
    close_action: action,
  });

  if (error) {
    console.error("[closeInquiry]", error.message);
    // The database rejected the operation — most likely because the state
    // changed between the check above and the write.
    return fail("We couldn't close the conversation. Please try again.");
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

  const parsed = listingUpdateSchema.safeParse(change);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await getViewer();
  if (!user) return fail("You need to sign in.");

  const inquiry = await loadInquiry(supabase, inquiryId);
  if (!inquiry) return fail("That conversation no longer exists.");
  if (inquiry.seller_id !== user.id) return fail("Only the owner can change the item details.");

  const patch: Record<string, unknown> = {};
  if (parsed.data.priceCents !== undefined) patch.price_cents = parsed.data.priceCents;
  if (parsed.data.priceMode !== undefined) patch.price_mode = parsed.data.priceMode;
  if (parsed.data.pickupArea !== undefined) patch.pickup_area = parsed.data.pickupArea;

  // The listing's current price mode decides how a price change is applied.
  // A "free" listing cannot carry a price, so setting one would violate the
  // database's `listings_free_has_no_price` check.
  const { data: current } = await supabase
    .from("listings")
    .select("price_cents, price_mode")
    .eq("id", inquiry.listing_id)
    .maybeSingle();

  if (!current) return fail("That item no longer exists.");

  if (parsed.data.priceMode === "free") {
    patch.price_cents = 0;
  } else if (parsed.data.priceCents !== undefined && current.price_mode === "free") {
    // Changing the amount of a free item implicitly makes it priced.
    patch.price_mode = "fixed";
  } else if (parsed.data.priceMode !== undefined && parsed.data.priceCents === undefined) {
    // Switching from "free" to a priced mode without an amount would leave
    // the listing at ₹0.
    if (current.price_cents === 0) {
      return fail("Enter a price when switching to a priced option.");
    }
  }

  if (Object.keys(patch).length === 0) return fail("Nothing to update.");

  const { error } = await supabase.from("listings").update(patch).eq("id", inquiry.listing_id);
  if (error) {
    console.error("[updateListingFromThread]", error.message);
    return fail("We couldn't update the item. Please try again.");
  }

  const systemMessage = systemMessageForListingUpdate(parsed.data);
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
