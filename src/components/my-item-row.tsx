"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Loader2, Lock, MessageSquare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { hideListing } from "@/lib/actions/listings";
import { formatPrice } from "@/lib/domain";
import type { ListingWithSeller } from "@/lib/types";

const STATUS_META = {
  active: { label: "Active", tone: "success" as const },
  locked: { label: "Reserved", tone: "warning" as const },
  sold: { label: "Sold", tone: "neutral" as const },
  hidden: { label: "Removed", tone: "neutral" as const },
};

export function MyItemRow({ listing }: { listing: ListingWithSeller }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const meta = STATUS_META[listing.status];

  const remove = () => {
    setError(null);
    startTransition(async () => {
      const result = await hideListing(listing.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };

  return (
    <li className="rounded-card border-2 border-ink/10 bg-paper-raised p-4 shadow-pop">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/items/${listing.id}`}
              className="font-display text-lg font-bold text-ink hover:text-primary"
            >
              {listing.title}
            </Link>
            <Badge tone={meta.tone}>
              {listing.status === "locked" ? <Lock /> : null}
              {listing.status === "sold" ? <CheckCircle2 /> : null}
              {meta.label}
            </Badge>
          </div>

          <p className="mt-1 text-sm text-ink-soft">
            <span className="font-semibold text-ink">
              {formatPrice(listing.price_cents, listing.price_mode)}
            </span>{" "}
            · {listing.category} · {listing.condition} · {listing.pickup_area}
          </p>

          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-faint">
            <MessageSquare className="size-3.5" />
            {listing.inquiry_count} {listing.inquiry_count === 1 ? "request" : "requests"}
          </p>

          {error ? (
            <p role="alert" className="mt-2 text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/items/${listing.id}`}>
              <Eye />
              View & manage requests
            </Link>
          </Button>

          {listing.status !== "sold" && listing.status !== "hidden" ? (
            <Button size="sm" variant="ghost" onClick={remove} disabled={isPending}>
              {isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
              Remove
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
