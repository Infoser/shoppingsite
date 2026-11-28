"use client";

import { useState, useTransition } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sendMessage } from "@/lib/actions/inquiries";
import {
  LIMITS,
  MESSAGE_CATEGORIES,
  MESSAGE_CATEGORY_HINTS,
  MESSAGE_CATEGORY_LABELS,
  QUICK_REPLIES,
  type MessageCategory,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const CATEGORY_ICON: Record<MessageCategory, string> = {
  pickup: "📍",
  price: "💰",
  other: "❓",
};

export function MessageComposer({
  inquiryId,
  defaultCategory = "pickup",
  disabled = false,
  disabledReason,
  onSent,
}: {
  inquiryId: string;
  defaultCategory?: MessageCategory;
  disabled?: boolean;
  disabledReason?: string;
  onSent?: () => void;
}) {
  const [category, setCategory] = useState<MessageCategory>(defaultCategory);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const remaining = LIMITS.messageBody - body.length;
  const overLimit = remaining < 0;
  const canSend = body.trim().length > 0 && !overLimit && !disabled && !isPending;

  const submit = () => {
    if (!canSend) return;
    setError(null);

    startTransition(async () => {
      const result = await sendMessage({ inquiryId, category, body });
      if (result.ok) {
        setBody("");
        onSent?.();
      } else {
        setError(result.error);
      }
    });
  };

  if (disabled) {
    return (
      <div className="rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-4 py-5 text-center">
        <p className="text-sm font-semibold text-ink">You can&apos;t post here</p>
        <p className="mt-1 text-xs text-ink-soft">
          {disabledReason ?? "This conversation is read-only."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-card border-2 border-ink/10 bg-paper-raised p-4">
      <fieldset>
        <legend className="text-sm font-bold text-ink">What do you want to ask?</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Message category">
          {MESSAGE_CATEGORIES.map((item) => {
            const isActive = category === item;
            return (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setCategory(item)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-pill border-2 px-3 py-1.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "border-primary bg-primary text-on-primary"
                    : "border-ink/12 bg-paper text-ink-soft hover:border-ink/25 hover:text-ink",
                )}
              >
                <span aria-hidden="true">{CATEGORY_ICON[item]}</span>
                {MESSAGE_CATEGORY_LABELS[item]}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-ink-faint">{MESSAGE_CATEGORY_HINTS[category]}</p>
      </fieldset>

      <div className="mt-3">
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={`Write your ${MESSAGE_CATEGORY_LABELS[category].toLowerCase()} question…`}
          aria-label={MESSAGE_CATEGORY_LABELS[category]}
          aria-describedby={`${inquiryId}-counter`}
          aria-invalid={overLimit}
          rows={2}
          maxLength={LIMITS.messageBody + 50}
          className="resize-none"
        />

        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick replies">
          {QUICK_REPLIES[category].map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => setBody(reply)}
              className="inline-flex items-center gap-1 rounded-pill border border-ink/12 bg-paper px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary"
            >
              <Sparkles className="size-3" aria-hidden="true" />
              {reply}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex items-center gap-3">
        <p
          id={`${inquiryId}-counter`}
          className={cn(
            "text-xs font-medium",
            overLimit ? "text-danger" : remaining <= 40 ? "text-warning" : "text-ink-faint",
          )}
          aria-live="polite"
        >
          {overLimit
            ? `${Math.abs(remaining)} characters over the limit`
            : `${remaining} characters left`}
        </p>
        <Button
          type="button"
          className="ml-auto"
          onClick={submit}
          disabled={!canSend}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <Send />}
          Send
        </Button>
      </div>
    </div>
  );
}
