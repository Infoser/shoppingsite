import { describe, expect, it } from "vitest";
import {
  canCompleteSale,
  canHideListing,
  canLockListing,
  canManageInquiry,
  canPostMessage,
  canRequestItem,
  canViewThread,
  closeReasonFor,
  formatPrice,
  nextInquiryStatusAfterClose,
  nextInquiryStatusAfterLock,
  nextInquiryStatusAfterUnlock,
  nextStatusAfterHide,
  nextStatusAfterLock,
  nextStatusAfterSold,
  nextStatusAfterUnlock,
  systemMessageForListingUpdate,
} from "@/lib/domain";

const SELLER = "seller-id";
const BUYER = "buyer-id";
const STRANGER = "stranger-id";

describe("listing transitions", () => {
  it("allows locking only an active listing", () => {
    expect(canLockListing("active")).toBe(true);
    expect(canLockListing("locked")).toBe(false);
    expect(canLockListing("sold")).toBe(false);
    expect(canLockListing("hidden")).toBe(false);
  });

  it("locks an active listing to locked", () => {
    expect(nextStatusAfterLock("active")).toEqual({ ok: true, next: "locked" });
  });

  it("refuses to lock a listing that is not active", () => {
    const result = nextStatusAfterLock("sold");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/not available/i);
  });

  it("unlocks a locked listing back to active", () => {
    expect(nextStatusAfterUnlock("locked")).toEqual({ ok: true, next: "active" });
    expect(nextStatusAfterUnlock("active").ok).toBe(false);
  });

  it("marks a locked listing sold", () => {
    expect(nextStatusAfterSold("locked")).toEqual({ ok: true, next: "sold" });
  });

  it("refuses to mark an unlocked listing sold", () => {
    expect(nextStatusAfterSold("active").ok).toBe(false);
    expect(nextStatusAfterSold("sold").ok).toBe(false);
  });

  it("hides an active or locked listing but not a sold one", () => {
    expect(canHideListing("active")).toBe(true);
    expect(canHideListing("locked")).toBe(true);
    expect(canHideListing("sold")).toBe(false);
    expect(nextStatusAfterHide("active")).toEqual({ ok: true, next: "hidden" });
    expect(nextStatusAfterHide("sold").ok).toBe(false);
  });

  it("only lets buyers request active listings", () => {
    expect(canRequestItem("active")).toBe(true);
    expect(canRequestItem("locked")).toBe(false);
    expect(canRequestItem("sold")).toBe(false);
    expect(canRequestItem("hidden")).toBe(false);
  });
});

describe("inquiry transitions", () => {
  it("locks an open inquiry", () => {
    expect(nextInquiryStatusAfterLock("open")).toEqual({ ok: true, next: "locked" });
  });

  it("refuses to lock a locked or closed inquiry", () => {
    expect(nextInquiryStatusAfterLock("locked").ok).toBe(false);
    expect(nextInquiryStatusAfterLock("closed").ok).toBe(false);
  });

  it("unlocks a locked inquiry back to open", () => {
    expect(nextInquiryStatusAfterUnlock("locked")).toEqual({ ok: true, next: "open" });
    expect(nextInquiryStatusAfterUnlock("open").ok).toBe(false);
  });

  it("closes an open or locked inquiry but not a closed one", () => {
    expect(nextInquiryStatusAfterClose("open")).toEqual({ ok: true, next: "closed" });
    expect(nextInquiryStatusAfterClose("locked")).toEqual({ ok: true, next: "closed" });
    expect(nextInquiryStatusAfterClose("closed").ok).toBe(false);
  });

  it("maps actions to close reasons", () => {
    expect(closeReasonFor("sold")).toBe("sold");
    expect(closeReasonFor("deal_failed")).toBe("deal_failed");
    expect(closeReasonFor("declined")).toBe("declined");
  });
});

