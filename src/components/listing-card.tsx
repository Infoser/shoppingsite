import Link from "next/link";
import { ImageOff, MapPin, Lock, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { formatPrice } from "@/lib/domain";
import { listingImageUrl } from "@/lib/storage-url";
import type { ListingWithSeller } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ListingCard({ listing, priority = false }: { listing: ListingWithSeller; priority?: boolean }) {
  const cover = listing.images[0];
  const isReserved = listing.status === "locked";
  const isSold = listing.status === "sold";

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border-2 border-ink/10 bg-paper-raised shadow-pop transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-pop-lg">
      <div className="relative aspect-[4/3] overflow-hidden bg-lilac-tint">        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={listingImageUrl(cover.storage_path)}
            alt={listing.title}
            loading={priority ? "eager" : "lazy"}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-ink-faint">
            <ImageOff className="size-7" />
            <span className="text-xs font-semibold">No photo yet</span>
          </div>
        )}

        {isReserved ? (
          <Badge tone="warning" className="absolute left-3 top-3 bg-paper-raised/95 backdrop-blur">
            <Lock /> Reserved
          </Badge>
        ) : null}
        {isSold ? (
          <Badge tone="success" className="absolute left-3 top-3 bg-paper-raised/95 backdrop-blur">
            <CheckCircle2 /> Sold
          </Badge>
        ) : null}
        {listing.images.length > 1 ? (
          <span className="absolute bottom-3 right-3 rounded-pill bg-ink/75 px-2 py-0.5 text-xs font-semibold text-white">
            +{listing.images.length - 1} more
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-base font-bold leading-snug text-ink">
            <Link href={`/items/${listing.id}`}>{listing.title}</Link>
          </h3>
          <p
            className={cn(
              "shrink-0 font-display text-base font-extrabold",
              listing.price_mode === "free" ? "text-success" : "text-primary",
            )}
          >
            {formatPrice(listing.price_cents, listing.price_mode)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral">{listing.category}</Badge>
          <Badge tone="neutral">{listing.condition}</Badge>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-ink-soft">
          <MapPin className="size-3.5 shrink-0 text-ink-faint" />
          <span className="truncate">{listing.pickup_area}</span>
        </p>

        <div className="mt-auto flex items-center gap-2 border-t border-ink/8 pt-3">
          <Avatar name={listing.seller?.full_name} src={listing.seller?.avatar_url} className="size-7" />
          <span className="truncate text-xs font-medium text-ink-soft">
            {listing.seller?.full_name ?? "Student"}
          </span>
          {listing.inquiry_count > 0 ? (
            <span className="ml-auto text-xs font-semibold text-ink-faint">
              {listing.inquiry_count} {listing.inquiry_count === 1 ? "request" : "requests"}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
