/**
 * Search-term normalization.
 *
 * Kept in its own module (not `server-only`) so it can be unit-tested and
 * reused from either side of the client/server boundary.
 */

import { LIMITS } from "@/lib/constants";

/**
 * Normalizes a search term for use in a PostgREST `ilike` filter.
 *
 * PostgREST's filter grammar treats commas, parentheses and quotes as
 * structure. A term containing them would rewrite the filter rather than
 * search for it. LIKE wildcards (`%`, `_`) are stripped so a user cannot
 * turn a search into a full table scan. The length is capped to bound the
 * cost of the query.
 *
 * Returns "" when nothing searchable remains.
 */
export function sanitizeSearchTerm(input: string): string {
  return input
    .trim()
    .slice(0, LIMITS.searchQuery)
    .replace(/[%_\\,()":]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
