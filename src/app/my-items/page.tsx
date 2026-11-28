import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PackagePlus, Tag } from "lucide-react";
import { getSellerListings } from "@/lib/data/listings";
import { getUser } from "@/lib/supabase/auth";
import { MyItemRow } from "@/components/my-item-row";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "My items",
  description: "Manage the items you've posted and the requests on them.",
};

export const dynamic = "force-dynamic";

export default async function MyItemsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=%2Fmy-items");

  const listings = await getSellerListings(user.id);

  const active = listings.filter((listing) => listing.status === "active");
  const reserved = listings.filter((listing) => listing.status === "locked");
  const closed = listings.filter(
    (listing) => listing.status === "sold" || listing.status === "hidden",
  );

  return (
    <>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-ink">My items</h1>
            <p className="mt-1 text-sm text-ink-soft">
              Reserve an item for a buyer, and mark it sold after you meet up.
            </p>
          </div>
          <Button asChild>
            <Link href="/items/new">
              <PackagePlus />
              Sell an item
            </Link>
          </Button>
        </div>

        {listings.length === 0 ? (
          <div className="mt-8 rounded-card border-2 border-dashed border-ink/15 bg-paper-raised px-6 py-14 text-center">
            <Tag className="mx-auto size-10 text-ink-faint" />
            <h2 className="mt-4 font-display text-xl font-bold text-ink">Nothing posted yet</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
              Post something you no longer need and let campus know.
            </p>
            <Button asChild className="mt-5">
              <Link href="/items/new">
                <PackagePlus />
                Post your first item
              </Link>
            </Button>
          </div>
        ) : (
          <div className="mt-8 flex flex-col gap-8">
            <ItemGroup title="Active" listings={active} emptyText="No items are listed right now." />
            <ItemGroup
              title="Reserved"
              listings={reserved}
              emptyText="No items are reserved right now."
            />
            <ItemGroup title="Closed" listings={closed} emptyText="No sold or removed items yet." />
          </div>
        )}
      </div>
    </>
  );
}

function ItemGroup({
  title,
  listings,
  emptyText,
}: {
  title: string;
  listings: Parameters<typeof MyItemRow>[0]["listing"][];
  emptyText: string;
}) {
  if (listings.length === 0) {
    return (
      <section>
        <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
        <p className="mt-2 text-sm text-ink-faint">{emptyText}</p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="font-display text-xl font-bold text-ink">
        {title}{" "}
        <span className="text-base font-semibold text-ink-faint">({listings.length})</span>
      </h2>
      <ul className="mt-3 flex flex-col gap-3">
        {listings.map((listing) => (
          <MyItemRow key={listing.id} listing={listing} />
        ))}
      </ul>
    </section>
  );
}
