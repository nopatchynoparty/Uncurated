// Goodreads CSV import and shelf-photo resizing.

import type { Rating } from "../books";

function parseCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

const STAR_TO_RATING: Record<number, Rating> = { 5: "loved", 4: "liked", 3: "meh", 2: "meh", 1: "hated" };

/** Reads a Goodreads library export. Rated books come first; only the "read" shelf is used. */
export function parseGoodreadsCSV(text: string): { title: string; rating: Rating | null }[] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lines = clean.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error("That file looks empty. Is it a Goodreads export?");

  const headers = parseCSVLine(lines[0]).map((h) => h.trim().toLowerCase());
  const titleIdx = headers.indexOf("title");
  const ratingIdx = headers.indexOf("my rating");
  const shelfIdx = headers.indexOf("exclusive shelf");
  if (titleIdx === -1) throw new Error("Couldn't find a Title column. Is this a Goodreads export?");

  const rated: { title: string; rating: Rating | null }[] = [];
  const unrated: { title: string; rating: Rating | null }[] = [];
  for (const line of lines.slice(1)) {
    const cols = parseCSVLine(line);
    const shelf = shelfIdx === -1 ? "read" : cols[shelfIdx]?.trim();
    const title = cols[titleIdx]?.trim();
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
