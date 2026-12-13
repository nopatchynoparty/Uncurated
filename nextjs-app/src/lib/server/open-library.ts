// Looks recommended books up on Open Library, to confirm they exist and to get a cover.

export interface BookLookup {
  found: boolean;
  cover_url?: string;
  year?: number;
}

interface SearchDoc {
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
}

import { normaliseTitle } from "./claude";

const HEADERS = { "User-Agent": "Uncurated/1.0 (https://uncurated.app)" };

export async function lookupBook(title: string, author: string): Promise<BookLookup> {
  const url = new URL("https://openlibrary.org/search.json");
  url.searchParams.set("title", title);
  if (author) url.searchParams.set("author", author);
  url.searchParams.set("limit", "5");
  url.searchParams.set("fields", "title,author_name,cover_i,first_publish_year");

  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!res.ok) return { found: false };
    const data = (await res.json()) as { docs?: SearchDoc[] };
    const docs = data.docs ?? [];
    if (docs.length === 0) return { found: false };
    // Search also returns near misses (e.g. "Mr. Bridge" for "Mrs. Bridge"),
    // so only count docs whose title matches.
    const want = normaliseTitle(title);
    const matches = docs.filter((d) => d.title && normaliseTitle(d.title) === want);
    if (matches.length === 0) return { found: false };
    const doc = matches.find((d) => d.cover_i) ?? matches[0];
    return {
      found: true,
      cover_url: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined,
      year: plausibleYear(doc.first_publish_year),
    };
  } catch {
    // Open Library is slow or down: treat as unknown rather than failing the request.
    return { found: false };
  }
}

/** Years outside print history are bad data, not facts. */
export function plausibleYear(y: unknown): number | undefined {
  return typeof y === "number" && Number.isInteger(y) && y >= 1450 && y <= new Date().getFullYear() ? y : undefined;
}
