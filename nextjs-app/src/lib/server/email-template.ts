// The "your picks" email. Kept apart from the route so it can be rendered
// and previewed without sending anything.

import { ARCHETYPES, type Archetype } from "../books";
import { amazonLink, clampScore } from "./claude";

export interface EmailRec {
  title: string;
  author: string;
  match_score: number;
  why: string;
  vibe: string;
  year?: number;
  cover_url?: string;
}

export interface EmailData {
  taste_profile: string;
  short_taste_profile?: string;
  archetype?: Archetype;
  archetype_secondary?: Archetype;
  archetype_tagline?: string;
  recommendations: EmailRec[];
}

// Same values as the site's CSS variables in globals.css.
const DARK = {
  bg: "#111110", surface: "#1a1a19", border: "#2f2f2c", text: "#f2f1ed",
  muted: "#a8a7a0", faint: "#85847e", accentInk: "#f5a623", accent: "#f5a623", onAccent: "#1c1405",
};
const LIGHT = {
  bg: "#f5f5f2", surface: "#fdfdfb", border: "#dcdbd3", text: "#161615",
  muted: "#55544f", faint: "#6b6a64", accentInk: "#915500", accent: "#f5a623", onAccent: "#1c1405",
};
type Colors = typeof DARK;

const SANS = "'DM Sans', Arial, Helvetica, sans-serif";
const SERIF = "'DM Serif Display', Georgia, 'Times New Roman', serif";
const SITE = "https://uncurated.app";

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
  // Rebuilt here rather than trusting a link sent by the browser.
  const link = amazonLink(rec.title, rec.author);
  const byline = esc(rec.author) + (rec.year ? ` <span style="color:${c.faint};">(${rec.year})</span>` : "");
  return `
        <tr><td style="padding:0 0 14px;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${c.surface};border:1px solid ${c.border};border-radius:14px;">
            <tr>
              ${cover ? `<td width="64" style="padding:20px 0 20px 20px;vertical-align:top;width:64px;"><img src="${esc(cover)}" width="64" alt="Cover of ${esc(rec.title)}" style="display:block;width:64px;height:auto;border-radius:4px;border:0;"></td>` : ""}
              <td style="padding:20px;vertical-align:top;">
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
                  <td style="vertical-align:top;padding-right:12px;">
                    <p style="margin:0;font-family:${SERIF};font-size:21px;line-height:1.2;color:${c.text};">${esc(rec.title)}</p>
                    <p style="margin:4px 0 0;font-family:${SANS};font-size:14px;color:${c.muted};">${byline}</p>
                  </td>
                  <td width="52" style="vertical-align:top;text-align:right;white-space:nowrap;width:52px;">
                    <p style="margin:0;font-family:${SANS};font-size:21px;font-weight:700;line-height:1;color:${c.accentInk};">${clampScore(rec.match_score)}%</p>
                    <p style="margin:4px 0 0;font-family:${SANS};font-size:10px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${c.faint};">match</p>
                  </td>
                </tr></table>
                <p style="margin:12px 0 0;font-family:${SANS};font-size:14px;font-weight:600;color:${c.accentInk};">${esc(rec.vibe)}</p>
                <p style="margin:6px 0 0;font-family:${SANS};font-size:15px;line-height:1.6;color:${c.muted};">${esc(rec.why)}</p>
                <p style="margin:14px 0 0;"><a href="${esc(link)}" target="_blank" rel="noopener noreferrer" style="font-family:${SANS};font-size:15px;font-weight:600;color:${c.accentInk};text-decoration:none;">Find this book &rarr;</a></p>
              </td>
            </tr>
          </table>
        </td></tr>`;
}

