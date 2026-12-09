// Renders the static Open Graph image (§8.8, V1) to public/og.png. Run: pnpm --filter @anqa/web og
// The PNG is committed; rerun only when the design or strings change. Arabic is shaped by
// librsvg/Pango, so the machine needs an Arabic-capable font (Segoe UI / Arial on Windows).
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const W = 1200;
const H = 630;
const FONT = "'Segoe UI', 'Noto Sans Arabic', Arial, sans-serif";

// Strings are duplicated from src/i18n/ar.ts (a .mjs script cannot import the TS module).
const BRAND = 'عنقاء';
const TAGLINE = 'كلما ندر جوابك، علا طيرانك';
const LINE = 'سبعة أسئلة كل يوم، نفسها لكل اللاعبين';

// One tile per prompt, in tier colors (globals.css), like the share string's emoji row.
const TILES = ['#cbd5e1', '#7dd3fc', '#6ee7b7', '#f2702f', '#c4b5fd', '#7dd3fc', '#6ee7b7'];
const TILE = 64;
const GAP = 18;
const rowX = (W - (TILES.length * TILE + (TILES.length - 1) * GAP)) / 2;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1530"/>
      <stop offset="0.65" stop-color="#1a2a55"/>
      <stop offset="1" stop-color="#3b3360"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.3" r="0.5">
      <stop offset="0" stop-color="#f2702f" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#f2702f" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <g transform="translate(${W / 2} 120)">
    <path d="M0 -62 C 34 -22 46 6 30 34 C 20 52 -20 52 -30 34 C -46 6 -34 -22 0 -62 Z" fill="#f2702f"/>
    <path d="M0 -18 C 16 2 20 16 12 30 C 6 40 -6 40 -12 30 C -20 16 -16 2 0 -18 Z" fill="#f6b25b"/>
  </g>
  <g font-family="${FONT}" text-anchor="middle" direction="rtl">
    <text x="${W / 2}" y="300" font-size="140" font-weight="800" fill="#f4efe6">${BRAND}</text>
    <text x="${W / 2}" y="380" font-size="48" font-weight="700" fill="#f6b25b">${TAGLINE}</text>
    <text x="${W / 2}" y="440" font-size="34" fill="#b9c0d6">${LINE}</text>
  </g>
  ${TILES.map(
    (c, i) =>
      `<rect x="${rowX + i * (TILE + GAP)}" y="500" width="${TILE}" height="${TILE}" rx="16" fill="${c}"/>`,
  ).join('\n  ')}
</svg>`;

const out = fileURLToPath(new URL('../public/og.png', import.meta.url));
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`wrote ${out}`);
