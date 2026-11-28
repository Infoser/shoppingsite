import type { Listing, ListingImage, ListingWithSeller, Profile } from "@/lib/types";
import type { ItemCondition, ListingCategory, PriceMode } from "@/lib/constants";

/**
 * Demo data used when no Supabase project is linked, so the app can be
 * reviewed and deployed before the backend exists. Every id is a fixed UUID
 * so links stay stable.
 */

/**
 * Fixed reference timestamp for demo data.
 *
 * `Date.now()` at module scope would produce a different value on the server
 * and in the browser, which breaks hydration. A constant keeps the SSR and
 * client markup identical.
 */
const DEMO_REFERENCE = Date.parse("2026-11-28T09:00:00.000Z");

export const DEMO_PROFILES: Record<string, Profile> = {
  "11111111-1111-4111-8111-111111111111": {
    id: "11111111-1111-4111-8111-111111111111",
    email: "aarav@example.com",
    full_name: "Aarav Mehta",
    avatar_url: null,
    role: "student",
    created_at: "2026-01-05T09:00:00.000Z",
  },
  "22222222-2222-4222-8222-222222222222": {
    id: "22222222-2222-4222-8222-222222222222",
    email: "diya@example.com",
    full_name: "Diya Nair",
    avatar_url: null,
    role: "student",
    created_at: "2026-01-06T09:00:00.000Z",
  },
  "33333333-3333-4333-8333-333333333333": {
    id: "33333333-3333-4333-8333-333333333333",
    email: "rohan@example.com",
    full_name: "Rohan Iyer",
    avatar_url: null,
    role: "student",
    created_at: "2026-01-07T09:00:00.000Z",
  },
};

export const DEMO_VIEWER_ID = "11111111-1111-4111-8111-111111111111";

type DemoListingSeed = {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  category: ListingCategory;
  condition: ItemCondition;
  priceCents: number;
  priceMode: PriceMode;
  pickupArea: string;
  status: Listing["status"];
  lockedTo?: string;
  daysAgo: number;
};

