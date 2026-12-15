import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import type { Recommendation } from "../../../../lib/books";
import {
  AI_UNAVAILABLE, RATING_KEY, REPLACE_MODEL, amazonLink, clampScore, errorResponse,
  formatBookList, getClient, normaliseTitle, readBooks,
} from "../../../../lib/server/claude";
import { lookupBook, plausibleYear } from "../../../../lib/server/open-library";
import { signRec } from "../../../../lib/server/sign";

export const maxDuration = 30;

const REASONS = {
  read: "They have already read it. They know this territory well, so go a little less obvious.",
  not_for_me: "It didn't appeal to them. Move away from that book's subject and tone.",
} as const;

const SYSTEM = `You are Uncurated: an honest, agenda-free book recommendation engine. You recommend exactly one book that fits the reader's taste.

${RATING_KEY}

Guidelines:
- Only recommend a real, published book, with the author's name as it appears on the cover.
- Never recommend a book from the forbidden list, in any form: ignore leading "The", "A" or "An", series prefixes, subtitles, and punctuation differences. When in doubt, pick something else.
- "why" is one or two sentences addressed to the reader ("you"), naming specific books from their list. Don't mention the previous suggestion or why it was passed on.
- "vibe" is a short evocative phrase under 50 characters.
- "year" is the year the book was first published.
- "match_score" is 60-99: how sure you are they will love it.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "author", "year", "match_score", "why", "vibe"],
  properties: {
    title: { type: "string" },
    author: { type: "string" },
    year: { type: "integer" },
    match_score: { type: "integer" },
    why: { type: "string" },
    vibe: { type: "string" },
  },
} as const;

function readTitles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((t): t is string => typeof t === "string" && t.length <= 200).slice(0, 100);
}

export async function POST(request: Request) {
  const client = getClient();
  if (!client) return errorResponse("The recommendation service isn't configured.", 500);

  const body = await request.json().catch(() => null);
  const books = readBooks(body?.items);
  if (typeof books === "string") return errorResponse(books, 400);
  const exclude = readTitles(body?.exclude);
  const reason = REASONS[body?.reason as keyof typeof REASONS];

  const forbidden = [...books.map((b) => b.name), ...exclude];
  const forbiddenSet = new Set(forbidden.map(normaliseTitle));

  const userMessage = [
    `Books this person has read, with their ratings:\n\n${formatBookList(books)}`,
    reason ? `They passed on the previous suggestion. ${reason}` : "",
    `Forbidden titles (already read or already suggested):\n${forbidden.map((t) => `- ${JSON.stringify(t)}`).join("\n")}`,
    "Recommend exactly one new book.",
  ].filter(Boolean).join("\n\n");

  // Haiku occasionally repeats a forbidden title; one retry is enough in practice.
  for (let attempt = 0; attempt < 2; attempt++) {
    let message;
    try {
      message = await client.messages.parse({
        model: REPLACE_MODEL,
        max_tokens: 4000,
        output_config: { effort: "low", format: jsonSchemaOutputFormat(SCHEMA) },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: userMessage }],
      });
    } catch (err) {
      console.error("Replace: Claude API error", err);
      return errorResponse(AI_UNAVAILABLE, 502);
    }

    const rec = message.parsed_output;
    if (message.stop_reason === "refusal" || !rec?.title) break;
    if (forbiddenSet.has(normaliseTitle(rec.title))) continue;

    const lookup = await lookupBook(rec.title, rec.author);
    const recommendation: Recommendation = {
      title: rec.title,
      author: rec.author,
      match_score: clampScore(rec.match_score),
      why: rec.why,
      vibe: rec.vibe,
      link: amazonLink(rec.title, rec.author),
      cover_url: lookup.cover_url,
      year: plausibleYear(rec.year) ?? lookup.year,
      verified: lookup.found,
    };
    return Response.json({ recommendation: { ...recommendation, sig: signRec(recommendation) } });
  }

  return errorResponse("Couldn't find another book just now. Please try again.", 502);
}
