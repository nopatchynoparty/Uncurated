import { Resend } from "resend";
import type { Recommendation } from "../../../lib/books";
import { errorResponse } from "../../../lib/server/claude";
import { renderEmail } from "../../../lib/server/email-template";
import { verifyProfile, verifyRec } from "../../../lib/server/sign";
import { checkLimits, tooManyRequests } from "../../../lib/rate-limit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const tooLong = (v: unknown, max: number) => typeof v !== "string" || v.length > max;

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return errorResponse("Email isn't configured.", 500);

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const {
    taste_profile, short_taste_profile, recommendations, colorScheme,
    archetype, archetype_secondary, archetype_tagline, sig,
  } = body ?? {};

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return errorResponse("Please enter a valid email address.", 400);
  }
  if (
    tooLong(taste_profile, 1000) ||
    (short_taste_profile !== undefined && tooLong(short_taste_profile, 200)) ||
    (archetype_tagline !== undefined && tooLong(archetype_tagline, 100)) ||
    !Array.isArray(recommendations) || recommendations.length === 0 || recommendations.length > 10 ||
    recommendations.some((r: Recommendation) =>
      tooLong(r?.title, 200) || tooLong(r?.author, 200) || tooLong(r?.why, 1000) || tooLong(r?.vibe, 100))
  ) {
    return errorResponse("Invalid recommendations.", 400);
  }

  // Only email text our own server generated. Otherwise anyone could use this
  // route to send their own message from our domain.
  const profile = { taste_profile, short_taste_profile, archetype, archetype_secondary, archetype_tagline };
  if (!verifyProfile(profile, sig) || !recommendations.every((r: Recommendation) => verifyRec(r, r.sig))) {
    return errorResponse("These picks are out of date. Refresh your picks, then try emailing them again.", 400);
  }

  // Per-recipient cap (on top of the per-IP limit in middleware), so one inbox
  // can't be flooded from many IPs.
  const recipient = await checkLimits(`email-to:${email.toLowerCase()}`, [{ limit: 3, window: "1 d" }]);
  if (!recipient.ok) {
    return tooManyRequests(recipient.retryAfter, "This address has already received several emails today. Please try again tomorrow.");
  }

  const { html, text } = renderEmail({ ...profile, recommendations }, colorScheme === "light" ? "light" : "dark");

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
