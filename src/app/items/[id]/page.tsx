import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Lock,
  MapPin,
  Package,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { getListingById } from "@/lib/data/listings";
import { getListingInquiries } from "@/lib/data/inquiries";
import { getUser } from "@/lib/supabase/auth";
import { formatPrice } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { SELL_POLICY } from "@/lib/constants";
import { ItemGallery } from "@/components/item-gallery";
import { RequestItemButton } from "@/components/request-item-button";
import { InquiryList } from "@/components/inquiry-list";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) return { title: "Item not found" };
  return {
    title: listing.title,
    description: listing.description.slice(0, 155),
  };
}

export default async function ListingPage({ params }: { params: Params }) {
  const { id } = await params;
  const [listing, user] = await Promise.all([getListingById(id), getUser()]);

  if (!listing) notFound();

  const isOwner = user?.id === listing.seller_id;
  const inquiries = isOwner ? await getListingInquiries(listing.id) : [];
  const myInquiry = inquiries.find((inquiry) => inquiry.buyer_id === user?.id) ?? null;

  const isReserved = listing.status === "locked";
  const isSold = listing.status === "sold";

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Back to all items
        </Link>

        <div className="mt-5 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <ItemGallery images={listing.images} title={listing.title} />
          </div>

          <div className="flex flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary">{listing.category}</Badge>
                <Badge tone="neutral">{listing.condition}</Badge>
                {isReserved ? (
                  <Badge tone="warning">
                    <Lock /> Reserved
                  </Badge>
                ) : null}
                {isSold ? (
                  <Badge tone="success">
                    <CheckCircle2 /> Sold
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">
                {listing.title}
              </h1>

              <p
                className={`mt-2 font-display text-3xl font-extrabold ${
                  listing.price_mode === "free" ? "text-success" : "text-primary"
                }`}
              >
                {formatPrice(listing.price_cents, listing.price_mode)}
              </p>
            </div>

            <Alert tone="info" title="No online payments">
              {SELL_POLICY}
            </Alert>

            <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
              <h2 className="font-display text-lg font-bold text-ink">About this item</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                {listing.description}
              </p>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-ink/8 pt-4 sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs font-semibold text-ink-faint">Pickup area</dt>
                    <dd className="text-sm font-medium text-ink">{listing.pickup_area}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Package className="mt-0.5 size-4 shrink-0 text-accent" />
                  <div>
                    <dt className="text-xs font-semibold text-ink-faint">Condition</dt>
                    <dd className="text-sm font-medium text-ink">{listing.condition}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-success" />
                  <div>
                    <dt className="text-xs font-semibold text-ink-faint">Posted</dt>
                    <dd className="text-sm font-medium text-ink">
                      {formatDate(listing.created_at)}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Tag className="mt-0.5 size-4 shrink-0 text-ink-faint" />
                  <div>
                    <dt className="text-xs font-semibold text-ink-faint">Category</dt>
                    <dd className="text-sm font-medium text-ink">{listing.category}</dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="flex items-center gap-3 rounded-card border-2 border-ink/10 bg-paper-raised p-4">
              <Avatar name={listing.seller?.full_name} src={listing.seller?.avatar_url} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {listing.seller?.full_name ?? "Student"}
                </p>
                <p className="text-xs text-ink-soft">Seller</p>
              </div>
            </div>

            {isOwner ? (
              <div className="rounded-card border-2 border-primary/30 bg-primary-soft p-4">
                <h2 className="font-display text-lg font-bold text-ink">This is your listing</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  {inquiries.length === 0
                    ? "No one has requested it yet."
                    : `${inquiries.length} ${inquiries.length === 1 ? "student has" : "students have"} requested this item. Pick who to reserve it for.`}
                </p>
                <div className="mt-4">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/my-items">Manage all my items</Link>
                  </Button>
                </div>
              </div>
            ) : isSold ? (
              <div className="rounded-card border-2 border-success/30 bg-success-soft p-4 text-center">
                <CheckCircle2 className="mx-auto size-7 text-success" />
                <p className="mt-2 font-display text-lg font-bold text-ink">This item is sold</p>
                <p className="mt-1 text-sm text-ink-soft">
                  It&apos;s no longer available, but there may be similar items on campus.
                </p>
              </div>
            ) : isReserved ? (
              <div className="rounded-card border-2 border-warning/45 bg-warning-soft p-4 text-center">
                <Lock className="mx-auto size-7 text-ink-soft" />
                <p className="mt-2 font-display text-lg font-bold text-ink">Reserved for someone</p>
                <p className="mt-1 text-sm text-ink-soft">
                  The seller has locked this item to another student. You can&apos;t request it
                  right now.
                </p>
              </div>
            ) : (
              <RequestItemButton
                listingId={listing.id}
                isSignedIn={Boolean(user)}
                existingInquiryId={myInquiry?.id ?? null}
              />
            )}
          </div>
        </div>

        {isOwner ? (
          <section aria-labelledby="requests-heading" className="mt-12">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="requests-heading" className="font-display text-2xl font-extrabold text-ink">
                Requests
              </h2>
              <p className="text-sm text-ink-soft">
                Reserve the item for one student, or decline a request.
              </p>
            </div>
            <div className="mt-4">
              <InquiryList
                inquiries={inquiries}
                listingStatus={listing.status}
              />
            </div>
          </section>
        ) : null}

        <p className="mt-12 flex items-start gap-2 rounded-xl border-2 border-ink/10 bg-paper-raised px-4 py-3 text-xs text-ink-soft">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          BitMart never handles money or personal payment details. Meet in a public campus spot,
          check the item, and pay the seller directly.
        </p>
      </div>
    </>
  );
}
