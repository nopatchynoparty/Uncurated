import { Resend } from "resend";
import { ARCHETYPES, type Archetype } from "../../../lib/books";
import { errorResponse } from "../../../lib/server/claude";
import { renderEmail, type EmailRec } from "../../../lib/server/email-template";
import { checkLimits, tooManyRequests } from "../../../lib/rate-limit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isArchetype = (v: unknown): v is Archetype => typeof v === "string" && v in ARCHETYPES;
const tooLong = (v: unknown, max: number) => typeof v !== "string" || v.length > max;

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return errorResponse("Email isn't configured.", 500);

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const {
    taste_profile, short_taste_profile, recommendations, colorScheme,
    archetype, archetype_secondary, archetype_tagline,
  } = body ?? {};

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return errorResponse("Please enter a valid email address.", 400);
  }
  // The email is built from client-supplied text, so cap its size to stop the
  // endpoint being used to send arbitrary long messages from our domain.
  if (
    tooLong(taste_profile, 1000) ||
    (short_taste_profile !== undefined && tooLong(short_taste_profile, 200)) ||
    (archetype_tagline !== undefined && tooLong(archetype_tagline, 100)) ||
    !Array.isArray(recommendations) || recommendations.length === 0 || recommendations.length > 10 ||
    recommendations.some((r: EmailRec) =>
      tooLong(r?.title, 200) || tooLong(r?.author, 200) || tooLong(r?.why, 600) || tooLong(r?.vibe, 100))
  ) {
    return errorResponse("Invalid recommendations.", 400);
  }

  // Per-recipient cap (on top of the per-IP limit in middleware), so one inbox
  // can't be flooded from many IPs.
  const recipient = await checkLimits(`email-to:${email.toLowerCase()}`, [{ limit: 3, window: "1 d" }]);
  if (!recipient.ok) {
    return tooManyRequests(recipient.retryAfter, "This address has already received several emails today. Please try again tomorrow.");
  }

  // Copy only the fields we use, so nothing else the browser sent ends up in the email.
  const recs: EmailRec[] = recommendations.map((r: EmailRec) => ({
    title: r.title, author: r.author, match_score: Number(r.match_score), why: r.why, vibe: r.vibe,
    year: Number.isInteger(r.year) ? r.year : undefined,
    cover_url: r.cover_url,
  }));
  const { html, text } = renderEmail({
    taste_profile,
    short_taste_profile: typeof short_taste_profile === "string" ? short_taste_profile : undefined,
    archetype: isArchetype(archetype) ? archetype : undefined,
    archetype_secondary: isArchetype(archetype_secondary) ? archetype_secondary : undefined,
    archetype_tagline: typeof archetype_tagline === "string" ? archetype_tagline : undefined,
    recommendations: recs,
  }, colorScheme === "light" ? "light" : "dark");

  try {
    // Resend reports failures in `error` rather than throwing.
    const { error } = await new Resend(apiKey).emails.send({
      from: "Uncurated <hello@uncurated.app>",
      to: email,
      subject: "Your Uncurated book recommendations",
      html,
      text,
    });
    if (error) {
      console.error("Resend send error", error);
      return errorResponse("Couldn't send the email. Please try again.", 502);
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Resend send error", err);
    return errorResponse("Couldn't send the email. Please try again.", 502);
  }
}
