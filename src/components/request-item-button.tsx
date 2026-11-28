"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Hand, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestItem } from "@/lib/actions/inquiries";

export function RequestItemButton({
  listingId,
  isSignedIn,
  existingInquiryId,
  disabled = false,
}: {
  listingId: string;
  isSignedIn: boolean;
  existingInquiryId?: string | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(Boolean(existingInquiryId));

  const handleClick = () => {
    setError(null);

    if (!isSignedIn) {
      router.push(`/login?next=${encodeURIComponent(`/items/${listingId}`)}`);
      return;
    }

    startTransition(async () => {
      const result = await requestItem(listingId);
      if (result.ok) {
        setRequested(true);
        router.push(`/threads/${result.data.inquiryId}`);
      } else {
        setError(result.error);
      }
    });
  };

  if (requested) {
    return (
      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="w-full">
          <a href={existingInquiryId ? `/threads/${existingInquiryId}` : "/inbox"}>
            <Check />
            View your request
          </a>
        </Button>
        <p className="text-center text-xs text-ink-soft">
          The seller has been notified. You can keep asking about pickup, price or anything else.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={handleClick}
        disabled={disabled || isPending}
      >
        {isPending ? <Loader2 className="animate-spin" /> : <Hand />}
        I want this item
      </Button>
      {error ? (
        <p role="alert" className="text-center text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        <p className="text-center text-xs text-ink-soft">
          {isSignedIn
            ? "The seller picks who to reserve it for. No payment happens here."
            : "Sign in to send a request to the seller."}
        </p>
      )}
    </div>
  );
}
