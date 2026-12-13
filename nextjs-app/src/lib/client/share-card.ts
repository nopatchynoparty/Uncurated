// Builds the downloadable "my picks" image (390x700, rendered at 2x).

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

function buildCard(r: Results): HTMLElement {
  const bg = cssVar("--bg");
  const surface = cssVar("--surface");
  const text = cssVar("--text");
  const muted = cssVar("--text-muted");
  const border = cssVar("--border");
  const serif = cssVar("--font-display");
  const sans = cssVar("--font-sans");
  const [top, ...rest] = r.recommendations;

  const card = el("div",
    `position:fixed;left:-10000px;top:0;width:390px;height:700px;overflow:hidden;background:${bg};` +
    `padding:36px 36px 40px;box-sizing:border-box;display:flex;flex-direction:column;font-family:${sans};`);

  // Wordmark
  const head = el("div", "text-align:center;margin-bottom:20px;");
  const mark = el("div", `font-family:${serif};font-size:22px;line-height:1;margin-bottom:6px;color:${text};`);
  const un = el("span", `position:relative;color:${muted};display:inline-block;`, "Un");
  un.appendChild(el("span", `position:absolute;top:45%;left:-1px;right:-1px;height:2px;background:${ACCENT};`));
  mark.append(un, document.createTextNode("curated"));
  head.append(mark, el("p", `margin:0;font-size:11px;color:${muted};letter-spacing:0.06em;`, "my reading picks"));
  card.appendChild(head);

  // Archetype + tagline
  const fontSize = r.archetype.length > 26 ? 26 : 30;
  card.appendChild(el("h2",
    `font-family:${serif};font-size:${fontSize}px;font-weight:400;line-height:1.2;color:${text};margin:0 0 6px;text-align:center;`,
    `${ARCHETYPES[r.archetype] ?? ""} ${r.archetype}`.trim()));
  if (r.archetype_secondary) {
    card.appendChild(el("p", `margin:0;font-size:13px;color:${muted};text-align:center;`, `with a streak of ${r.archetype_secondary}`));
  }
  card.appendChild(el("div", `width:44px;height:2px;background:${ACCENT};margin:18px auto;`));
  card.appendChild(el("p",
    `margin:0;font-size:15px;line-height:1.6;color:${muted};text-align:center;font-style:italic;`,
    r.archetype_tagline || r.short_taste_profile));

  // Top match
  if (top) {
    card.appendChild(el("p", `margin:auto 0 10px;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:${muted};font-weight:600;`, "Top match"));
    const box = el("div", `background:${surface};border:1px solid ${border};border-radius:12px;padding:18px 20px;`);
    const row = el("div", "display:flex;justify-content:space-between;gap:14px;align-items:flex-start;");
    const left = el("div", "flex:1;min-width:0;");
    left.append(
      el("div", `font-family:${serif};font-size:19px;line-height:1.25;color:${text};`, top.title),
      el("div", `font-size:13px;color:${muted};margin-top:4px;`, top.author),
    );
    row.append(left, el("div", `font-size:24px;font-weight:700;color:${ACCENT};line-height:1;`, `${top.match_score}%`));
    box.append(row, el("div", `margin-top:10px;font-size:12px;color:${ACCENT};font-weight:600;`, top.vibe));
    card.appendChild(box);
  }

  // Next two
  if (rest.length) {
    card.appendChild(el("p", `margin:16px 0 8px;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:${muted};font-weight:600;`, "Also for me"));
    for (const rec of rest.slice(0, 2)) {
      const line = el("div", "display:flex;gap:8px;align-items:baseline;margin-bottom:6px;");
      line.append(
        el("span", `flex:1;min-width:0;font-size:14px;color:${text};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`, `${rec.title}, ${rec.author}`),
        el("span", `font-size:12px;color:${ACCENT};font-weight:600;`, `${rec.match_score}%`),
      );
      card.appendChild(line);
    }
  }

  const foot = el("p", `margin:18px 0 0;text-align:center;font-size:12px;font-weight:600;color:${muted};`, "Find yours at ");
  foot.appendChild(el("span", `color:${ACCENT};`, "uncurated.app"));
  card.appendChild(foot);
  return card;
}

export async function downloadShareCard(results: Results): Promise<void> {
  const { default: html2canvas } = await import("html2canvas");
  await document.fonts.ready;
  const card = buildCard(results);
  document.body.appendChild(card);
  try {
    const canvas = await html2canvas(card, {
      scale: 2, backgroundColor: cssVar("--bg"), logging: false, width: 390, height: 700, windowWidth: 390,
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
  const top = r.recommendations[0];
  return (
    `I'm ${r.archetype}: ${r.short_taste_profile}\n\n` +
    (top ? `Top match: ${top.title} by ${top.author} (${top.match_score}% match)\n\n` : "") +
    "Find yours at https://uncurated.app"
  );
}
