import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox, MessageSquare, Lock, CheckCircle2, XCircle } from "lucide-react";
import { getBuyerInquiries, getSellerInquiries } from "@/lib/data/inquiries";
import { getUser } from "@/lib/supabase/auth";
import { formatPrice } from "@/lib/domain";
import { CLOSE_REASON_LABELS } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { InquiryWithListing } from "@/lib/types";

export const metadata: Metadata = {
  title: "My requests",
  description: "Conversations about items you requested or are selling.",
};

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=%2Finbox");

  const [buyerInquiries, sellerInquiries] = await Promise.all([
    getBuyerInquiries(user.id),
    getSellerInquiries(user.id),
  ]);

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold text-ink">Your conversations</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Everything you&apos;ve asked about, and everything asked about your items.
        </p>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section aria-labelledby="buying-heading">
            <h2 id="buying-heading" className="font-display text-xl font-bold text-ink">
              Items you requested
            </h2>
            <div className="mt-3">
              {buyerInquiries.length === 0 ? (
                <EmptyPanel
                  icon={<Inbox className="size-7" />}
                  title="No requests yet"
                  body="When you find something interesting, tap “I want this item” and it'll show up here."
                  action={
                    <Button asChild size="sm">
                      <Link href="/">Browse items</Link>
                    </Button>
                  }
                />
              ) : (
                <InquiryCards inquiries={buyerInquiries} perspective="buyer" />
              )}
            </div>
          </section>

          <section aria-labelledby="selling-heading">
            <h2 id="selling-heading" className="font-display text-xl font-bold text-ink">
              Requests on your items
            </h2>
            <div className="mt-3">
              {sellerInquiries.length === 0 ? (
                <EmptyPanel
                  icon={<MessageSquare className="size-7" />}
                  title="No one has asked yet"
                  body="Post an item and interested students will show up here."
                  action={
                    <Button asChild size="sm">
                      <Link href="/items/new">Post an item</Link>
                    </Button>
                  }
                />
              ) : (
                <InquiryCards inquiries={sellerInquiries} perspective="seller" />
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function InquiryCards({
  inquiries,
  perspective,
}: {
  inquiries: InquiryWithListing[];
  perspective: "buyer" | "seller";
}) {
  return (
    <ul className="flex flex-col gap-3">
      {inquiries.map((inquiry) => {
        const other = perspective === "buyer" ? inquiry.seller : inquiry.buyer;

        return (
          <li key={inquiry.id}>
            <Link
              href={`/threads/${inquiry.id}`}
              className="flex items-start gap-3 rounded-card border-2 border-ink/10 bg-paper-raised p-4 shadow-pop transition-transform hover:-translate-y-0.5 hover:shadow-pop-lg"
            >
              <Avatar name={other?.full_name} src={other?.avatar_url} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-ink">{inquiry.listing?.title ?? "Item"}</p>
                  <StatusBadge status={inquiry.status} reason={inquiry.closed_reason} />
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {perspective === "buyer" ? "Seller" : "Buyer"}:{" "}
                  {other?.full_name ?? "Student"}
                  {inquiry.listing
                    ? ` · ${formatPrice(inquiry.listing.price_cents, inquiry.listing.price_mode)}`
                    : ""}
                </p>
                {inquiry.last_message ? (
                  <p className="mt-2 line-clamp-2 rounded-lg border border-ink/8 bg-paper px-2.5 py-1.5 text-xs text-ink-soft">
                    {inquiry.last_message.body}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-ink-faint">No messages yet</p>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function StatusBadge({
  status,
  reason,
}: {
  status: InquiryWithListing["status"];
  reason: InquiryWithListing["closed_reason"];
}) {
  if (status === "locked") {
    return (
      <Badge tone="primary">
        <Lock /> Reserved
      </Badge>
    );
  }
  if (status === "closed") {
    return (
      <Badge tone="neutral">
        {reason === "sold" ? <CheckCircle2 /> : <XCircle />}
        {reason ? CLOSE_REASON_LABELS[reason] : "Closed"}
      </Badge>
    );
  }
  return <Badge tone="warning">Waiting for seller</Badge>;
}

function EmptyPanel({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-5 py-8 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-lilac-tint text-ink-faint">
        {icon}
      </div>
      <p className="mt-3 font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs text-ink-soft">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
