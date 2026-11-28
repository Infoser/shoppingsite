"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LISTING_CATEGORIES } from "@/lib/constants";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;

export function CatalogControls() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const category = searchParams.get("category") ?? "all";
  const sort = searchParams.get("sort") ?? "newest";

  // Keep the input in sync when the URL changes from elsewhere (e.g. back nav).
  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  const apply = (updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || value === "all" || value === "newest") params.delete(key);
      else params.set(key, value);
    });
    const next = params.toString();
    startTransition(() => {
      router.replace(next ? `/?${next}` : "/", { scroll: false });
    });
  };

  const hasFilters = Boolean(query || (category && category !== "all") || (sort && sort !== "newest"));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") apply({ q: query });
            }}
            placeholder="Search items, books, cycles…"
            aria-label="Search listings"
            className="pl-10"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:w-auto">
          <Select value={category} onValueChange={(value) => apply({ category: value })}>
            <SelectTrigger aria-label="Filter by category" className="sm:w-48">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {LISTING_CATEGORIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={(value) => apply({ sort: value })}>
            <SelectTrigger aria-label="Sort listings" className="sm:w-44">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => apply({ q: query })}>
          Search
        </Button>
        {hasFilters ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuery("");
              startTransition(() => router.replace("/", { scroll: false }));
            }}
          >
            <X />
            Clear filters
          </Button>
        ) : null}
        <p className="ml-auto hidden items-center gap-1.5 text-xs text-ink-faint sm:flex">
          <SlidersHorizontal className="size-3.5" />
          Filters update instantly
        </p>
      </div>
    </div>
  );
}
