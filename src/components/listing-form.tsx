"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert } from "@/components/ui/feedback";
import { createListing } from "@/lib/actions/listings";
import {
  ACCEPTED_IMAGE_TYPES,
  ITEM_CONDITIONS,
  LIMITS,
  LISTING_CATEGORIES,
  MAX_IMAGE_BYTES,
  PRICE_MODES,
  PRICE_MODE_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

type Preview = { id: string; file: File; url: string };

export function ListingForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [priceMode, setPriceMode] = useState<"fixed" | "free" | "negotiable">("fixed");

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);

    const incoming = Array.from(files);
    if (previews.length + incoming.length > LIMITS.maxImages) {
      setError(`You can add up to ${LIMITS.maxImages} photos.`);
      return;
    }

    for (const file of incoming) {
      if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
        setError("Use a JPEG, PNG, WebP or AVIF image.");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError("Each photo must be 5 MB or smaller.");
        return;
      }
    }

    setPreviews((current) => [
      ...current,
      ...incoming.map((file) => ({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
      })),
    ]);
  };

  const removeFile = (id: string) => {
    setPreviews((current) => {
      const target = current.find((preview) => preview.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((preview) => preview.id !== id);
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const formData = new FormData(event.currentTarget);
    const priceValue = formData.get("price")?.toString() ?? "0";

    const input = {
      title: formData.get("title")?.toString() ?? "",
      description: formData.get("description")?.toString() ?? "",
      category: formData.get("category")?.toString() ?? "",
      condition: formData.get("condition")?.toString() ?? "",
      priceMode,
      priceCents: priceMode === "free" ? 0 : Math.round(Number(priceValue || "0") * 100),
      pickupArea: formData.get("pickupArea")?.toString() ?? "",
    };

    startTransition(async () => {
      const result = await createListing(input);

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      // Photos are uploaded after the listing exists so the storage path can
      // be scoped to the listing.
      if (previews.length > 0) {
        const form = new FormData();
        previews.forEach((preview) => form.append("files", preview.file));
        const { uploadListingImages } = await import("@/lib/actions/images");
        const uploadResult = await uploadListingImages(result.data.id, form.getAll("files") as File[]);
        if (!uploadResult.ok) {
          setError(`${result.data.id ? "Listing saved, but " : ""}${uploadResult.error}`);
        }
      }

      router.push(`/items/${result.data.id}`);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      {error ? (
        <Alert tone="danger" title="Couldn't publish your listing">
          {error}
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-5 rounded-card border-2 border-ink/10 bg-paper-raised p-5">
        <legend className="px-1 font-display text-lg font-bold text-ink">The basics</legend>

        <Field label="Title" htmlFor="title" required error={fieldErrors.title}>
          <Input
            id="title"
            name="title"
            placeholder="e.g. Study table with attached chair"
            maxLength={LIMITS.listingTitle}
            required
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? "title-error" : undefined}
          />
        </Field>

        <Field
          label="Description"
          htmlFor="description"
          required
          error={fieldErrors.description}
          hint={`What's included, any wear or damage, and why you're selling. Max ${LIMITS.listingDescription} characters.`}
        >
          <Textarea
            id="description"
            name="description"
            rows={5}
            maxLength={LIMITS.listingDescription}
            placeholder="Be specific — students decide based on this."
            required
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={
              fieldErrors.description ? "description-error" : "description-hint"
            }
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" htmlFor="category" required error={fieldErrors.category}>
            <Select name="category" required>
              <SelectTrigger id="category" aria-label="Category">
                <SelectValue placeholder="Pick a category" />
              </SelectTrigger>
              <SelectContent>
                {LISTING_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Condition" htmlFor="condition" required error={fieldErrors.condition}>
            <Select name="condition" required>
              <SelectTrigger id="condition" aria-label="Condition">
                <SelectValue placeholder="How is it?" />
              </SelectTrigger>
              <SelectContent>
                {ITEM_CONDITIONS.map((condition) => (
                  <SelectItem key={condition} value={condition}>
                    {condition}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5 rounded-card border-2 border-ink/10 bg-paper-raised p-5">
        <legend className="px-1 font-display text-lg font-bold text-ink">Price & pickup</legend>

        <Field label="Pricing" htmlFor="priceMode" required>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Pricing type">
            {PRICE_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={priceMode === mode}
                onClick={() => setPriceMode(mode)}
                className={cn(
                  "rounded-pill border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors",
                  priceMode === mode
                    ? "border-primary bg-primary text-on-primary"
                    : "border-ink/12 bg-paper text-ink-soft hover:border-ink/25",
                )}
              >
                {PRICE_MODE_LABELS[mode]}
              </button>
            ))}
          </div>
          <input type="hidden" name="priceMode" value={priceMode} />
        </Field>

        {priceMode !== "free" ? (
          <Field
            label="Price (₹)"
            htmlFor="price"
            required
            error={fieldErrors.priceCents}
            hint="Enter a whole number in rupees."
          >
            <Input
              id="price"
              name="price"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              placeholder="e.g. 2500"
              required
              aria-invalid={Boolean(fieldErrors.priceCents)}
            />
          </Field>
        ) : null}

        <Field
          label="Pickup area"
          htmlFor="pickupArea"
          required
          error={fieldErrors.pickupArea}
          hint="A landmark on campus. Keep it short — this appears on the item card."
        >
          <Input
            id="pickupArea"
            name="pickupArea"
            placeholder="e.g. Library gate, Hostel Block C"
            maxLength={LIMITS.pickupArea}
            required
            aria-invalid={Boolean(fieldErrors.pickupArea)}
          />
        </Field>

        <Alert tone="info" title="No online payments">
          BitMart never handles money. You and the buyer meet on campus and settle up directly.
        </Alert>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-card border-2 border-ink/10 bg-paper-raised p-5">
        <legend className="px-1 font-display text-lg font-bold text-ink">
          Photos (up to {LIMITS.maxImages})
        </legend>

        {previews.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {previews.map((preview, index) => (
              <li key={preview.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview.url}
                  alt={`Selected photo ${index + 1}`}
                  className="aspect-square w-full rounded-xl border-2 border-ink/12 object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeFile(preview.id)}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border-2 border-ink/10 bg-paper-raised text-danger shadow-pop"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <label
          htmlFor="photos"
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-ink/20 bg-paper px-5 py-8 text-center transition-colors hover:border-primary/50 hover:bg-primary-soft/40"
        >
          <ImagePlus className="size-8 text-ink-faint" />
          <span className="text-sm font-semibold text-ink">Add photos</span>
          <span className="text-xs text-ink-soft">
            JPEG, PNG, WebP or AVIF · up to 5 MB each
          </span>
          <input
            id="photos"
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            multiple
            className="sr-only"
            onChange={(event) => addFiles(event.target.files)}
          />
        </label>

        {previews.length >= LIMITS.maxImages ? (
          <p className="text-xs font-medium text-ink-soft">
            That&apos;s all {LIMITS.maxImages} photos. Remove one to swap it out.
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <Upload />}
          Publish listing
        </Button>
        <p className="text-xs text-ink-soft">
          You can mark it sold or remove it later from My items.
        </p>
      </div>
    </form>
  );
}
