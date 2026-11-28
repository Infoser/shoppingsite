import { describe, expect, it } from "vitest";
import {
  closeInquiryActionSchema,
  listingUpdateSchema,
  updateListingSchema,
} from "@/lib/validations";
import { LIMITS } from "@/lib/constants";

describe("listing update validation", () => {
  it("accepts a partial update", () => {
    const result = updateListingSchema.safeParse({ title: "A better title" });
    expect(result.success).toBe(true);
  });

  it("accepts an empty object as a partial update", () => {
    // `createListingSchema.partial()` allows an empty patch; the action
    // layer is what rejects a no-op write.
    const result = updateListingSchema.safeParse({});
    expect(result.success).toBe(true);
  });
});

describe("in-thread listing update validation", () => {
  it("accepts a price change", () => {
    const result = listingUpdateSchema.safeParse({ priceCents: 250000 });
    expect(result.success).toBe(true);
  });

  it("accepts a pickup area change", () => {
    const result = listingUpdateSchema.safeParse({ pickupArea: "Library gate" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty update", () => {
    const result = listingUpdateSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects a negative price", () => {
    const result = listingUpdateSchema.safeParse({ priceCents: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects a free item that also carries a price", () => {
    const result = listingUpdateSchema.safeParse({ priceMode: "free", priceCents: 100 });
    expect(result.success).toBe(false);
  });

  it("allows switching to free without a price", () => {
    const result = listingUpdateSchema.safeParse({ priceMode: "free" });
    expect(result.success).toBe(true);
  });

  it("allows switching to a priced mode without a price", () => {
    // The action layer checks the listing's current price when switching
    // from "free" to a priced mode.
    const result = listingUpdateSchema.safeParse({ priceMode: "fixed" });
    expect(result.success).toBe(true);
  });

  it("accepts a fixed price with an explicit amount", () => {
    const result = listingUpdateSchema.safeParse({ priceMode: "fixed", priceCents: 250000 });
    expect(result.success).toBe(true);
  });
});

describe("close inquiry action validation", () => {
  it("accepts the three owner actions", () => {
    for (const action of ["sold", "deal_failed", "declined"] as const) {
      expect(closeInquiryActionSchema.safeParse(action).success).toBe(true);
    }
  });

  it("rejects an unknown action", () => {
    expect(closeInquiryActionSchema.safeParse("delete").success).toBe(false);
    expect(closeInquiryActionSchema.safeParse("").success).toBe(false);
  });

  it("rejects a non-string action", () => {
    expect(closeInquiryActionSchema.safeParse(123).success).toBe(false);
  });
});

describe("limits", () => {
  it("caps the search query length", () => {
    expect(LIMITS.searchQuery).toBeGreaterThan(0);
    expect(LIMITS.searchQuery).toBeLessThanOrEqual(200);
  });
});
