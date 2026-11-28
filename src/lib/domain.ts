import type { CloseReason, InquiryStatus, ListingStatus, MessageCategory } from "@/lib/constants";

/**
 * Pure domain rules for the listing / inquiry lifecycle.
 *
 *   listing:  active ──lock──> locked ──mark sold (owner)──> sold
 *                ^                 │
 *                └──unlock────────┘
 *   listing:  active ──owner unlists/deletes──> hidden (soft delete)
 *
 *   inquiry:  open ──lock──> locked ──mark sold──> closed (sold)
 *                             │
 *                             ├──unlock────────> open
 *                             ├──deal failed───> closed (deal_failed)
 *                             └──owner closes──> closed (declined)
 *
 * These helpers are intentionally free of Supabase imports so they can be
 * unit-tested and reused by both server actions and the UI.
 */

export type TransitionResult<T> = { ok: true; next: T } | { ok: false; error: string };

export function canLockListing(status: ListingStatus): boolean {
  return status === "active";
}

export function canUnlockListing(status: ListingStatus): boolean {
  return status === "locked";
}

export function canMarkSold(status: ListingStatus): boolean {
  return status === "locked";
}

export function canHideListing(status: ListingStatus): boolean {
  return status === "active" || status === "locked";
}

export function canRequestItem(status: ListingStatus): boolean {
  return status === "active";
}

/** Listing status after the owner locks it to a buyer. */
export function nextStatusAfterLock(status: ListingStatus): TransitionResult<ListingStatus> {
  if (!canLockListing(status)) {
    return { ok: false, error: "This item is not available to lock right now." };
  }
  return { ok: true, next: "locked" };
}

/** Listing status after the owner releases a lock. */
export function nextStatusAfterUnlock(status: ListingStatus): TransitionResult<ListingStatus> {
  if (!canUnlockListing(status)) {
    return { ok: false, error: "This item is not currently locked." };
  }
  return { ok: true, next: "active" };
}

/** Listing status after the owner marks the deal completed offline. */
export function nextStatusAfterSold(status: ListingStatus): TransitionResult<ListingStatus> {
  if (!canMarkSold(status)) {
    return { ok: false, error: "Only a locked item can be marked as sold." };
  }
  return { ok: true, next: "sold" };
}

/**
 * Whether a thread may be completed as a sale.
 *
 * The item must be reserved, and it must be reserved FOR the buyer in this
 * thread — otherwise the seller could close one buyer's open request as
 * "sold" and sell an item that belongs to somebody else's reservation.
 *
 * The database enforces the same rule in `close_inquiry`.
 */
export function canCompleteSale({
  listingStatus,
  listingLockedTo,
  inquiryStatus,
  buyerId,
}: {
  listingStatus: ListingStatus;
  listingLockedTo: string | null;
  inquiryStatus: InquiryStatus;
  buyerId: string;
}): boolean {
  return (
    listingStatus === "locked" &&
    inquiryStatus === "locked" &&
    listingLockedTo === buyerId
  );
}

/** Listing status after the owner soft-deletes it. */
export function nextStatusAfterHide(status: ListingStatus): TransitionResult<ListingStatus> {
  if (!canHideListing(status)) {
    return { ok: false, error: "This item has already been closed." };
  }
  return { ok: true, next: "hidden" };
}

export function nextInquiryStatusAfterLock(status: InquiryStatus): TransitionResult<InquiryStatus> {
  if (status !== "open") {
    return { ok: false, error: "This request can no longer be locked." };
  }
  return { ok: true, next: "locked" };
}

export function nextInquiryStatusAfterUnlock(status: InquiryStatus): TransitionResult<InquiryStatus> {
  if (status !== "locked") {
    return { ok: false, error: "This request is not currently locked." };
  }
  return { ok: true, next: "open" };
}

export function nextInquiryStatusAfterClose(
  status: InquiryStatus,
): TransitionResult<InquiryStatus> {
  if (status === "closed") {
    return { ok: false, error: "This request is already closed." };
  }
  return { ok: true, next: "closed" };
}

export function closeReasonFor(action: "sold" | "deal_failed" | "declined"): CloseReason {
  return action;
}

/**
 * Who may post a message in a thread.
 * - open thread: only the buyer (they are still asking questions)
 * - locked thread: the seller and the locked buyer
 * - closed thread: nobody
 */
export function canPostMessage(params: {
  inquiryStatus: InquiryStatus;
  viewerId: string;
  buyerId: string;
  sellerId: string;
}): boolean {
  const { inquiryStatus, viewerId, buyerId, sellerId } = params;
  if (inquiryStatus === "closed") return false;
  if (viewerId === sellerId) return inquiryStatus === "locked";
  if (viewerId === buyerId) return inquiryStatus === "open" || inquiryStatus === "locked";
  return false;
}

/** Only the seller may perform owner actions (lock/unlock/close/mark sold). */
export function canManageInquiry(viewerId: string, sellerId: string): boolean {
  return viewerId === sellerId;
}

export function canViewThread(params: {
  inquiryStatus: InquiryStatus;
  viewerId: string;
  buyerId: string;
  sellerId: string;
}): boolean {
  const { viewerId, buyerId, sellerId } = params;
  return viewerId === buyerId || viewerId === sellerId;
}

/** Admin can view any thread; regular users only their own. */
export function canViewThreadAsAdmin(isAdmin: boolean, viewerId: string, sellerId: string, buyerId: string) {
  return isAdmin || viewerId === sellerId || viewerId === buyerId;
}

/**
 * The quick "price" and "pickup" messages carry structured meaning; when the
 * owner updates the listing from within a thread we tag the system message so
 * the thread remains self-contained.
 */
export function systemMessageForListingUpdate(
  change: { priceCents?: number; priceMode?: string; pickupArea?: string },
): { category: MessageCategory; body: string } | null {
  const parts: string[] = [];
  if (change.priceCents !== undefined || change.priceMode !== undefined) {
    const mode = change.priceMode ?? "fixed";
    if (mode === "free") {
      parts.push("Price updated: now free.");
    } else {
      const cents = change.priceCents ?? 0;
      parts.push(`Price updated to ₹${(cents / 100).toLocaleString("en-IN")}.`);
    }
  }
  if (change.pickupArea !== undefined) {
    parts.push(`Pickup area updated to ${change.pickupArea}.`);
  }
  if (parts.length === 0) return null;

  const body = parts.join(" ");
  return {
    category: change.priceCents !== undefined || change.priceMode !== undefined ? "price" : "pickup",
    body: body.length > 300 ? `${body.slice(0, 297)}...` : body,
  };
}

/** Formats cents as a rupee amount for display. */
export function formatPrice(cents: number, mode: "fixed" | "free" | "negotiable" = "fixed"): string {
  if (mode === "free") return "Free";
  const amount = (cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return mode === "negotiable" ? `₹${amount} (negotiable)` : `₹${amount}`;
}