describe("message permissions", () => {
  it("lets the buyer post on an open thread", () => {
    expect(
      canPostMessage({
        inquiryStatus: "open",
        viewerId: BUYER,
        buyerId: BUYER,
        sellerId: SELLER,
      }),
    ).toBe(true);
  });

  it("does not let the seller post before the item is locked", () => {
    expect(
      canPostMessage({
        inquiryStatus: "open",
        viewerId: SELLER,
        buyerId: BUYER,
        sellerId: SELLER,
      }),
    ).toBe(false);
  });

  it("lets both parties post once the thread is locked", () => {
    expect(
      canPostMessage({
        inquiryStatus: "locked",
        viewerId: SELLER,
        buyerId: BUYER,
        sellerId: SELLER,
      }),
    ).toBe(true);
    expect(
      canPostMessage({
        inquiryStatus: "locked",
        viewerId: BUYER,
        buyerId: BUYER,
        sellerId: SELLER,
      }),
    ).toBe(true);
  });

  it("does not let anyone post on a closed thread", () => {
    for (const viewerId of [BUYER, SELLER, STRANGER]) {
      expect(
        canPostMessage({
          inquiryStatus: "closed",
          viewerId,
          buyerId: BUYER,
          sellerId: SELLER,
        }),
      ).toBe(false);
    }
  });

  it("keeps strangers out of the thread", () => {
    expect(
      canPostMessage({
        inquiryStatus: "locked",
        viewerId: STRANGER,
        buyerId: BUYER,
        sellerId: SELLER,
      }),
    ).toBe(false);
  });
});

describe("thread visibility", () => {
  it("shows the thread to its participants only", () => {
    expect(canViewThread({ inquiryStatus: "open", viewerId: BUYER, buyerId: BUYER, sellerId: SELLER })).toBe(true);
    expect(canViewThread({ inquiryStatus: "open", viewerId: SELLER, buyerId: BUYER, sellerId: SELLER })).toBe(true);
    expect(canViewThread({ inquiryStatus: "open", viewerId: STRANGER, buyerId: BUYER, sellerId: SELLER })).toBe(false);
  });
});

describe("owner actions", () => {
  it("is restricted to the seller", () => {
    expect(canManageInquiry(SELLER, SELLER)).toBe(true);
    expect(canManageInquiry(BUYER, SELLER)).toBe(false);
    expect(canManageInquiry(STRANGER, SELLER)).toBe(false);
  });
});

describe("canCompleteSale", () => {
  const sale = {
    listingStatus: "locked" as const,
    listingLockedTo: BUYER,
    inquiryStatus: "locked" as const,
    buyerId: BUYER,
  };

  it("allows completing a sale on the reserved thread", () => {
    expect(canCompleteSale(sale)).toBe(true);
  });

  it("refuses when the item is reserved for a different buyer", () => {
    // The seller must not be able to close one buyer's open request as
    // "sold" and sell an item reserved for somebody else.
    expect(canCompleteSale({ ...sale, listingLockedTo: STRANGER })).toBe(false);
  });

  it("refuses when the item is not reserved", () => {
    expect(canCompleteSale({ ...sale, listingStatus: "active" })).toBe(false);
    expect(canCompleteSale({ ...sale, listingLockedTo: null })).toBe(false);
  });

  it("refuses when the thread itself is not locked", () => {
    expect(canCompleteSale({ ...sale, inquiryStatus: "open" })).toBe(false);
    expect(canCompleteSale({ ...sale, inquiryStatus: "closed" })).toBe(false);
  });
});

describe("system messages", () => {
  it("describes a price update", () => {
    const message = systemMessageForListingUpdate({ priceCents: 250000 });
    expect(message?.category).toBe("price");
    expect(message?.body).toContain("2,500");
  });

  it("describes a pickup area update", () => {
    const message = systemMessageForListingUpdate({ pickupArea: "Library gate" });
    expect(message?.category).toBe("pickup");
    expect(message?.body).toContain("Library gate");
  });

  it("describes a free price", () => {
    const message = systemMessageForListingUpdate({ priceMode: "free" });
    expect(message?.body).toContain("free");
  });

  it("returns null when nothing changed", () => {
    expect(systemMessageForListingUpdate({})).toBeNull();
  });

  it("never exceeds the 300 character message limit", () => {
    const message = systemMessageForListingUpdate({ pickupArea: "x".repeat(500) });
    expect(message?.body.length).toBeLessThanOrEqual(300);
  });
});

describe("formatPrice", () => {
  it("formats paise as rupees", () => {
    expect(formatPrice(250000)).toBe("₹2,500");
  });

  it("labels free items", () => {
    expect(formatPrice(0, "free")).toBe("Free");
  });

  it("labels negotiable items", () => {
    expect(formatPrice(100000, "negotiable")).toBe("₹1,000 (negotiable)");
  });
});
