import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_LISTINGS, demoListingById } from "@/lib/data/demo";
import { listingImageUrl } from "@/lib/storage-url";
import { sanitizeSearchTerm } from "@/lib/search";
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
/**
 * The listing select string.
 *
 * `inquiry_count` comes from the `listings_with_counts` view rather than an
 * embedded PostgREST aggregate: embedded aggregates (`inquiries(count)`)
 * require `db-aggregates-enabled`, which defaults to OFF on Supabase and
 * would make every catalog query fail with PGRST123.
 *
 * The seller is embedded through `public_profiles` — a view that exposes
 * only the display fields. The raw `profiles` table is not readable by
 * anonymous visitors, because it carries `email` and `role`.
 */
const LISTING_SELECT = `
  *,
  seller:public_profiles!listings_seller_id_fkey(id, full_name, avatar_url),
  listing_images(id, listing_id, storage_path, position, created_at)
`;

/**
 * Normalizes a search term for use in a PostgREST `ilike` filter.
 *
 * Escapes LIKE wildcards (`%`, `_`) and strips the characters PostgREST's
 * filter grammar treats as structure, so a user's input cannot reshape the
 * filter. Also caps the length to bound query cost.
 */
export { sanitizeSearchTerm };

/** Normalizes a raw listing row into the shape the UI expects. */
function toListingWithSeller(row: Record<string, unknown>): ListingWithSeller {
  const listing = row as unknown as ListingWithSeller;
  const rawCount = listing.inquiry_count;
  return {
    ...listing,
    images: (listing.images ?? []).sort((a, b) => a.position - b.position),
    inquiry_count: typeof rawCount === "number" ? rawCount : 0,
  };
}

export const getListings = cache(async (filters: CatalogFilters = {}): Promise<ListingWithSeller[]> => {
  if (!isSupabaseConfigured) return filterDemoListings(filters);

  const supabase = await createClient();
  const { query, category, sort = "newest", status = "active" } = filters;

  let builder = supabase
    .from("listings_with_counts")
    .select(LISTING_SELECT, { count: "exact" });

  if (status === "active") {
    builder = builder.eq("status", "active");
  } else {
    builder = builder.in("status", status === "sold" ? ["sold"] : ["locked", "sold"]);
  }

  if (category && category !== "all") {
    builder = builder.eq("category", category);
  }

  if (query?.trim()) {
    const term = sanitizeSearchTerm(query);
    if (term) {
      // Parameterized per-column filters. `.or()` with an interpolated string
      // is NOT safe — PostgREST filter grammar treats commas and parens as
      // structure, so a term containing them would rewrite the filter.
      builder = builder.or(
        `title.ilike.%${term}%,description.ilike.%${term}%,pickup_area.ilike.%${term}%`,
      );
    }
  }

  if (sort === "price_asc") builder = builder.order("price_cents", { ascending: true });
  else if (sort === "price_desc") builder = builder.order("price_cents", { ascending: false });
  else builder = builder.order("created_at", { ascending: false });

  const { data, error } = await builder;
  if (error) {
    console.error("[getListings] Supabase query failed:", error.message);
    return [];
  }

  const listings = (data ?? []) as unknown as Record<string, unknown>[];
  return listings.map(toListingWithSeller);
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
    .from("listings_with_counts")
    .select(LISTING_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[getListingById] Supabase query failed:", error.message);
    return null;
  }
  if (!data) return null;

  return toListingWithSeller(data as unknown as Record<string, unknown>);
});

/** All listings owned by a seller, newest first. */
export const getSellerListings = cache(async (sellerId: string): Promise<ListingWithSeller[]> => {
  if (!isSupabaseConfigured) {
    return DEMO_LISTINGS.filter((listing) => listing.seller_id === sellerId);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings_with_counts")
    .select(LISTING_SELECT)
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[getSellerListings] Supabase query failed:", error.message);
    return [];
  }

  return ((data ?? []) as unknown as Record<string, unknown>[]).map(toListingWithSeller);
});

export type { Listing };
