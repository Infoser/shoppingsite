/**
 * Central place for user-facing labels, limits and enumerations.
 * Anything enforced in Postgres CHECK constraints must match these values.
 */

export const LIMITS = {
  listingTitle: 80,
  listingDescription: 1000,
  pickupArea: 80,
  messageBody: 300,
  reportReason: 300,
  maxImages: 4,
  priceCentsMax: 10_000_000, // ₹1,00,000.00
  searchQuery: 100,
} as const;

export const MESSAGE_CATEGORIES = ["pickup", "price", "other"] as const;
export type MessageCategory = (typeof MESSAGE_CATEGORIES)[number];

export const MESSAGE_CATEGORY_LABELS: Record<MessageCategory, string> = {
  pickup: "Pickup location",
  price: "Price",
  other: "Other query",
};

export const MESSAGE_CATEGORY_HINTS: Record<MessageCategory, string> = {
  pickup: "Where and when can you hand it over?",
  price: "Ask about the price or negotiate.",
  other: "Condition, accessories, timings — anything else.",
};

export const QUICK_REPLIES: Record<MessageCategory, string[]> = {
  pickup: ["Library gate, 5 PM", "Hostel gate, 6 PM", "Main canteen, 4 PM", "I can come to your hostel"],
  price: ["Is the price negotiable?", "Can you do ₹[amount]?", "Is it free with it?", "Cash only, is that okay?"],
  other: ["Is it working properly?", "Do you have the original bill?", "Any accessories included?", "Are there scratches?"],
};

export const LISTING_CATEGORIES = [
  "Books & Stationery",
  "Electronics",
  "Furniture",
  "Cycles & Sports",
  "Clothing",
  "Hostel & Kitchen",
  "Others",
] as const;
export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const ITEM_CONDITIONS = ["New", "Like New", "Good", "Fair", "For Parts"] as const;
export type ItemCondition = (typeof ITEM_CONDITIONS)[number];

export const PRICE_MODES = ["fixed", "free", "negotiable"] as const;
export type PriceMode = (typeof PRICE_MODES)[number];

export const LISTING_STATUSES = ["active", "locked", "sold", "hidden"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const INQUIRY_STATUSES = ["open", "locked", "closed"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const CLOSE_REASONS = ["sold", "deal_failed", "declined", "owner_closed"] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];

export const PRICE_MODE_LABELS: Record<PriceMode, string> = {
  fixed: "Fixed price",
  free: "Free",
  negotiable: "Negotiable",
};

export const CLOSE_REASON_LABELS: Record<CloseReason, string> = {
  sold: "Deal completed",
  deal_failed: "Deal did not happen",
  declined: "Request declined",
  owner_closed: "Closed by owner",
};

export const REPORT_REASONS = [
  "Spam or irrelevant",
  "Abusive or inappropriate",
  "Item does not exist",
  "Suspected scam",
  "Other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export const SELL_POLICY =
  "No online payments on BitMart. Meet on campus, inspect the item, and pay in person.";
