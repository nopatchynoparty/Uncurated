"use client";

import { useEffect, useState } from "react";
import { ArrowSquareOut, Phone } from "@phosphor-icons/react";
import { Dialog } from "./Dialog";

interface Shop {
  name: string;
  address: string;
  phone?: string;
  website?: string;
  km: number;
}

interface OsmElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function directory(): { url: string; name: string } {
  const lang = (typeof navigator !== "undefined" ? navigator.language : "").toLowerCase();
  return lang.startsWith("en-us") || lang.startsWith("en-ca")
    ? { url: "https://bookshop.org", name: "Bookshop.org" }
    : { url: "https://www.booksellers.org.uk/bookshopsearch", name: "the Booksellers Association" };
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function safeWebsite(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

type State = { status: "locating" } | { status: "error" } | { status: "done"; shops: Shop[] };

export function IndieShops({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<State>({ status: "locating" });
  const dir = directory();

  useEffect(() => {
    if (!open) return;
    setState({ status: "locating" });
    if (!navigator.geolocation) {
      setState({ status: "error" });
      return;
    }
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      async ({ coords: { latitude: lat, longitude: lon } }) => {
        try {
          const q = `[out:json][timeout:10];(node["shop"="books"](around:8000,${lat},${lon});way["shop"="books"](around:8000,${lat},${lon}););out center;`;
          const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: q });
          if (!res.ok) throw new Error();
          const data = (await res.json()) as { elements: OsmElement[] };
          const shops = data.elements
            .filter((e) => e.tags?.name)
            .map((e) => {
              const t = e.tags!;
              return {
                name: t.name,
                address: [t["addr:housenumber"], t["addr:street"], t["addr:city"]].filter(Boolean).join(" "),
                phone: t.phone,
                website: safeWebsite(t.website),
                km: distanceKm(lat, lon, e.lat ?? e.center?.lat ?? lat, e.lon ?? e.center?.lon ?? lon),
              };
            })
            .sort((a, b) => a.km - b.km)
            .slice(0, 15);
          if (!cancelled) setState({ status: "done", shops });
        } catch {
          if (!cancelled) setState({ status: "error" });
        }
      },
      () => !cancelled && setState({ status: "error" }),
      { timeout: 10000 },
    );
    return () => { cancelled = true; };
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Bookshops near you"
      footer={
        <a className="btn btn-ghost" href={dir.url} target="_blank" rel="noopener noreferrer">
          Search {dir.name} <ArrowSquareOut size={16} />
        </a>
      }
    >
      {state.status === "locating" && (
        <div className="scan-progress" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>Finding bookshops within 8 km. Your browser will ask to share your location; it&apos;s only used for this search.</p>
        </div>
      )}
      {state.status === "error" && (
        <p>We couldn&apos;t get your location or load nearby shops. You can search {dir.name} instead.</p>
      )}
      {state.status === "done" && state.shops.length === 0 && (
        <p>No bookshops found within 8 km. Try searching {dir.name}.</p>
      )}
      {state.status === "done" && state.shops.length > 0 && (
        <ul className="shop-list">
          {state.shops.map((s, i) => (
            <li key={i} className="shop">
              <div className="shop-top">
                <span className="shop-name">{s.name}</span>
                <span className="shop-km">{s.km < 1 ? `${Math.round(s.km * 1000)} m` : `${s.km.toFixed(1)} km`}</span>
              </div>
              {s.address && <span className="muted small">{s.address}</span>}
              {(s.phone || s.website) && (
                <div className="shop-links">
                  {s.phone && <a href={`tel:${s.phone}`}><Phone size={14} /> {s.phone}</a>}
                  {s.website && (
                    <a href={s.website} target="_blank" rel="noopener noreferrer">
                      Website <ArrowSquareOut size={14} />
                    </a>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
