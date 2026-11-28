"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { fail, ok, type ActionResult } from "@/lib/actions/types";
import { ACCEPTED_IMAGE_TYPES, LIMITS, MAX_IMAGE_BYTES } from "@/lib/constants";

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export type UploadedImage = { storagePath: string; position: number };

/**
 * Uploads listing photos to Supabase Storage under `{uid}/{listingId}/…`
 * and registers a `listing_images` row for each one.
 */
export async function uploadListingImages(
  listingId: string,
  files: File[],
): Promise<ActionResult<UploadedImage[]>> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");
  if (files.length === 0) return ok([]);
  if (files.length > LIMITS.maxImages) {
    return fail(`You can upload up to ${LIMITS.maxImages} photos.`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in before uploading photos.");

  const { data: listing } = await supabase
    .from("listings")
    .select("id, seller_id")
    .eq("id", listingId)
    .maybeSingle();

  if (!listing) return fail("That listing no longer exists.");
  if (listing.seller_id !== user.id) return fail("You can only add photos to your own listing.");

  const { data: existing } = await supabase
    .from("listing_images")
    .select("id, position")
    .eq("listing_id", listingId);

  const usedSlots = (existing ?? []).map((row) => row.position);
  let nextPosition = 0;
  const takeSlot = () => {
    while (usedSlots.includes(nextPosition) && nextPosition < LIMITS.maxImages) nextPosition += 1;
    const slot = nextPosition;
    usedSlots.push(slot);
    nextPosition += 1;
    return slot;
  };

  const uploaded: UploadedImage[] = [];

  for (const file of files) {
    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      return fail("Use a JPEG, PNG, WebP or AVIF image.");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return fail("Each photo must be 5 MB or smaller.");
    }
    if (usedSlots.length >= LIMITS.maxImages) {
      return fail(`You can upload up to ${LIMITS.maxImages} photos.`);
    }

    const extension = EXTENSION_BY_TYPE[file.type] ?? "jpg";
    const storagePath = `${user.id}/${listingId}/${crypto.randomUUID()}.${extension}`;
    const buffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from("listing-images")
      .upload(storagePath, buffer, { contentType: file.type, upsert: false });

    if (uploadError) {
      console.error("[uploadListingImages] storage", uploadError.message);
      return fail("We couldn't upload that photo. Please try again.");
    }

    const position = takeSlot();
    const { error: insertError } = await supabase
      .from("listing_images")
      .insert({ listing_id: listingId, storage_path: storagePath, position });

    if (insertError) {
      await supabase.storage.from("listing-images").remove([storagePath]);
      console.error("[uploadListingImages] insert", insertError.message);
      return fail("We couldn't attach that photo. Please try again.");
    }

    uploaded.push({ storagePath, position });
  }

  return ok(uploaded);
}

/** Removes a photo from a listing and deletes the underlying storage object. */
export async function removeListingImage(
  listingId: string,
  storagePath: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail("Supabase is not configured yet.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("You need to sign in.");

  const { data: listing } = await supabase
    .from("listings")
    .select("id, seller_id")
    .eq("id", listingId)
    .maybeSingle();

  if (!listing) return fail("That listing no longer exists.");
  if (listing.seller_id !== user.id) return fail("You can only change your own listing.");

  if (!storagePath.startsWith(`${user.id}/`)) {
    return fail("That photo does not belong to this listing.");
  }

  // Delete the row first and only remove the storage object for the row that
  // was actually deleted. Removing the object unconditionally could delete a
  // photo belonging to a different listing.
  const { data: deleted, error: deleteError } = await supabase
    .from("listing_images")
    .delete()
    .eq("listing_id", listingId)
    .eq("storage_path", storagePath)
    .select("storage_path");

  if (deleteError) {
    console.error("[removeListingImage]", deleteError.message);
    return fail("We couldn't remove that photo. Please try again.");
  }

  if (!deleted || deleted.length === 0) {
    return fail("That photo does not belong to this listing.");
  }

  await supabase.storage.from("listing-images").remove([deleted[0].storage_path]);
  return ok();
}
