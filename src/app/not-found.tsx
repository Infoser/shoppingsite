import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <PackageOpen className="size-12 text-ink-faint" />
      <h1 className="mt-5 font-display text-4xl font-extrabold text-ink">Nothing here</h1>
      <p className="mt-2 text-ink-soft">
        This page or item doesn&apos;t exist — it may have been removed by its owner.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Browse items</Link>
      </Button>
    </div>
  );
}
