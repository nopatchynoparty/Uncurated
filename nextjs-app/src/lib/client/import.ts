// Goodreads CSV import and shelf-photo resizing.

import type { Rating } from "../books";

/** Splits CSV text into rows, allowing quoted fields to contain commas, quotes and line breaks. */
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cur); cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else {
      cur += ch;
    }
  }
  row.push(cur);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

// Goodreads appends the series to titles: "The Hunger Games (The Hunger Games, #1)".
const SERIES_SUFFIX = /\s*\([^()]*#\d+(?:\.\d+)?\)\s*$/;

const STAR_TO_RATING: Record<number, Rating> = { 5: "loved", 4: "liked", 3: "meh", 2: "meh", 1: "hated" };

/** Reads a Goodreads library export. Rated books come first; only the "read" shelf is used. */
export function parseGoodreadsCSV(text: string): { title: string; rating: Rating | null }[] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = parseCSV(clean);
  if (rows.length < 2) throw new Error("That file looks empty. Is it a Goodreads export?");

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const titleIdx = headers.indexOf("title");
  const ratingIdx = headers.indexOf("my rating");
  const shelfIdx = headers.indexOf("exclusive shelf");
  if (titleIdx === -1) throw new Error("Couldn't find a Title column. Is this a Goodreads export?");

  const rated: { title: string; rating: Rating | null }[] = [];
  const unrated: { title: string; rating: Rating | null }[] = [];
  for (const cols of rows.slice(1)) {
    const shelf = shelfIdx === -1 ? "read" : cols[shelfIdx]?.trim();
    const title = cols[titleIdx]?.replace(SERIES_SUFFIX, "").trim();
    if (shelf !== "read" || !title) continue;
    const rating = STAR_TO_RATING[parseInt(cols[ratingIdx] ?? "0", 10)] ?? null;
    (rating ? rated : unrated).push({ title: title.slice(0, 200), rating });
  }
  if (rated.length + unrated.length === 0) {
    throw new Error("No books on your 'read' shelf in that file.");
  }
  return [...rated, ...unrated];
}

/** Shrinks a photo to a JPEG small enough to upload quickly but sharp enough to read spines. */
export function resizeForScan(file: File, maxSide = 1600, maxBytes = 1_500_000): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't open that image. Please try a JPEG or PNG photo."));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const attempt = (quality: number) => {
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error("Couldn't process that image."));
          if (blob.size <= maxBytes || quality <= 0.4) resolve(blob);
          else attempt(quality - 0.15);
        }, "image/jpeg", quality);
      };
      attempt(0.85);
    };
    img.src = url;
  });
}
