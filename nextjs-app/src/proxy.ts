import { NextRequest, NextResponse } from "next/server";
import { checkLimits, tooManyRequests, type Rule } from "./lib/rate-limit";

// Per-IP limits for each API route: a short burst limit plus a daily cap,
// so one visitor can't run up the Anthropic / Resend bill.
const LIMITS: Record<string, Rule[]> = {
  "/api/recommendations":         [{ limit: 10, window: "1 m" }, { limit: 60,  window: "1 d" }],
  "/api/recommendations/replace": [{ limit: 30, window: "1 m" }, { limit: 200, window: "1 d" }],
  "/api/scan-shelf":              [{ limit: 5,  window: "1 m" }, { limit: 20,  window: "1 d" }],
  "/api/email":                   [{ limit: 3,  window: "1 m" }, { limit: 10,  window: "1 d" }],
};

// On Vercel both headers are set by the platform, so a visitor can't spoof them.
function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const rules = LIMITS[path];
  if (!rules || req.method !== "POST") return NextResponse.next();

  const { ok, retryAfter } = await checkLimits(`ip:${clientIp(req)}:${path}`, rules);
  if (ok) return NextResponse.next();

  const message =
    retryAfter > 120
      ? "You've reached today's limit. Please come back tomorrow."
      : "Too many requests. Please wait a minute and try again.";
  return tooManyRequests(retryAfter, message);
}

export const config = {
  matcher: ["/api/:path*"],
};
