// Builds the downloadable "my picks" image (390x700, rendered at 2x) in the site's current theme.

import { ARCHETYPES, type Results } from "../books";

const ACCENT = "#f5a623";

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Loads a cover so html2canvas can draw it; resolves null if it can't be used.
function loadCover(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

async function buildCard(r: Results): Promise<HTMLElement> {
  const bg = cssVar("--bg");
  const surface = cssVar("--surface-2");
  const text = cssVar("--text");
  const muted = cssVar("--text-muted");
  const faint = cssVar("--text-faint");
  const ink = cssVar("--accent-ink");
  const serif = cssVar("--font-display");
  const sans = cssVar("--font-sans");
  const picks = [...r.recommendations].sort((a, b) => b.match_score - a.match_score).slice(0, 3);
  const covers = await Promise.all(picks.map((p) => loadCover(p.cover_url)));

  const card = el("div",
    `position:fixed;left:-10000px;top:0;width:390px;height:700px;overflow:hidden;background:${bg};color:${text};` +
    `padding:32px 32px 30px;box-sizing:border-box;display:flex;flex-direction:column;font-family:${sans};`);

  // Wordmark
  const mark = el("div", `font-family:${serif};font-size:21px;line-height:1;color:${text};`);
  const un = el("span", `position:relative;color:${muted};display:inline-block;`, "Un");
  un.appendChild(el("span", `position:absolute;top:52%;left:-1px;right:-1px;height:2px;background:${ACCENT};`));
  mark.append(un, document.createTextNode("curated"));
  card.appendChild(mark);

  // Who they are as a reader
  card.appendChild(el("div", "font-size:30px;line-height:1;margin:30px 0 10px;", ARCHETYPES[r.archetype] ?? ""));
  card.appendChild(el("div",
    `font-family:${serif};font-size:${r.archetype.length > 22 ? 28 : 32}px;line-height:1.1;color:${text};`, r.archetype));
  if (r.archetype_secondary) {
    card.appendChild(el("div", `margin-top:6px;font-size:13px;color:${muted};`, `with a streak of ${r.archetype_secondary}`));
  }
  if (r.archetype_tagline) {
    card.appendChild(el("div",
      `margin-top:14px;font-family:${serif};font-style:italic;font-size:19px;line-height:1.3;color:${ink};padding-bottom:2px;`,
      r.archetype_tagline));
  }
  if (r.short_taste_profile) {
    card.appendChild(el("div", `margin-top:12px;font-size:14px;line-height:1.55;color:${muted};`, r.short_taste_profile));
  }

  // Top three picks as covers
  card.appendChild(el("div", `margin-top:auto;font-family:${serif};font-size:20px;color:${text};`, "My top picks"));
  const row = el("div", "display:flex;gap:13px;margin-top:12px;");
  picks.forEach((p, i) => {
    const col = el("div", "width:100px;flex:0 0 100px;");
    const frame = el("div", `width:100px;height:150px;border-radius:4px;overflow:hidden;background:${surface};`);
    const img = covers[i];
    if (img) {
      img.style.cssText = "width:100px;height:150px;object-fit:cover;display:block;";
      frame.appendChild(img);
    } else {
      frame.style.cssText += "display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;text-align:center;";
      frame.appendChild(el("div", `font-family:${serif};font-size:15px;line-height:1.2;color:${muted};`, p.title));
    }
    col.append(
      frame,
      el("div", `margin-top:8px;height:34px;overflow:hidden;font-size:13px;font-weight:600;line-height:17px;color:${text};`, p.title),
      el("div", `margin-top:2px;font-size:12px;font-weight:700;color:${ink};`, `${p.match_score}% match`),
    );
    row.appendChild(col);
  });
  card.appendChild(row);

  const foot = el("div", `margin-top:22px;font-size:12px;color:${faint};`, "Find yours at ");
  foot.appendChild(el("span", `color:${ink};font-weight:600;`, "uncurated.app"));
  card.appendChild(foot);
  return card;
}

export async function downloadShareCard(results: Results): Promise<void> {
  const { default: html2canvas } = await import("html2canvas");
  await document.fonts.ready;
  const card = await buildCard(results);
  document.body.appendChild(card);
  try {
    const canvas = await html2canvas(card, {
      scale: 2, backgroundColor: cssVar("--bg"), logging: false, useCORS: true, width: 390, height: 700, windowWidth: 390,
    });
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "my-uncurated-picks.png";
    a.click();
  } finally {
    card.remove();
  }
}

export function shareText(r: Results): string {
  const top = [...r.recommendations].sort((a, b) => b.match_score - a.match_score)[0];
  return (
    `I'm ${r.archetype}: ${r.short_taste_profile}\n\n` +
    (top ? `Top match: ${top.title} by ${top.author} (${top.match_score}% match)\n\n` : "") +
    "Find yours at https://uncurated.app"
  );
}
