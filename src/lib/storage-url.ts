/**
 * Shared helpers for turning a stored object path into a public URL.
 * Safe to import from both Server and Client Components.
 */

/** Public URL for a stored listing photo. */
export function listingImageUrl(storagePath: string): string {
  if (storagePath.startsWith("demo/")) return "/demo-placeholder.svg";
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return `${base}/storage/v1/object/public/listing-images/${storagePath}`;
}
