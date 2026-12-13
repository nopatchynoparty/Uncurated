import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { AI_UNAVAILABLE, SCAN_MODEL, errorResponse, getClient } from "../../../lib/server/claude";

export const maxDuration = 60;

// Vercel caps request bodies at 4.5 MB; the browser resizes photos well under this.
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type ImageType = (typeof TYPES)[number];

const SYSTEM = `You read book spines in a photo of a bookshelf. List every book whose title you can read, with its author if visible (otherwise an empty string).
- "confidence" is "high" when the spine is clearly readable, "medium" when you had to infer part of it.
- "unreadable_count" is how many spines you can see but can't read at all.
- Ignore anything that isn't a book (DVDs, ornaments, boxes).`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["books", "unreadable_count"],
  properties: {
    books: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "author", "confidence"],
        properties: {
          title: { type: "string" },
          author: { type: "string" },
          confidence: { type: "string", enum: ["high", "medium"] },
        },
      },
    },
    unreadable_count: { type: "integer" },
  },
} as const;

export async function POST(request: Request) {
  const client = getClient();
  if (!client) return errorResponse("The scanner isn't configured.", 500);

  const form = await request.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File)) return errorResponse("No photo was received. Please try again.", 400);
  if (!TYPES.includes(file.type as ImageType)) {
    return errorResponse("Please use a JPEG, PNG or WebP photo.", 400);
  }
  if (file.size > MAX_BYTES) return errorResponse("That photo is too large. Please try a smaller one.", 400);

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");

  let message;
  try {
    message = await client.messages.parse({
      model: SCAN_MODEL,
      max_tokens: 8000,
      output_config: { effort: "low", format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: file.type as ImageType, data } },
          { type: "text", text: "List the books on this shelf." },
        ],
      }],
    });
  } catch (err) {
    console.error("Shelf scan: Claude API error", err);
    return errorResponse(AI_UNAVAILABLE, 502);
  }

  const out = message.parsed_output;
  if (message.stop_reason === "refusal" || !out) {
    return errorResponse("We couldn't read that photo. Please try a clearer one.", 502);
  }

  const books = out.books
    .filter((b) => b.title.trim())
    .map((b) => ({
      title: b.title.trim().slice(0, 200),
      author: b.author.trim().slice(0, 200),
      confidence: b.confidence,
    }));

  return Response.json({ books, unreadable_count: Math.max(0, Math.round(out.unreadable_count)) });
}
