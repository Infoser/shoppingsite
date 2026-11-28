import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ListingForm } from "@/components/listing-form";
import { getUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Sell an item",
  description: "Post an item for sale on your campus marketplace.",
};

export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=%2Fitems%2Fnew");

  return (
    <>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold text-ink">Sell an item</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Good photos and an honest description get you a request faster.
        </p>

        <div className="mt-7">
          <ListingForm />
        </div>
      </div>
    </>
  );
}