function renderHtml(d: EmailData, scheme: "light" | "dark"): string {
  const c = scheme === "light" ? LIGHT : DARK;
  const preheader = d.short_taste_profile || "Five books picked for you by Uncurated.";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="${scheme}">
  <meta name="supported-color-schemes" content="${scheme}">
  <title>Your Uncurated book recommendations</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&family=DM+Serif+Display&display=swap');
    @media screen and (max-width: 600px) { .container { width: 100% !important; } .pad { padding: 28px 14px 40px !important; } }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${c.bg};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${c.bg};">${esc(preheader)}</div>
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${c.bg};">
    <tr><td align="center" class="pad" style="padding:40px 24px 56px;">
      <table role="presentation" class="container" cellpadding="0" cellspacing="0" width="580" style="width:580px;max-width:580px;">

        <tr><td style="padding:0 0 36px;">
          <a href="${SITE}" style="font-family:${SERIF};font-size:26px;color:${c.text};text-decoration:none;"><span style="color:${c.muted};text-decoration:line-through;text-decoration-color:${c.accent};text-decoration-thickness:2px;">Un</span>curated</a>
        </td></tr>

        <tr><td style="padding:0 0 36px;">
          ${d.archetype ? `
          <p style="margin:0 0 10px;font-size:34px;line-height:1;">${ARCHETYPES[d.archetype]}</p>
          <h1 style="margin:0;font-family:${SERIF};font-size:34px;font-weight:400;line-height:1.1;color:${c.text};">${esc(d.archetype)}</h1>
          ${d.archetype_secondary ? `<p style="margin:6px 0 0;font-family:${SANS};font-size:15px;color:${c.muted};">with a streak of ${esc(d.archetype_secondary)}</p>` : ""}
          ${d.archetype_tagline ? `<p style="margin:14px 0 0;font-family:${SERIF};font-style:italic;font-size:20px;line-height:1.3;color:${c.accentInk};">${esc(d.archetype_tagline)}</p>` : ""}`
          : `<h1 style="margin:0;font-family:${SERIF};font-size:34px;font-weight:400;line-height:1.1;color:${c.text};">Your reading taste</h1>`}
          <p style="margin:16px 0 0;font-family:${SANS};font-size:16px;line-height:1.65;color:${c.muted};">${esc(d.taste_profile)}</p>
        </td></tr>

        <tr><td style="padding:0 0 16px;">
          <h2 style="margin:0;font-family:${SERIF};font-size:27px;font-weight:400;color:${c.text};">Your picks</h2>
        </td></tr>
        ${d.recommendations.map((r) => recCard(r, c)).join("")}

        <tr><td style="padding:22px 0 0;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="border-radius:10px;background-color:${c.accent};">
              <a href="${SITE}" target="_blank" style="display:inline-block;padding:13px 22px;font-family:${SANS};font-size:15px;font-weight:600;color:${c.onAccent};text-decoration:none;border-radius:10px;">Get more picks</a>
            </td>
          </tr></table>
        </td></tr>

        <tr><td style="padding:36px 0 0;border-top:0;">
          <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.7;color:${c.faint};">
            Recommendations by Claude, with no sponsors and no paid placement.<br>
            Book links are Amazon affiliate links. They never affect which books we suggest.<br>
            You asked for this email at <a href="${SITE}" style="color:${c.faint};">uncurated.app</a>. It's a one-off: we don't keep your address.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function renderText(d: EmailData): string {
  const lines: string[] = ["UNCURATED", ""];
  if (d.archetype) {
    lines.push(d.archetype + (d.archetype_secondary ? `, with a streak of ${d.archetype_secondary}` : ""));
    if (d.archetype_tagline) lines.push(d.archetype_tagline);
    lines.push("");
  }
  lines.push(d.taste_profile, "", "YOUR PICKS", "");
  d.recommendations.forEach((r, i) => {
    lines.push(
      `${i + 1}. ${r.title} by ${r.author}${r.year ? ` (${r.year})` : ""}, ${clampScore(r.match_score)}% match`,
      `   ${r.vibe}`,
      `   ${r.why}`,
      `   ${amazonLink(r.title, r.author)}`,
      "",
    );
  });
  lines.push(
    `Get more picks: ${SITE}`,
    "",
    "Recommendations by Claude, with no sponsors and no paid placement.",
    "Book links are Amazon affiliate links. They never affect which books we suggest.",
    "This is a one-off email: we don't keep your address.",
  );
  return lines.join("\n");
}

export function renderEmail(d: EmailData, scheme: "light" | "dark") {
  return { html: renderHtml(d, scheme), text: renderText(d) };
}
