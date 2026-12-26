// Builds the member app's home-screen icons from the logo (roadmap 0.21).
// The "A" in THE TREASUREHOUSE is a gem with a flame above it; that mark becomes the icon,
// drawn white with its own flame colours on the church navy.
//
//   node scripts/make-app-icons.mjs
//
// Writes public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon}.png.
// Replace these with the designer's icon set when it arrives ("Start now" list in docs/ROADMAP.md).

import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const NAVY = { r: 16, g: 27, b: 48 };
const SOURCE = "public/logo-black.png";

// Where the mark sits in logo-black.png (1755 x 187), measured from its pixels.
const BOX = { left: 664, top: 0, right: 832, bottom: 187 };
const GEM = { x0: 664, x1: 800, y0: 72 }; // the gem: these columns, below the flame
const FLAME = { x0: 726, x1: 832, y1: 74 }; // the flame: coloured pixels in this area

const { data, info } = await sharp(SOURCE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const w = BOX.right - BOX.left;
const h = BOX.bottom - BOX.top;
const mark = Buffer.alloc(w * h * 4);

for (let y = BOX.top; y < BOX.bottom; y++) {
  for (let x = BOX.left; x < BOX.right; x++) {
    const i = (y * info.width + x) * 4;
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a === 0) continue;
    const coloured = r - b > 60;
    const inGem = x >= GEM.x0 && x < GEM.x1 && y >= GEM.y0;
    const inFlame = coloured && x >= FLAME.x0 && x < FLAME.x1 && y < FLAME.y1;
    if (!inGem && !inFlame) continue;
    const o = ((y - BOX.top) * w + (x - BOX.left)) * 4;
    if (inFlame) {
      mark.set([r, g, b, a], o);
    } else {
      // The gem is dark grey in the logo; draw it white so it shows on navy.
      mark.set([255, 255, 255, a], o);
    }
  }
}

const markPng = await sharp(mark, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

/** The mark centred on navy, `scale` of the icon's height. */
async function icon(size, scale, file) {
  const markHeight = Math.round(size * scale);
  const resized = await sharp(markPng).resize({ height: markHeight }).toBuffer();
  const meta = await sharp(resized).metadata();
  await sharp({ create: { width: size, height: size, channels: 4, background: { ...NAVY, alpha: 1 } } })
    .composite([{ input: resized, left: Math.round((size - meta.width) / 2), top: Math.round((size - markHeight) / 2) }])
    .png()
    .toFile(file);
  console.log("wrote", file);
}

await mkdir("public/icons", { recursive: true });
await icon(192, 0.68, "public/icons/icon-192.png");
await icon(512, 0.68, "public/icons/icon-512.png");
// Maskable icons can be cropped to a circle: keep the mark inside the middle 60%.
await icon(512, 0.5, "public/icons/maskable-512.png");
await icon(180, 0.64, "public/icons/apple-touch-icon.png");
