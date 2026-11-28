"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Flag,
  Lock,
  LockOpen,
  MessageSquare,
  Pencil,
  Radio,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/feedback";
import { MessageComposer } from "@/components/message-composer";
import { closeInquiry, lockInquiry, unlockInquiry, updateListingFromThread } from "@/lib/actions/inquiries";
import { reportThread } from "@/lib/actions/reports";
import { createClient } from "@/lib/supabase/client";
import { canPostMessage } from "@/lib/domain";
import { CLOSE_REASON_LABELS, MESSAGE_CATEGORY_LABELS, type MessageCategory } from "@/lib/constants";
import { formatTime } from "@/lib/format";
import type { InquiryWithListing, MessageWithAuthor } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORY_STYLE: Record<MessageCategory, string> = {
  pickup: "border-success/35 bg-success-soft text-success",
  price: "border-accent/35 bg-accent-soft text-on-accent",
  other: "border-primary/30 bg-primary-soft text-primary",
};

const CATEGORY_ICON: Record<MessageCategory, string> = {
  pickup: "📍",
  price: "💰",
  other: "❓",
};

export function ThreadView({
  inquiry,
  initialMessages,
  viewerId,
  viewerIsAdmin = false,
}: {
  inquiry: InquiryWithListing;
  initialMessages: MessageWithAuthor[];
  viewerId: string;
  viewerIsAdmin?: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [showUpdate, setShowUpdate] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("");

  const isSeller = inquiry.seller_id === viewerId;

  // Live updates via Supabase Realtime.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`thread:${inquiry.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `inquiry_id=eq.${inquiry.id}`,
        },
        (payload) => {
          const incoming = payload.new as MessageWithAuthor;
          setMessages((current) =>
            current.some((message) => message.id === incoming.id)
              ? current
              : [...current, { ...incoming, author: null }],
          );
          router.refresh();
        },
      )
      .subscribe((status) => setIsLive(status === "SUBSCRIBED"));

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [inquiry.id, router]);

  const run = (action: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      else router.refresh();
    });
  };

  const canPost = canPostMessage({
    inquiryStatus: inquiry.status,
    viewerId,
    buyerId: inquiry.buyer_id,
    sellerId: inquiry.seller_id,
  });

  const composerDisabledReason =
    inquiry.status === "closed"
      ? `This conversation is closed${
          inquiry.closed_reason ? ` — ${CLOSE_REASON_LABELS[inquiry.closed_reason]}` : ""
        }.`
      : isSeller
        ? "Reserve the item for a buyer to start the chat."
        : "You are not part of this conversation.";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {inquiry.status === "locked" ? (
            <Badge tone="primary">
              <Lock /> Reserved for this buyer
            </Badge>
          ) : null}
          {inquiry.status === "open" ? (
            <Badge tone="warning">
              <MessageSquare /> Waiting for the seller
            </Badge>
          ) : null}
          {inquiry.status === "closed" ? (
            <Badge tone="neutral">
              {inquiry.closed_reason
                ? CLOSE_REASON_LABELS[inquiry.closed_reason]
                : "Closed"}
            </Badge>
          ) : null}
          {isLive ? (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-success">
              <Radio className="size-3.5" aria-hidden="true" />
              Live
            </span>
          ) : null}
        </div>

        {error ? (
          <Alert tone="danger" title="Action failed">
            {error}
          </Alert>
        ) : null}

        <ol
          className="flex flex-col gap-3"
          aria-label="Messages"
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.length === 0 ? (
            <li className="rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-5 py-8 text-center">
              <p className="text-sm font-semibold text-ink">No messages yet</p>
              <p className="mt-1 text-xs text-ink-soft">
                Ask about the pickup spot, the price, or anything else.
              </p>
            </li>
          ) : null}

          {messages.map((message) => {
            const isMine = message.author_id === viewerId;
            return (
              <li
                key={message.id}
                className={cn("flex gap-2.5", isMine ? "flex-row-reverse" : "flex-row")}
              >
                {!isMine ? (
                  <Avatar
                    name={message.author?.full_name}
                    src={message.author?.avatar_url}
                    className="size-8"
                  />
                ) : null}
                <div className={cn("max-w-[85%] sm:max-w-[75%]", isMine && "text-right")}>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                    {!isMine ? (
                      <>
                        {message.author?.full_name ?? "Student"}
                        <span className="font-normal text-ink-faint">
                          {formatTime(message.created_at)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-normal text-ink-faint">
                          {formatTime(message.created_at)}
                        </span>
                        You
                      </>
                    )}
                  </p>
                  <div
                    className={cn(
                      "inline-block rounded-card border-2 px-3.5 py-2.5 text-left text-sm leading-relaxed",
                      isMine
                        ? "border-primary/30 bg-primary-soft text-ink"
                        : "border-ink/10 bg-paper-raised text-ink",
                    )}
                  >
                    <span
                      className={cn(
                        "mb-1.5 inline-flex items-center gap-1 rounded-pill border-2 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wide",
                        CATEGORY_STYLE[message.category],
                      )}
                    >
                      <span aria-hidden="true">{CATEGORY_ICON[message.category]}</span>
                      {MESSAGE_CATEGORY_LABELS[message.category]}
                    </span>
                    <p className="whitespace-pre-line break-words">{message.body}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <MessageComposer
          inquiryId={inquiry.id}
          disabled={!canPost}
          disabledReason={composerDisabledReason}
          onSent={() => router.refresh()}
        />
      </div>

      <aside className="flex flex-col gap-4">
        <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
          <h2 className="font-display text-lg font-bold text-ink">Item</h2>
          <p className="mt-1 text-sm font-semibold text-ink">
            {inquiry.listing?.title ?? "Item"}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            {inquiry.listing?.status === "sold" ? "Sold" : "Available"}
          </p>
        </div>

        <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
          <h2 className="font-display text-lg font-bold text-ink">People</h2>
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <Avatar name={inquiry.seller?.full_name} src={inquiry.seller?.avatar_url} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {inquiry.seller?.full_name ?? "Seller"}
                </p>
                <p className="text-xs text-ink-faint">Seller</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Avatar name={inquiry.buyer?.full_name} src={inquiry.buyer?.avatar_url} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {inquiry.buyer?.full_name ?? "Buyer"}
                </p>
                <p className="text-xs text-ink-faint">Buyer</p>
              </div>
            </div>
          </div>
        </div>

        {isSeller ? (
          <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
            <h2 className="font-display text-lg font-bold text-ink">Seller actions</h2>

            <div className="mt-3 flex flex-col gap-2">
              {inquiry.status === "open" ? (
                <Button
                  className="w-full"
                  disabled={isPending}
                  onClick={() => run(() => lockInquiry(inquiry.id))}
                >
                  <Lock />
                  Reserve for this buyer
                </Button>
              ) : null}

              {inquiry.status === "locked" ? (
                <>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={isPending}
                    onClick={() => run(() => unlockInquiry(inquiry.id))}
                  >
                    <LockOpen />
                    Release reservation
                  </Button>
                  <Button
                    className="w-full"
                    disabled={isPending}
                    onClick={() => run(() => closeInquiry(inquiry.id, "sold"))}
                  >
                    <CheckCircle2 />
                    Deal done — mark sold
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={isPending}
                    onClick={() => run(() => closeInquiry(inquiry.id, "deal_failed"))}
                  >
                    <XCircle />
                    Deal didn&apos;t happen
                  </Button>
                </>
              ) : null}

              {inquiry.status !== "closed" ? (
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={isPending}
                  onClick={() => run(() => closeInquiry(inquiry.id, "declined"))}
                >
                  Decline this request
                </Button>
              ) : null}
            </div>

            {inquiry.status !== "closed" ? (
              <div className="mt-4 border-t border-ink/8 pt-4">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowUpdate((value) => !value)}
                  aria-expanded={showUpdate}
                >
                  <Pencil />
                  Update price or pickup area
                </Button>
                {showUpdate ? (
                  <ListingUpdateForm
                    inquiryId={inquiry.id}
                    onDone={() => {
                      setShowUpdate(false);
                      router.refresh();
                    }}
                    onError={setError}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
          <h2 className="font-display text-lg font-bold text-ink">Something wrong?</h2>
          <p className="mt-1 text-xs text-ink-soft">
            Reports go to the site admins. Conversations are never deleted.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 w-full"
            onClick={() => setShowReport((value) => !value)}
            aria-expanded={showReport}
          >
            <Flag />
            Report this conversation
          </Button>
          {showReport ? (
            <ReportForm
              inquiryId={inquiry.id}
              reason={reportReason}
              onReasonChange={setReportReason}
              onDone={() => {
                setShowReport(false);
                setReportReason("");
                router.refresh();
              }}
              onError={setError}
            />
          ) : null}
        </div>

        {viewerIsAdmin ? (
          <p className="rounded-xl border-2 border-accent/30 bg-accent-soft px-3 py-2 text-xs text-on-accent">
            You&apos;re viewing this as an admin.
          </p>
        ) : null}
      </aside>
    </div>
  );
}

function ListingUpdateForm({
  inquiryId,
  onDone,
  onError,
}: {
  inquiryId: string;
  onDone: () => void;
  onError: (message: string) => void;
}) {
  const [price, setPrice] = useState("");
  const [pickupArea, setPickupArea] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const change: { priceCents?: number; pickupArea?: string } = {};
      if (price.trim()) change.priceCents = Math.round(Number(price) * 100);
      if (pickupArea.trim()) change.pickupArea = pickupArea.trim();

      if (Object.keys(change).length === 0) {
        onError("Enter a new price or pickup area first.");
        return;
      }

      const result = await updateListingFromThread(inquiryId, change);
      if (result.ok) onDone();
      else onError(result.error);
    });
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <Label htmlFor="thread-price" className="text-xs">
          New price (₹)
        </Label>
        <Input
          id="thread-price"
          type="number"
          min="0"
          inputMode="numeric"
          placeholder="e.g. 2500"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <Label htmlFor="thread-pickup" className="text-xs">
          New pickup area
        </Label>
        <Input
          id="thread-pickup"
          placeholder="e.g. Library gate"
          value={pickupArea}
          onChange={(event) => setPickupArea(event.target.value)}
          className="mt-1"
        />
      </div>
      <Button size="sm" onClick={submit} disabled={isPending}>
        Save update
      </Button>
    </div>
  );
}

function ReportForm({
  inquiryId,
  reason,
  onReasonChange,
  onDone,
  onError,
}: {
  inquiryId: string;
  reason: string;
  onReasonChange: (value: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
}) {
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await reportThread({ inquiryId, reason });
      if (result.ok) onDone();
      else onError(result.error);
    });
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      <Label htmlFor="report-reason" className="text-xs">
        What&apos;s wrong?
      </Label>
      <Input
        id="report-reason"
        placeholder="Briefly describe the issue"
        value={reason}
        maxLength={300}
        onChange={(event) => onReasonChange(event.target.value)}
      />
      <Button size="sm" variant="accent" onClick={submit} disabled={isPending || reason.trim().length < 5}>
        Send report
      </Button>
    </div>
  );
}
