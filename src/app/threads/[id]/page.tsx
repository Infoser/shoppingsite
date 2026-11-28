import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getThread } from "@/lib/data/inquiries";
import { getUser, isAdmin } from "@/lib/supabase/auth";
import { ThreadView } from "@/components/thread-view";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const thread = await getThread(id);
  if (!thread) return { title: "Conversation" };
  return { title: thread.inquiry.listing?.title ?? "Conversation" };
}

export default async function ThreadPage({ params }: { params: Params }) {
  const { id } = await params;
  const [thread, user, admin] = await Promise.all([getThread(id), getUser(), isAdmin()]);

  if (!user) redirect(`/login?next=${encodeURIComponent(`/threads/${id}`)}`);
  if (!thread) notFound();

  const { inquiry, messages } = thread;
  const isParticipant = inquiry.buyer_id === user.id || inquiry.seller_id === user.id;

  if (!isParticipant && !admin) notFound();

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link
          href={inquiry.seller_id === user.id ? `/items/${inquiry.listing_id}` : "/inbox"}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {inquiry.seller_id === user.id ? "Back to the listing" : "Back to my requests"}
        </Link>

        <h1 className="mt-4 font-display text-3xl font-extrabold text-ink">
          {inquiry.listing?.title ?? "Conversation"}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Every message is tagged by topic, so you only discuss what matters.
        </p>

        <div className="mt-6">
          <ThreadView
            inquiry={inquiry}
            initialMessages={messages}
            viewerId={user.id}
            viewerIsAdmin={admin}
          />
        </div>
      </div>
    </>
  );
}
