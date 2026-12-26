import { CARD_HEIGHT, CARD_WIDTH, fitText } from "@/lib/share-card";

export type CardContent = {
  /** The verse or quote itself, without quotation marks. */
  text: string;
  /** "John 3:16", or whoever is being quoted. */
  reference: string;
  /** The devotional's title, shown small at the foot. */
  title?: string;
  /** "Saturday 26 December", shown with the title. */
  day?: string;
  /** "Key verse" or "Quote". */
  label?: string;
};

const NAVY = "#101b30";
const NAVY_LIGHT = "#1c2c4c";
const GOLD = "#ffe1a8";
const GOLD_DEEP = "#f2cf8a";

/** The font families next/font gave Playfair Display and Poppins, read off the member app. */
function fonts() {
  const root = document.querySelector(".member-app") ?? document.documentElement;
  const style = getComputedStyle(root);
  const verse = style.getPropertyValue("--font-playfair").trim() || "Georgia, serif";
  const sans = style.getPropertyValue("--font-poppins").trim() || "system-ui, sans-serif";
  return { verse, sans };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  // letterSpacing is newer than the rest of canvas; fall back to plain text where it's missing.
  const spacingSupported = "letterSpacing" in ctx;
  if (spacingSupported) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  if (spacingSupported) ctx.letterSpacing = "0px";
}

/** Draws the 1080 × 1920 card and returns it as a PNG. */
export async function drawShareCard(content: CardContent): Promise<Blob> {
  const { verse, sans } = fonts();
  const verseFont = (size: number) => `italic 500 ${size}px ${verse}`;
  // The fonts are already on the page, but the italic face may not have been fetched yet.
  await Promise.all([
    document.fonts.load(verseFont(60), content.text),
    document.fonts.load(`600 40px ${sans}`, content.reference),
  ]).catch(() => undefined);
  const logo = await loadImage("/logo-white.png");

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This phone can't draw pictures.");

  // Navy, a little lighter at the top, with a soft gold glow behind the verse.
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  bg.addColorStop(0, NAVY_LIGHT);
  bg.addColorStop(1, NAVY);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  const glow = ctx.createRadialGradient(CARD_WIDTH * 0.85, CARD_HEIGHT * 0.22, 0, CARD_WIDTH * 0.85, CARD_HEIGHT * 0.22, 900);
  glow.addColorStop(0, "rgba(255, 225, 168, 0.20)");
  glow.addColorStop(1, "rgba(255, 225, 168, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const left = 110;
  const width = CARD_WIDTH - left * 2;

  // Top: the church's mark and name.
  let y = 170;
  if (logo) {
    // Keep its shape: no taller than 96 and no wider than 560.
    const scale = Math.min(96 / logo.naturalHeight, 560 / logo.naturalWidth);
    const w = logo.naturalWidth * scale;
    const h = logo.naturalHeight * scale;
    ctx.drawImage(logo, left, y - h, w, h);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 40px ${sans}`;
    ctx.fillText("Treasurehouse City Church", left, y);
  }

  // The verse, as large as it can be.
  const box = { width, height: 860 };
  const fit = fitText(content.text, box, (size) => {
    ctx.font = verseFont(size);
    return (s) => ctx.measureText(s).width;
  });

  // The quotation mark, label, verse and reference sit as one block, centred between the
  // logo (ends near 290) and the foot (starts near 1540, less some room to breathe), so a short verse isn't left at the top.
  const blockHeight = 400 + fit.lines.length * fit.lineHeight;
  y = 290 + 200 + Math.max(0, (1180 - blockHeight) / 2);

  // A large opening quotation mark, then the label.
  ctx.fillStyle = GOLD;
  ctx.font = `italic 700 260px ${verse}`;
  ctx.globalAlpha = 0.6;
  ctx.fillText("“", left - 18, y);
  ctx.globalAlpha = 1;

  ctx.font = `600 34px ${sans}`;
  ctx.fillStyle = GOLD;
  spaced(ctx, (content.label ?? "Key verse").toUpperCase(), left, y + 40, 6);

  ctx.font = verseFont(fit.size);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "alphabetic";
  let lineY = y + 150 + fit.size;
  fit.lines.forEach((line) => {
    ctx.fillText(line, left, lineY);
    lineY += fit.lineHeight;
  });

  // The reference, with a short gold rule before it.
  lineY += 30;
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(left, lineY - 16, 64, 5);
  ctx.font = `600 46px ${sans}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(content.reference, left + 90, lineY);

  // Foot: the day's title and date, and where it came from.
  const footY = CARD_HEIGHT - 190;
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(left, footY - 90, width, 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = `600 38px ${sans}`;
  const title = content.title ? fitText(content.title, { width, height: 50 }, (size) => {
    ctx.font = `600 ${size}px ${sans}`;
    return (s) => ctx.measureText(s).width;
  }, [38, 34, 30], 1.2) : null;
  if (title) {
    ctx.font = `600 ${title.size}px ${sans}`;
    ctx.fillText(title.lines[0], left, footY);
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = `400 32px ${sans}`;
  ctx.fillText([content.day, "Daily devotional"].filter(Boolean).join("  ·  "), left, footY + 60);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture couldn't be made."))), "image/png"),
  );
}