const SEEDS: DemoListingSeed[] = [
  {
    id: "a1111111-1111-4111-8111-111111111111",
    sellerId: DEMO_VIEWER_ID,
    title: "Study table with attached chair",
    description:
      "Wooden study table in solid teak finish, comes with a cushioned chair. A few pencil marks on the tabletop, nothing structural. Bought two years ago, moving out so it needs a new home.",
    category: "Furniture",
    condition: "Good",
    priceCents: 350000,
    priceMode: "fixed",
    pickupArea: "Hostel Block C",
    status: "active",
    daysAgo: 1,
  },
  {
    id: "a2222222-2222-4222-8222-222222222222",
    sellerId: "22222222-2222-4222-8222-222222222222",
    title: "Calculus and Linear Algebra bundle",
    description:
      "Both textbooks in working condition. Heavy pencil annotations in the calculus one but nothing missing. No highlighters or notes included.",
    category: "Books & Stationery",
    condition: "Good",
    priceCents: 60000,
    priceMode: "fixed",
    pickupArea: "Central Library",
    status: "active",
    daysAgo: 2,
  },
  {
    id: "a3333333-3333-4333-8333-333333333333",
    sellerId: "33333333-3333-4333-8333-333333333333",
    title: "HP Pavilion laptop, 8GB RAM",
    description:
      "Battery is around three hours on a full charge. Screen has no dead pixels, keyboard is clean. Comes with the original 65W charger. Fresh install of Windows 11.",
    category: "Electronics",
    condition: "Like New",
    priceCents: 2750000,
    priceMode: "negotiable",
    pickupArea: "Engineering Block",
    status: "active",
    daysAgo: 3,
  },
  {
    id: "a4444444-4444-4444-8444-444444444444",
    sellerId: "22222222-2222-4222-8222-222222222222",
    title: "Hero Sprint Pro 26 (single)",
    description:
      "Bought for a semester, barely used. New tyres and tubes. Selling because I am switching to a commuter bike. Helmet not included.",
    category: "Cycles & Sports",
    condition: "Good",
    priceCents: 1100000,
    priceMode: "fixed",
    pickupArea: "Sports Complex",
    status: "active",
    daysAgo: 4,
  },
  {
    id: "a5555555-5555-4555-8555-555555555555",
    sellerId: "33333333-3333-4333-8333-333333333333",
    title: "Mini fridge 45L, perfect for hostels",
    description:
      "Cooling is strong and it fits under a study table. One small scratch on the door, visible in the photos. Cleaned and defrosted before listing.",
    category: "Hostel & Kitchen",
    condition: "Good",
    priceCents: 480000,
    priceMode: "fixed",
    pickupArea: "Hostel Block A",
    status: "locked",
    lockedTo: DEMO_VIEWER_ID,
    daysAgo: 5,
  },
  {
    id: "a6666666-6666-4666-8666-666666666666",
    sellerId: DEMO_VIEWER_ID,
    title: "Casio Digital Keyboard CT-S100",
    description:
      "Used for two months of practice. All keys respond, speaker is clear. Comes with the stand and the original box.",
    category: "Others",
    condition: "Like New",
    priceCents: 250000,
    priceMode: "fixed",
    pickupArea: "Main Canteen",
    status: "active",
    daysAgo: 6,
  },
  {
    id: "a7777777-7777-4777-8777-777777777777",
    sellerId: "22222222-2222-4222-8222-222222222222",
    title: "Winter jacket, size M",
    description:
      "Worn one season, no tears or stains. Good for North campus winters. Dry cleaned before listing.",
    category: "Clothing",
    condition: "Good",
    priceCents: 90000,
    priceMode: "negotiable",
    pickupArea: "Girls Hostel Gate",
    status: "sold",
    daysAgo: 9,
  },
  {
    id: "a8888888-8888-4888-8888-888888888888",
    sellerId: "33333333-3333-4333-8333-333333333333",
    title: "Arduino starter kit",
    description:
      "Mega board, breadboard, jumper wires, 10 LEDs, resistors and a USB cable. Everything works, used it for one semester project.",
    category: "Electronics",
    condition: "Good",
    priceCents: 0,
    priceMode: "free",
    pickupArea: "Engineering Block",
    status: "active",
    daysAgo: 10,
  },
];

function imageFor(listingId: string, index: number): ListingImage {
  return {
    id: `${listingId}-img-${index}`,
    listing_id: listingId,
    storage_path: `demo/${listingId}/${index}.jpg`,
    position: index,
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

export const DEMO_LISTINGS: ListingWithSeller[] = SEEDS.map((seed, index) => {
  const profile = DEMO_PROFILES[seed.sellerId];
  const listing: Listing = {
    id: seed.id,
    seller_id: seed.sellerId,
    title: seed.title,
    description: seed.description,
    category: seed.category,
    condition: seed.condition,
    price_cents: seed.priceCents,
    price_mode: seed.priceMode,
    pickup_area: seed.pickupArea,
    status: seed.status,
    locked_to: seed.lockedTo ?? null,
    created_at: new Date(DEMO_REFERENCE - seed.daysAgo * 86_400_000).toISOString(),
    updated_at: new Date(DEMO_REFERENCE - seed.daysAgo * 86_400_000).toISOString(),
  };

  return {
    ...listing,
    seller: profile
      ? { id: profile.id, full_name: profile.full_name, avatar_url: profile.avatar_url }
      : null,
    images: [imageFor(seed.id, 0), imageFor(seed.id, 1)],
    inquiry_count: index === 0 ? 3 : index === 4 ? 2 : 0,
  };
});

export function demoListingById(id: string): ListingWithSeller | null {
  return DEMO_LISTINGS.find((listing) => listing.id === id) ?? null;
}
