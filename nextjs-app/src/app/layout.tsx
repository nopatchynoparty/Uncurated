import type { Metadata, Viewport } from "next";
import { DM_Sans, DM_Serif_Display } from "next/font/google";
import "./globals.css";

const sans = DM_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = DM_Serif_Display({
  subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-display", display: "swap",
});

const description =
  "Honest book recommendations from your actual taste. Tell us what you've read and get five picks, with no sponsors and no algorithm chasing what's popular.";

export const metadata: Metadata = {
  metadataBase: new URL("https://uncurated.app"),
  title: "Uncurated: honest book recommendations",
  description,
  openGraph: {
    title: "Uncurated: honest book recommendations",
    description,
    type: "website",
    images: [{ url: "/opengraph.png" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Uncurated: honest book recommendations",
    description,
    images: ["/opengraph.png"],
  },
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#111110" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
