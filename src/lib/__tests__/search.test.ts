import { describe, expect, it } from "vitest";
import { sanitizeSearchTerm } from "@/lib/search";
import { LIMITS } from "@/lib/constants";

describe("sanitizeSearchTerm", () => {
  it("keeps an ordinary term intact", () => {
    expect(sanitizeSearchTerm("study table")).toBe("study table");
  });

  it("trims surrounding whitespace", () => {
    expect(sanitizeSearchTerm("  laptop  ")).toBe("laptop");
  });

  it("collapses internal whitespace", () => {
    expect(sanitizeSearchTerm("study    table")).toBe("study table");
  });

  it("strips PostgREST filter-structure characters", () => {
    // A comma or parenthesis would otherwise rewrite the `or` filter.
    expect(sanitizeSearchTerm("table,description.ilike.%secret%")).not.toContain(",");
    expect(sanitizeSearchTerm("table)")).not.toContain(")");
    expect(sanitizeSearchTerm('table"')).not.toContain('"');
  });

  it("strips LIKE wildcards so a search cannot match everything", () => {
    expect(sanitizeSearchTerm("%")).toBe("");
    expect(sanitizeSearchTerm("%%%")).toBe("");
    expect(sanitizeSearchTerm("a_b")).toBe("a b");
  });

  it("caps the term length", () => {
    const result = sanitizeSearchTerm("x".repeat(LIMITS.searchQuery + 50));
    expect(result.length).toBeLessThanOrEqual(LIMITS.searchQuery);
  });

  it("returns an empty string when nothing searchable remains", () => {
    expect(sanitizeSearchTerm("   ")).toBe("");
    expect(sanitizeSearchTerm("///")).toBe("///");
  });

  it("never contains a character that could break out of an ilike value", () => {
    const hostile = `a%' OR 1=1 --,())"\\`;
    const result = sanitizeSearchTerm(hostile);
    expect(result).not.toMatch(/[%_\\,()":]/);
  });
});
