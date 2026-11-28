import { z } from "zod";
import {
  ACCEPTED_IMAGE_TYPES,
  ITEM_CONDITIONS,
  LISTING_CATEGORIES,
  LIMITS,
  MESSAGE_CATEGORIES,
  MAX_IMAGE_BYTES,
  PRICE_MODES,
  REPORT_REASONS,
} from "@/lib/constants";

/** Trim + collapse a string, returning "" for whitespace-only input. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Trim but preserve newlines (for descriptions). */
export function normalizeMultiline(value: string): string {
  return value
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .trim();
}

export const listingTitleSchema = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(3, "Title must be at least 3 characters")
      .max(LIMITS.listingTitle, `Title must be ${LIMITS.listingTitle} characters or fewer`),
  );

export const listingDescriptionSchema = z
  .string()
  .transform(normalizeMultiline)
  .pipe(
    z
      .string()
      .min(10, "Description must be at least 10 characters")
      .max(
        LIMITS.listingDescription,
        `Description must be ${LIMITS.listingDescription} characters or fewer`,
      ),
  );

export const pickupAreaSchema = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(2, "Pickup area must be at least 2 characters")
      .max(LIMITS.pickupArea, `Pickup area must be ${LIMITS.pickupArea} characters or fewer`),
  );

export const messageBodySchema = z
  .string()
  .transform(normalizeMultiline)
  .pipe(
    z
      .string()
      .min(1, "Write a message before sending")
      .max(LIMITS.messageBody, `Message must be ${LIMITS.messageBody} characters or fewer`),
  );

export const reportReasonSchema = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(5, "Tell us briefly what went wrong")
      .max(LIMITS.reportReason, `Reason must be ${LIMITS.reportReason} characters or fewer`),
  );

export const priceCentsSchema = z.coerce
  .number({ error: "Enter a valid price" })
  .int("Price must be a whole number of paise")
  .min(0, "Price cannot be negative")
  .max(LIMITS.priceCentsMax, "Price is too large");

export const createListingSchema = z.object({
  title: listingTitleSchema,
  description: listingDescriptionSchema,
  category: z.enum(LISTING_CATEGORIES),
  condition: z.enum(ITEM_CONDITIONS),
  priceMode: z.enum(PRICE_MODES),
  priceCents: priceCentsSchema,
  pickupArea: pickupAreaSchema,
});

export const updateListingSchema = createListingSchema.partial();

export const sendMessageSchema = z.object({
  inquiryId: z.string().uuid("Invalid thread"),
  category: z.enum(MESSAGE_CATEGORIES),
  body: messageBodySchema,
});

export const reportThreadSchema = z.object({
  inquiryId: z.string().uuid("Invalid thread"),
  reason: reportReasonSchema,
});

export const reasonCodeSchema = z.enum(REPORT_REASONS);

/** Price / pickup update made by a seller from inside a thread. */
export const listingUpdateSchema = z
  .object({
    priceCents: priceCentsSchema.optional(),
    priceMode: z.enum(PRICE_MODES).optional(),
    pickupArea: pickupAreaSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Nothing to update",
  })
  .refine((value) => value.priceMode !== "free" || value.priceCents === undefined, {
    message: "A free item cannot have a price",
    path: ["priceCents"],
  });

/** The ways a seller can close a thread. */
export const closeInquiryActionSchema = z.enum(["sold", "deal_failed", "declined"]);

export const imageFileSchema = z
  .file({ error: "Pick an image" })
  .max(MAX_IMAGE_BYTES, "Each image must be 5 MB or smaller")
  .refine(
    (file) => (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type),
    "Use a JPEG, PNG, WebP or AVIF image",
  );

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/** Returns the first validation error message, or null when valid. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Something went wrong";
}
