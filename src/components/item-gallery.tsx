"use client";

import { useState } from "react";
import { ImageOff, ChevronLeft, ChevronRight } from "lucide-react";
import { listingImageUrl } from "@/lib/storage-url";
import { cn } from "@/lib/utils";
import type { ListingImage } from "@/lib/types";

export function ItemGallery({
  images,
  title,
}: {
  images: ListingImage[];
  title: string;
}) {
  const [index, setIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center gap-2 rounded-card border-2 border-dashed border-ink/15 bg-lilac-tint text-ink-faint">
        <ImageOff className="size-7" />
        <span className="text-sm font-semibold">No photos added yet</span>
      </div>
    );
  }

  const current = images[index] ?? images[0];
  const hasMultiple = images.length > 1;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card border-2 border-ink/10 bg-lilac-tint">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={listingImageUrl(current.storage_path)}
          alt={`${title} — photo ${index + 1} of ${images.length}`}
          className="size-full object-cover"
        />

        {hasMultiple ? (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => setIndex((value) => (value - 1 + images.length) % images.length)}
              className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border-2 border-ink/10 bg-paper-raised/95 text-ink shadow-pop transition-transform hover:scale-105"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => setIndex((value) => (value + 1) % images.length)}
              className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border-2 border-ink/10 bg-paper-raised/95 text-ink shadow-pop transition-transform hover:scale-105"
            >
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-pill bg-ink/75 px-2.5 py-1 text-xs font-semibold text-white">
              {index + 1} / {images.length}
            </span>
          </>
        ) : null}
      </div>

      {hasMultiple ? (
        <ul className="flex gap-2" aria-label="Photo thumbnails">
          {images.map((image, imageIndex) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setIndex(imageIndex)}
                aria-label={`Show photo ${imageIndex + 1}`}
                aria-current={imageIndex === index ? "true" : undefined}
                className={cn(
                  "size-16 overflow-hidden rounded-xl border-2 transition-colors",
                  imageIndex === index
                    ? "border-primary"
                    : "border-ink/10 hover:border-ink/25",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={listingImageUrl(image.storage_path)}
                  alt=""
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
