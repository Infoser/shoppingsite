"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, LockOpen, MessageSquare, X, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { closeInquiry, lockInquiry, unlockInquiry } from "@/lib/actions/inquiries";
import { formatPrice } from "@/lib/domain";
import { CLOSE_REASON_LABELS } from "@/lib/constants";
import { formatShortDate } from "@/lib/format";
import type { InquiryWithListing } from "@/lib/types";
import { cn } from "@/lib/utils";

export function InquiryList({
  inquiries,
  listingStatus,
}: {
  inquiries: InquiryWithListing[];
  listingStatus: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const run = (action: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      else router.refresh();
    });
  };

  if (inquiries.length === 0) {
    return (
      <div className="rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-5 py-8 text-center">
        <Users className="mx-auto size-7 text-ink-faint" />
        <p className="mt-2 text-sm font-semibold text-ink">No requests yet</p>
        <p className="mt-1 text-xs text-ink-soft">
          When someone asks for this item, you&apos;ll pick who to reserve it for.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p role="alert" className="rounded-xl border-2 border-danger/25 bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {inquiries.map((inquiry) => {
          const isLocked = inquiry.status === "locked";
          const isClosed = inquiry.status === "closed";
          const isExpanded = expanded === inquiry.id;

          return (
            <li
              key={inquiry.id}
              className={cn(
                "rounded-card border-2 bg-paper-raised p-4 transition-colors",
                isLocked ? "border-primary/40 bg-primary-soft/40" : "border-ink/10",
              )}
            >
              <div className="flex items-start gap-3">
                <Avatar
                  name={inquiry.buyer?.full_name}
                  src={inquiry.buyer?.avatar_url}
                  className="size-9"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">
                      {inquiry.buyer?.full_name ?? "Student"}
                    </p>
                    {isLocked ? (
                      <Badge tone="primary">
                        <Lock /> Reserved for them
                      </Badge>
                    ) : null}
                    {isClosed ? (
                      <Badge tone="neutral">
                        {inquiry.closed_reason
                          ? CLOSE_REASON_LABELS[inquiry.closed_reason]
                          : "Closed"}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-faint">
                    {inquiry.message_count}{" "}
                    {inquiry.message_count === 1 ? "message" : "messages"}
                  </p>
                </div>
              </div>

              {inquiry.last_message ? (
                <div className="mt-3 rounded-xl border border-ink/8 bg-paper px-3 py-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                    Latest
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">
                    {inquiry.last_message.body}
                  </p>
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/threads/${inquiry.id}`}>
                    <MessageSquare />
                    Open chat
                  </Link>
                </Button>

                {!isLocked && !isClosed ? (
                  <Button
                    size="sm"
                    disabled={isPending || listingStatus !== "active"}
                    onClick={() => run(() => lockInquiry(inquiry.id))}
                  >
                    <Lock />
                    Reserve for this student
                  </Button>
                ) : null}

                {isLocked ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => run(() => unlockInquiry(inquiry.id))}
                  >
                    <LockOpen />
                    Release
                  </Button>
                ) : null}

                {!isClosed ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => run(() => closeInquiry(inquiry.id, "declined"))}
                  >
                    <X />
                    Decline
                  </Button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setExpanded(isExpanded ? null : inquiry.id)}
                  aria-expanded={isExpanded}
                  className="ml-auto text-xs font-semibold text-ink-soft hover:text-primary hover:underline"
                >
                  {isExpanded ? "Hide" : "Details"}
                </button>
              </div>

              {isExpanded ? (
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-ink/8 pt-3 text-xs">
                  <div>
                    <dt className="font-semibold text-ink-faint">Requested</dt>
                    <dd className="text-ink-soft">{formatShortDate(inquiry.created_at)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-ink-faint">Listing price</dt>
                    <dd className="text-ink-soft">
                      {formatPrice(
                        inquiry.listing?.price_cents ?? 0,
                        inquiry.listing?.price_mode ?? "fixed",
                      )}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
