import { describe, expect, it } from "vitest";
import {
  createListingSchema,
  messageBodySchema,
  reportReasonSchema,
  sendMessageSchema,
  updateListingSchema,
} from "@/lib/validations";
import { LIMITS } from "@/lib/constants";

describe("listing validation", () => {
  const valid = {
    title: "Study table with chair",
    description: "Wooden study table in solid teak finish, comes with a chair.",
    category: "Furniture" as const,
    condition: "Good" as const,
    priceMode: "fixed" as const,
    priceCents: 350000,
    pickupArea: "Hostel Block C",
  };

  it("accepts a valid listing", () => {
    const result = createListingSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("trims and collapses whitespace in the title", () => {
    const result = createListingSchema.safeParse({ ...valid, title: "  Study   table  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.title).toBe("Study table");
  });

  it("rejects a title under 3 characters", () => {
    const result = createListingSchema.safeParse({ ...valid, title: "ab" });
    expect(result.success).toBe(false);
  });

  it("rejects a title over the character limit", () => {
    const result = createListingSchema.safeParse({
      ...valid,
      title: "x".repeat(LIMITS.listingTitle + 1),
    });
    expect(result.success).toBe(false);
  });

  it("accepts a title exactly at the limit", () => {
    const result = createListingSchema.safeParse({
      ...valid,
      title: "x".repeat(LIMITS.listingTitle),
    });
    expect(result.success).toBe(true);
  });

  it("rejects a description over the character limit", () => {
    const result = createListingSchema.safeParse({
      ...valid,
      description: "x".repeat(LIMITS.listingDescription + 1),
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative price", () => {
    const result = createListingSchema.safeParse({ ...valid, priceCents: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown category", () => {
    const result = createListingSchema.safeParse({ ...valid, category: "Vehicles" });
    expect(result.success).toBe(false);
  });

  it("requires every field for a create", () => {
    const result = createListingSchema.safeParse({ title: "Table" });
    expect(result.success).toBe(false);
  });

  it("allows a partial update", () => {
    const result = updateListingSchema.safeParse({ title: "A better title" });
    expect(result.success).toBe(true);
  });
});

describe("message validation", () => {
  it("accepts a message at exactly the limit", () => {
    const result = messageBodySchema.safeParse("x".repeat(LIMITS.messageBody));
    expect(result.success).toBe(true);
  });

  it("rejects a message one character over the limit", () => {
    const result = messageBodySchema.safeParse("x".repeat(LIMITS.messageBody + 1));
    expect(result.success).toBe(false);
  });

  it("rejects an empty message", () => {
    expect(messageBodySchema.safeParse("").success).toBe(false);
    expect(messageBodySchema.safeParse("   ").success).toBe(false);
  });

  it("requires a valid category", () => {
    const result = sendMessageSchema.safeParse({
      inquiryId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      category: "gossip",
      body: "hello",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a non-uuid inquiry id", () => {
    const result = sendMessageSchema.safeParse({
      inquiryId: "not-a-uuid",
      category: "price",
      body: "hello",
    });
    expect(result.success).toBe(false);
  });

  it("accepts a valid message", () => {
    const result = sendMessageSchema.safeParse({
      inquiryId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      category: "price",
      body: "Would you take 2000 for it?",
    });
    expect(result.success).toBe(true);
  });
});

describe("report validation", () => {
  it("rejects a reason under 5 characters", () => {
    expect(reportReasonSchema.safeParse("bad").success).toBe(false);
  });

  it("rejects a reason over the limit", () => {
    expect(reportReasonSchema.safeParse("x".repeat(LIMITS.reportReason + 1)).success).toBe(false);
  });

  it("accepts a reasonable reason", () => {
    expect(reportReasonSchema.safeParse("The seller is asking for money upfront.").success).toBe(
      true,
    );
  });
});
