import Link from "next/link";
import { Suspense } from "react";
import { PackageOpen, PackagePlus, Sparkles, ShieldCheck } from "lucide-react";
import { getListings } from "@/lib/data/listings";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ListingCard } from "@/components/listing-card";
import { CatalogControls } from "@/components/catalog-controls";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import type { ListingCategory } from "@/lib/constants";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ q?: string; category?: string; sort?: string }>;

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const listings = await getListings({
    query: params.q,
    category: (params.category as ListingCategory | undefined) ?? "all",
    sort: (params.sort as "newest" | "price_asc" | "price_desc" | undefined) ?? "newest",
  });

  return (
    <>
      <section className="border-b-2 border-ink/8 bg-paper-raised">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-pill border-2 border-accent/30 bg-accent-soft px-3 py-1 text-xs font-bold text-on-accent">
                <Sparkles className="size-3.5" />
                Your campus, your marketplace
              </p>
              <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl">
                Find it on campus.
                <br />
                <span className="text-primary">Sell it in a minute.</span>
              </h1>
              <p className="mt-4 max-w-xl text-base text-ink-soft">
                Post what you no longer need, ask the seller exactly what you want to know, and
                meet up on campus. No online payments — you deal directly, face to face.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/items/new">
                    <PackagePlus />
                    Sell an item
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/login">Sign in to request items</Link>
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-card border-2 border-ink/10 bg-lilac-tint p-5 shadow-pop">
                <p className="font-display text-lg font-bold text-ink">Structured questions</p>
                <p className="mt-1.5 text-sm text-ink-soft">
                  Every message is tagged — pickup location, price, or another query. No endless
                  chat, just what you need.
                </p>
              </div>
              <div className="rounded-card border-2 border-ink/10 bg-paper p-5 shadow-pop">
                <p className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                  <ShieldCheck className="size-5 text-success" />
                  You pick who gets it
                </p>
                <p className="mt-1.5 text-sm text-ink-soft">
                  Sellers lock an item to one buyer. Everyone else sees it reserved, and you stay
                  in control of the deal.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold text-ink">Fresh on campus</h2>
          <p className="text-sm text-ink-soft">
            {listings.length} {listings.length === 1 ? "item" : "items"} available
          </p>
        </div>

        <div className="mt-5">
          <Suspense fallback={<CatalogSkeleton />}>
            <CatalogControls />
          </Suspense>
        </div>

        <div className="mt-6">
          {listings.length === 0 ? (
            <EmptyCatalog />
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((listing, index) => (
                <li key={listing.id}>
                  <ListingCard listing={listing} priority={index < 3} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isSupabaseConfigured ? (
          <p className="mt-8 rounded-xl border-2 border-warning/45 bg-warning-soft px-4 py-3 text-sm text-ink">
            <strong>Demo mode.</strong> You are seeing sample listings — connect a Supabase
            project to make this live. Set the variables in <code>.env.local</code> and restart.
          </p>
        ) : null}
      </section>
    </>
  );
}

function EmptyCatalog() {
  return (
    <div className="rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-6 py-14 text-center">
      <PackageOpen className="mx-auto size-10 text-ink-faint" />
      <h3 className="mt-4 font-display text-xl font-bold text-ink">Nothing here yet</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
        No items match these filters. Try clearing them, or be the first to post something your
        campus needs.
      </p>
      <Button asChild className="mt-5">
        <Link href="/items/new">
          <PackagePlus />
          Post an item
        </Link>
      </Button>
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-card border-2 border-ink/10 bg-paper-raised"
        >
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-2 p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
