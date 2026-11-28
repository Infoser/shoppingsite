import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_LISTINGS, demoListingById } from "@/lib/data/demo";
import { listingImageUrl } from "@/lib/storage-url";
import type { Listing, ListingWithSeller } from "@/lib/types";
import type { ListingCategory } from "@/lib/constants";

export { listingImageUrl };

export type CatalogFilters = {
  query?: string;
  category?: ListingCategory | "all";
  sort?: "newest" | "price_asc" | "price_desc";
  status?: "active" | "locked" | "sold";
};

/**
 * Catalog query. Runs against Supabase when configured, otherwise returns the
 * demo dataset so the UI is fully reviewable without a backend.
 */
export const getListings = cache(async (filters: CatalogFilters = {}): Promise<ListingWithSeller[]> => {
  if (!isSupabaseConfigured) return filterDemoListings(filters);

  const supabase = await createClient();
  const { query, category, sort = "newest", status = "active" } = filters;

  let builder = supabase
    .from("listings")
    .select(
      "*, seller:profiles!listings_seller_id_fkey(id, full_name, avatar_url), listing_images(id, listing_id, storage_path, position, created_at)",
      { count: "exact" },
    );

  if (status === "active") {
    builder = builder.eq("status", "active");
  } else {
    builder = builder.in("status", status === "sold" ? ["sold"] : ["locked", "sold"]);
  }

  if (category && category !== "all") {
    builder = builder.eq("category", category);
  }

  if (query?.trim()) {
    const term = query.trim();
    builder = builder.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }

  if (sort === "price_asc") builder = builder.order("price_cents", { ascending: true });
  else if (sort === "price_desc") builder = builder.order("price_cents", { ascending: false });
  else builder = builder.order("created_at", { ascending: false });

  const { data, error } = await builder;
  if (error) {
    console.error("[getListings] Supabase query failed:", error.message);
    return [];
  }

  const listings = (data ?? []) as unknown as ListingWithSeller[];
  return listings.map((listing) => ({
    ...listing,
    images: (listing.images ?? []).sort((a, b) => a.position - b.position),
    inquiry_count: 0,
  }));
});

function filterDemoListings(filters: CatalogFilters): ListingWithSeller[] {
  const { query, category, sort = "newest", status = "active" } = filters;

  let result = DEMO_LISTINGS.filter((listing) => {
    if (status === "active") return listing.status === "active";
    if (status === "sold") return listing.status === "sold";
    return listing.status === "locked" || listing.status === "sold";
  });

  if (category && category !== "all") {
    result = result.filter((listing) => listing.category === category);
  }

  if (query?.trim()) {
    const term = query.trim().toLowerCase();
    result = result.filter(
      (listing) =>
        listing.title.toLowerCase().includes(term) ||
        listing.description.toLowerCase().includes(term) ||
        listing.pickup_area.toLowerCase().includes(term),
    );
  }

  return result.toSorted((a, b) => {
    if (sort === "price_asc") return a.price_cents - b.price_cents;
    if (sort === "price_desc") return b.price_cents - a.price_cents;
    return b.created_at.localeCompare(a.created_at);
  });
}

export const getListingById = cache(async (id: string): Promise<ListingWithSeller | null> => {
  if (!isSupabaseConfigured) return demoListingById(id);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(
      "*, seller:profiles!listings_seller_id_fkey(id, full_name, avatar_url), listing_images(id, listing_id, storage_path, position, created_at)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[getListingById] Supabase query failed:", error.message);
    return null;
  }
  if (!data) return null;

  const listing = data as unknown as ListingWithSeller;
  return {
    ...listing,
    images: (listing.images ?? []).sort((a, b) => a.position - b.position),
    inquiry_count: 0,
  };
});

/** All listings owned by a seller, newest first. */
export const getSellerListings = cache(async (sellerId: string): Promise<ListingWithSeller[]> => {
  if (!isSupabaseConfigured) {
    return DEMO_LISTINGS.filter((listing) => listing.seller_id === sellerId);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(
      "*, seller:profiles!listings_seller_id_fkey(id, full_name, avatar_url), listing_images(id, listing_id, storage_path, position, created_at)",
    )
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[getSellerListings] Supabase query failed:", error.message);
    return [];
  }

  return ((data ?? []) as unknown as ListingWithSeller[]).map((listing) => ({
    ...listing,
    images: (listing.images ?? []).sort((a, b) => a.position - b.position),
    inquiry_count: 0,
  }));
});

export type { Listing };
