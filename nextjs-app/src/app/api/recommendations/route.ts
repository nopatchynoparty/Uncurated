import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { ARCHETYPE_NAMES, MIN_BOOKS, type Archetype, type Recommendation, type Results } from "../../../lib/books";
import {
  AI_UNAVAILABLE, RATING_KEY, RECS_MODEL, amazonLink, clampScore, errorResponse,
  formatBookList, getClient, normaliseTitle, readBooks,
} from "../../../lib/server/claude";
import { lookupBook, plausibleYear } from "../../../lib/server/open-library";
import { signProfile, signRec } from "../../../lib/server/sign";

export const maxDuration = 60;

// We ask for one spare pick, check every pick against Open Library, and return
// the best five, preferring books we could confirm exist.
const ASK_FOR = 6;
const RETURN = 5;

const SYSTEM = `You are Uncurated: an honest, agenda-free book recommendation engine. You have no commercial affiliations and no sponsored picks. Your only goal is to understand someone's reading taste and recommend books they will genuinely love.

${RATING_KEY}

Read the list closely. What they loved and liked tells you what to find more of; what they found meh, abandoned or hated tells you what to avoid. Look past genre to what actually connects the books they loved: pacing, voice, tone, themes, the kind of protagonist, how dark or warm it is.

Recommend ${ASK_FOR} books, best match first.

Guidelines:
- Only recommend real, published books, with the author's name as it appears on the cover. Never invent a title.
- Never recommend a book already on their list, in any edition or under a different title.
- Prefer one book per author.
- Don't apply recency bias: if their taste skews classic or retro, recommend classic or retro books.
- Mix confident matches with one or two less obvious picks they are unlikely to have found on their own.
- "why" is one or two sentences addressed to the reader ("you"), naming specific books from their list.
- "vibe" is a short evocative phrase under 50 characters, e.g. "slow-burn literary fiction".
- "year" is the year the book was first published.
- "match_score" is 60-99: how sure you are they will love it.
- "taste_profile" is 2-3 honest sentences about what makes them tick as a reader, addressed to them as "you".
- "short_taste_profile" is one punchy complete sentence under 120 characters, for sharing. No ellipsis.
- "archetype" is the one reader archetype that fits best. "archetype_secondary" is a meaningful secondary lean, or "none" if they are clearly one type.
- "archetype_tagline" is a short, surprising, lowercase phrase (under 60 characters, no full stop) capturing this person's flavour of their archetype, e.g. "reads the last page first and feels no guilt".`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "taste_profile", "short_taste_profile", "archetype", "archetype_secondary",
    "archetype_tagline", "recommendations",
  ],
  properties: {
    taste_profile: { type: "string" },
    short_taste_profile: { type: "string" },
    archetype: { type: "string", enum: ARCHETYPE_NAMES },
    archetype_secondary: { type: "string", enum: [...ARCHETYPE_NAMES, "none"] },
    archetype_tagline: { type: "string" },
    recommendations: {
      type: "array",
      items: {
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
      },
    },
  },
} as const;

export async function POST(request: Request) {
  const client = getClient();
  if (!client) return errorResponse("The recommendation service isn't configured.", 500);

  const body = await request.json().catch(() => null);
  const books = readBooks(body?.items);
  if (typeof books === "string") return errorResponse(books, 400);
  if (books.length < MIN_BOOKS) return errorResponse(`Add at least ${MIN_BOOKS} books to get recommendations.`, 400);

  let message;
  try {
    message = await client.messages.parse({
      model: RECS_MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: jsonSchemaOutputFormat(SCHEMA) },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{
        role: "user",
        content: `Here are the books this person has read, with their ratings:\n\n${formatBookList(books)}`,
      }],
    });
  } catch (err) {
    console.error("Recommendations: Claude API error", err);
    return errorResponse(AI_UNAVAILABLE, 502);
  }

  const out = message.parsed_output;
  if (message.stop_reason === "refusal" || !out) {
    console.error("Recommendations: no usable output", { stop_reason: message.stop_reason });
    return errorResponse("We couldn't build recommendations from that list. Please try again.", 502);
  }

  // Drop anything already on the user's list, then check the rest on Open Library.
  const listed = new Set(books.map((b) => normaliseTitle(b.name)));
  const picks = out.recommendations.filter((r) => r.title && !listed.has(normaliseTitle(r.title)));
  const lookups = await Promise.all(picks.map((r) => lookupBook(r.title, r.author)));

  const recommendations: Recommendation[] = picks
    .map((r, i) => ({
      title: r.title,
      author: r.author,
      match_score: clampScore(r.match_score),
      why: r.why,
      vibe: r.vibe,
      link: amazonLink(r.title, r.author),
      cover_url: lookups[i].cover_url,
      year: plausibleYear(r.year) ?? lookups[i].year,
      verified: lookups[i].found,
    }))
    // Stable sort: confirmed books first, keeping Claude's order within each group.
    .sort((a, b) => Number(b.verified) - Number(a.verified))
    .slice(0, RETURN)
    .sort((a, b) => b.match_score - a.match_score)
    .map((r) => ({ ...r, sig: signRec(r) }));

  if (recommendations.length === 0) {
    return errorResponse("We couldn't find new books for that list. Please try again.", 502);
  }

  const results: Results = {
    taste_profile: out.taste_profile,
    short_taste_profile: out.short_taste_profile,
    archetype: out.archetype as Archetype,
    archetype_secondary:
      out.archetype_secondary !== "none" && out.archetype_secondary !== out.archetype
        ? (out.archetype_secondary as Archetype)
        : undefined,
    archetype_tagline: out.archetype_tagline,
    recommendations,
  };
  return Response.json({ ...results, sig: signProfile(results) });
}
