// Signs the text we generate, so the email route can tell it apart from text
// someone typed themselves. Without this, anyone could send their own message
// to any address from our domain.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Recommendation, Results } from "../books";

type SignedRec = Pick<Recommendation, "title" | "author" | "match_score" | "why" | "vibe" | "year" | "cover_url">;
type SignedProfile = Pick<
  Results,
  "taste_profile" | "short_taste_profile" | "archetype" | "archetype_secondary" | "archetype_tagline"
>;

// Derived from the Resend key, so there's no extra secret to set up. Changing
// that key invalidates old signatures: readers just need to refresh their picks.
function sign(kind: "rec" | "profile", fields: unknown[]): string | undefined {
  const secret = process.env.RESEND_API_KEY;
  if (!secret) return undefined; // Email is off without this key, so nothing needs signing.
  return createHmac("sha256", secret)
    .update(`uncurated-${kind}-v1:${JSON.stringify(fields.map((f) => f ?? null))}`)
    .digest("base64url");
}

function matches(expected: string | undefined, given: unknown): boolean {
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

const recFields = (r: SignedRec) => [r.title, r.author, r.match_score, r.why, r.vibe, r.year, r.cover_url];
const profileFields = (p: SignedProfile) => [
  p.taste_profile, p.short_taste_profile, p.archetype, p.archetype_secondary, p.archetype_tagline,
];

export const signRec = (r: SignedRec) => sign("rec", recFields(r));
export const signProfile = (p: SignedProfile) => sign("profile", profileFields(p));
export const verifyRec = (r: SignedRec, sig: unknown) => matches(signRec(r), sig);
export const verifyProfile = (p: SignedProfile, sig: unknown) => matches(signProfile(p), sig);
