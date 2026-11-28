import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/supabase/auth";
import { ReportRow } from "@/components/report-row";
import type { ReportWithContext } from "@/lib/types";

export const metadata: Metadata = {
  title: "Reported conversations",
  description: "Moderation queue for BitMart.",
};

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const admin = await isAdmin();
  if (!admin) redirect("/");

  const supabase = await createClient();
  const { data } = await supabase
    .from("reports")
    .select(
      "*, inquiry:inquiries(*, listing:listings!inquiries_listing_id_fkey(id, title, status, price_cents, price_mode), buyer:public_profiles!inquiries_buyer_id_fkey(id, full_name, avatar_url), seller:public_profiles!inquiries_seller_id_fkey(id, full_name, avatar_url)), reporter:public_profiles!reports_reporter_id_fkey(id, full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const reports = (data ?? []) as unknown as ReportWithContext[];

  return (
    <>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <h1 className="flex items-center gap-2 font-display text-3xl font-extrabold text-ink">
          <ShieldCheck className="size-7 text-primary" />
          Reported conversations
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Dismiss anything harmless, or open the thread to look closer.
        </p>

        {reports.length === 0 ? (
          <div className="mt-8 rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-6 py-14 text-center">
            <ShieldCheck className="mx-auto size-10 text-success" />
            <h2 className="mt-4 font-display text-xl font-bold text-ink">Nothing to review</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
              No conversations have been reported. That&apos;s a good sign.
            </p>
          </div>
        ) : (
          <ul className="mt-8 flex flex-col gap-3">
            {reports.map((report) => (
              <ReportRow key={report.id} report={report} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
