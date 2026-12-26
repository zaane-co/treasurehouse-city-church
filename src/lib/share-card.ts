/**
 * Share cards (roadmap 1.8): a 9:16 picture of a verse or quote, drawn on the phone. This file
 * holds the layout maths, apart from the canvas, so it can be tested.
 */

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

/** Breaks text into lines no wider than `maxWidth`, as measured by `measure`. Never splits a word. */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n+/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export type FittedText = { size: number; lineHeight: number; lines: string[] };

/**
 * The largest font size, from `sizes` (largest first), at which the text fits the box.
 * `measureAt(size)` returns a measurer for that size. Falls back to the smallest size, cut short
 * with an ellipsis if even that is too tall.
 */
export function fitText(
  text: string,
  box: { width: number; height: number },
  measureAt: (size: number) => (s: string) => number,
  sizes: number[] = [84, 76, 68, 60, 54, 48, 42, 38],
  lineRatio = 1.38,
): FittedText {
  for (const size of sizes) {
    const lineHeight = Math.round(size * lineRatio);
    const lines = wrapLines(text, box.width, measureAt(size));
    if (lines.length * lineHeight <= box.height) return { size, lineHeight, lines };
  }
  const size = sizes[sizes.length - 1];
  const lineHeight = Math.round(size * lineRatio);
  const measure = measureAt(size);
  const max = Math.max(1, Math.floor(box.height / lineHeight));
  const lines = wrapLines(text, box.width, measure).slice(0, max);
  let last = lines[max - 1] ?? "";
  while (last && measure(`${last}…`) > box.width) last = last.split(" ").slice(0, -1).join(" ");
  lines[max - 1] = `${last}…`;
  return { size, lineHeight, lines };
}

/** A tidy file name: "john-3-16.png". */
export function cardFileName(reference: string): string {
  const slug = reference
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "verse"}.png`;
}
