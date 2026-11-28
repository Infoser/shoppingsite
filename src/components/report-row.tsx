"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { dismissReport } from "@/lib/actions/reports";
import { CLOSE_REASON_LABELS } from "@/lib/constants";
import { formatShortDate } from "@/lib/format";
import type { ReportWithContext } from "@/lib/types";

export function ReportRow({ report }: { report: ReportWithContext }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => {
    setError(null);
    startTransition(async () => {
      const result = await dismissReport(report.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };

  return (
    <li className="rounded-card border-2 border-danger/25 bg-paper-raised p-4 shadow-pop">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={report.reporter?.full_name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">
              {report.reporter?.full_name ?? "Student"}
            </p>
            <Badge tone="danger">
              <Flag /> Reported
            </Badge>
            <span className="text-xs text-ink-faint">{formatShortDate(report.created_at)}</span>
          </div>

          <p className="mt-2 rounded-xl border border-ink/8 bg-paper px-3 py-2 text-sm text-ink">
            {report.reason}
          </p>

          {report.inquiry ? (
            <div className="mt-2 text-xs text-ink-soft">
              <p>
                <span className="font-semibold">Item:</span>{" "}
                {report.inquiry.listing?.title ?? "Unknown"}
              </p>
              <p>
                <span className="font-semibold">Buyer:</span>{" "}
                {report.inquiry.buyer?.full_name ?? "Unknown"} ·{" "}
                <span className="font-semibold">Seller:</span>{" "}
                {report.inquiry.seller?.full_name ?? "Unknown"} ·{" "}
                <span className="font-semibold">Status:</span>{" "}
                {report.inquiry.status === "closed" && report.inquiry.closed_reason
                  ? CLOSE_REASON_LABELS[report.inquiry.closed_reason]
                  : report.inquiry.status}
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-2 text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report.inquiry ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/threads/${report.inquiry_id}`}>Open thread</Link>
            </Button>
          ) : null}
          <Button size="sm" onClick={dismiss} disabled={isPending}>
            {isPending ? <Loader2 className="animate-spin" /> : <Check />}
            Dismiss
          </Button>
        </div>
      </div>
    </li>
  );
}
