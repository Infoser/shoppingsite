import Link from "next/link";
import { PackagePlus, ShieldCheck } from "lucide-react";
import { SELL_POLICY } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t-2 border-ink/8 bg-paper-raised">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-extrabold text-ink">
            Bit<span className="text-primary">Mart</span>
          </p>
          <p className="mt-2 max-w-sm text-sm text-ink-soft">
            Your campus marketplace. Post what you no longer need, find what you do, and settle
            up on campus.
          </p>
          <p className="mt-4 flex items-start gap-2 rounded-xl border-2 border-accent/25 bg-accent-soft px-3 py-2 text-xs font-medium text-on-accent">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            {SELL_POLICY}
          </p>
        </div>

        <nav aria-label="Footer">
          <h2 className="text-sm font-bold text-ink">Explore</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink-soft">
            <li>
              <Link href="/" className="hover:text-primary hover:underline">
                Browse items
              </Link>
            </li>
            <li>
              <Link href="/items/new" className="hover:text-primary hover:underline">
                Sell an item
              </Link>
            </li>
            <li>
              <Link href="/inbox" className="hover:text-primary hover:underline">
                My requests
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-bold text-ink">How it works</h2>
          <ol className="mt-3 flex flex-col gap-2 text-sm text-ink-soft">
            <li className="flex gap-2">
              <span className="font-bold text-primary">1.</span> Post your item with photos.
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-primary">2.</span> Interested students ask about it.
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-primary">3.</span> You lock the item to one buyer.
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-primary">4.</span> Meet, pay offline, mark it sold.
            </li>
          </ol>
        </div>
      </div>

      <div className="border-t border-ink/8 px-4 py-4 text-center text-xs text-ink-faint sm:px-6">
        <p className="inline-flex items-center gap-1.5">
          <PackagePlus className="size-3.5" />
          BitMart — built for students. No online payments, ever.
        </p>
      </div>
    </footer>
  );
}
