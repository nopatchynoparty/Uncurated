const dev = process.env.NODE_ENV === "development";

const csp = [
  "default-src 'self'",
  // Next's static pages rely on inline scripts; its dev server also needs eval.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  // Open Library sometimes redirects covers to archive.org.
  "img-src 'self' data: blob: https://covers.openlibrary.org https://archive.org https://*.archive.org",
  // Overpass finds nearby bookshops.
  `connect-src 'self' https://overpass-api.de${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: {
    // Import only the icons we use, not the whole library.
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Location is used only by "Bookshops near me".
        { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
      ],
    }];
  },
};

export default nextConfig;
