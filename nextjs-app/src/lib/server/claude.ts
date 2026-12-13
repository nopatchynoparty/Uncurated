import Anthropic from "@anthropic-ai/sdk";
import { MAX_BOOKS, RATINGS, type RatedBook } from "../books";

// Sonnet for the taste profile and shelf scan, Haiku for quick single-book swaps.
export const RECS_MODEL = "claude-sonnet-5-5";
export const SCAN_MODEL = "claude-sonnet-5-5";
export const REPLACE_MODEL = "claude-haiku-5-5";

const AFFILIATE_TAG = "uncuratedapp-20";

let client: Anthropic | null = null;

export function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  // The SDK retries 429/5xx itself; keep it to one retry so users aren't left waiting.
  client ??= new Anthropic({ maxRetries: 1, timeout: 50_000 });
  return client;
}

export function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export const AI_UNAVAILABLE = "Something went wrong reaching the AI. Please try again.";

/** Validates the book list a client sent. Returns an error message, or the cleaned list. */
export function readBooks(raw: unknown): RatedBook[] | string {
  if (!Array.isArray(raw) || raw.length === 0) return "Please add at least one book.";
  if (raw.length > MAX_BOOKS) return `Please send at most ${MAX_BOOKS} books.`;
  const books: RatedBook[] = [];
  for (const b of raw) {
    const name = typeof b?.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 200) return "Each book title must be 1-200 characters.";
    const rating = RATINGS.includes(b.rating) ? b.rating : "unrated";
    books.push({ name, rating });
  }
  return books;
}

export function formatBookList(books: RatedBook[]): string {
  // JSON-encode titles so a title can't break out of its line in the prompt.
  return books.map((b) => `- ${JSON.stringify(b.name)} (${b.rating})`).join("\n");
}

export const RATING_KEY = `Rating key:
- loved: they adored it
- liked: they enjoyed it
- meh: it didn't connect with them
- abandoned: they couldn't finish it
- hated: they finished it but strongly disliked it
- unrated: no opinion given`;

export function amazonLink(title: string, author: string): string {
  const url = new URL("https://www.amazon.co.uk/s");
  url.searchParams.set("k", `${title} ${author}`.trim());
  url.searchParams.set("i", "stripbooks");
  url.searchParams.set("tag", AFFILIATE_TAG);
  return url.toString();
}

export function clampScore(n: unknown): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(99, Math.max(60, v)) : 75;
}

/** Normalises a title for duplicate checks: lowercase, no leading article, subtitle or punctuation. */
export function normaliseTitle(title: string): string {
  return title
    .toLowerCase()
    .split(/[:—–(]/)[0]
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
