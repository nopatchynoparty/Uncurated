import { Resend } from "resend";
import { ARCHETYPES, type Archetype } from "../../../lib/books";
import { amazonLink, clampScore, errorResponse } from "../../../lib/server/claude";
import { checkLimits, tooManyRequests } from "../../../lib/rate-limit";

interface EmailRec {
  title: string;
  author: string;
  match_score: number;
  why: string;
  vibe: string;
  cover_url?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DARK = {
  bodyBg: "#0F0F0F", surface: "#1A1A1A", border: "#2A2A2A",
  text: "#F5F5F5", textMuted: "#9A9A9A", textFaint: "#6A6A6A", accent: "#F5A623",
};
const LIGHT = {
  bodyBg: "#F5F5F2", surface: "#FFFFFF", border: "#E0E0D8",
  text: "#111111", textMuted: "#5C5C5C", textFaint: "#7A7A7A", accent: "#A35F00",
};
type Colors = typeof DARK;

const SANS = "'DM Sans', Arial, Helvetica, sans-serif";
const SERIF = "'DM Serif Display', Georgia, 'Times New Roman', serif";

function esc(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function safeCover(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "covers.openlibrary.org" ? u.toString() : null;
  } catch {
    return null;
  }
}

function recCard(rec: EmailRec, c: Colors): string {
  const cover = safeCover(rec.cover_url);
  // Rebuilt on the server rather than trusting a link sent by the browser.
  const link = amazonLink(rec.title, rec.author);
  return `
  <tr><td style="padding-bottom:16px;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${c.surface};border-radius:10px;border:1px solid ${c.border};">
      <tr>
        ${cover ? `<td style="padding:24px 0 24px 24px;vertical-align:top;width:72px;"><img src="${esc(cover)}" width="72" alt="" style="display:block;width:72px;border-radius:4px;"></td>` : ""}
        <td style="padding:24px;vertical-align:top;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
            <td style="vertical-align:top;padding-right:12px;">
              <p style="font-family:${SERIF};font-size:20px;color:${c.text};margin:0 0 4px;line-height:1.3;">${esc(rec.title)}</p>
              <p style="font-family:${SANS};color:${c.textMuted};font-size:14px;margin:0;">${esc(rec.author)}</p>
            </td>
            <td style="text-align:right;vertical-align:top;white-space:nowrap;width:56px;">
              <p style="font-family:${SANS};color:${c.accent};font-size:22px;font-weight:700;margin:0;line-height:1;">${clampScore(rec.match_score)}%</p>
              <p style="font-family:${SANS};color:${c.textFaint};font-size:10px;margin:2px 0 0;text-transform:uppercase;letter-spacing:1.5px;">match</p>
            </td>
          </tr></table>
          <p style="font-family:${SANS};margin:12px 0 0;color:${c.accent};font-size:12px;font-weight:600;">${esc(rec.vibe)}</p>
          <p style="font-family:${SANS};color:${c.textMuted};font-size:14px;line-height:1.7;margin:8px 0 0;">${esc(rec.why)}</p>
          <p style="margin:14px 0 0;"><a href="${esc(link)}" target="_blank" rel="noopener noreferrer" style="font-family:${SANS};color:${c.accent};font-size:14px;font-weight:600;text-decoration:none;">Find this book &rarr;</a></p>
        </td>
      </tr>
    </table>
  </td></tr>`;
}

function buildEmailHtml(
  profile: string, recs: EmailRec[], scheme: "light" | "dark", archetype?: Archetype, secondary?: Archetype,
): string {
  const c = scheme === "light" ? LIGHT : DARK;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>Your Uncurated book recommendations</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&family=DM+Serif+Display&display=swap');
    @media screen and (max-width: 600px) { .container { width: 100% !important; } .pad { padding-left: 16px !important; padding-right: 16px !important; } }
  </style>
</head>
<body style="background-color:${c.bodyBg};margin:0;padding:0;font-family:${SANS};">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${c.bodyBg};">
    <tr><td align="center" class="pad" style="padding:48px 24px 56px;">
      <table role="presentation" class="container" cellpadding="0" cellspacing="0" width="560" style="max-width:560px;width:100%;">
        <tr><td style="text-align:center;padding-bottom:40px;">
          <h1 style="font-family:${SERIF};font-size:36px;font-weight:400;color:${c.text};margin:0 0 8px;">
            <span style="text-decoration:line-through;text-decoration-color:${c.accent};color:${c.textMuted};">Un</span>curated
          </h1>
          <p style="font-family:${SANS};color:${c.textMuted};font-size:14px;margin:0;">No algorithms. No sponsors. Just honest recommendations.</p>
        </td></tr>
        ${archetype ? `
        <tr><td style="text-align:center;padding-bottom:28px;">
          <p style="font-size:32px;margin:0 0 8px;line-height:1;">${ARCHETYPES[archetype]}</p>
          <h2 style="font-family:${SERIF};font-size:30px;font-weight:400;color:${c.text};margin:0 0 6px;">${esc(archetype)}</h2>
          ${secondary ? `<p style="font-family:${SANS};font-size:14px;color:${c.textMuted};margin:0;">with a streak of ${esc(secondary)}</p>` : ""}
        </td></tr>` : ""}
        <tr><td style="padding-bottom:32px;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${c.surface};border-radius:10px;border:1px solid ${c.border};">
            <tr><td style="padding:24px 28px;">
              <p style="font-family:${SANS};color:${c.accent};font-size:11px;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px;font-weight:600;">Your reading taste</p>
              <p style="font-family:${SANS};color:${c.text};font-size:15px;line-height:1.7;margin:0;">${esc(profile)}</p>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding-bottom:16px;">
          <h2 style="font-family:${SERIF};font-size:26px;font-weight:400;color:${c.text};margin:0;">Your picks</h2>
        </td></tr>
        ${recs.map((r) => recCard(r, c)).join("\n")}
        <tr><td style="text-align:center;padding-top:24px;">
          <p style="font-family:${SANS};color:${c.textFaint};font-size:12px;margin:0;line-height:1.7;">
            Powered by Claude &middot; No affiliate influence on recommendations &middot; <a href="https://uncurated.app" style="color:${c.textFaint};">uncurated.app</a><br>
            Book links are Amazon affiliate links. This is a one-time email; you won't hear from us again.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const isArchetype = (v: unknown): v is Archetype => typeof v === "string" && v in ARCHETYPES;
const tooLong = (v: unknown, max: number) => typeof v !== "string" || v.length > max;

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return errorResponse("Email isn't configured.", 500);

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const { taste_profile, recommendations, colorScheme, archetype, archetype_secondary } = body ?? {};

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return errorResponse("Please enter a valid email address.", 400);
  }
  // The email is built from client-supplied text, so cap its size to stop the
  // endpoint being used to send arbitrary long messages from our domain.
  if (
    tooLong(taste_profile, 1000) ||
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

  const html = buildEmailHtml(
    taste_profile,
    recommendations,
    colorScheme === "light" ? "light" : "dark",
    isArchetype(archetype) ? archetype : undefined,
    isArchetype(archetype_secondary) ? archetype_secondary : undefined,
  );

  try {
    await new Resend(apiKey).emails.send({
      from: "Uncurated <hello@uncurated.app>",
      to: email,
      subject: "Your Uncurated book recommendations",
      html,
    });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Resend send error", err);
    return errorResponse("Couldn't send the email. Please try again.", 502);
  }
}
