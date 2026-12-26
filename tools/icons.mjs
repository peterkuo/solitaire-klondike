// Original minimalist playing-card icon for Klondike Solitaire (no external assets).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}
function roundedRectDist(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return out + Math.min(Math.max(qx, qy), 0) - r;
}
function diamondDist(x, y, cx, cy, rx, ry) {
  return Math.abs(x - cx) / rx + Math.abs(y - cy) / ry - 1;
}
function blend(bg, fg, a) {
  const r = Math.round(((bg >> 16) & 255) * (1 - a) + ((fg >> 16) & 255) * a);
  const g = Math.round(((bg >> 8) & 255) * (1 - a) + ((fg >> 8) & 255) * a);
  const b = Math.round((bg & 255) * (1 - a) + (fg & 255) * a);
  return (r << 16) | (g << 8) | b;
}

mkdirSync('icons', { recursive: true });
const bg = 0x2e4d3f;     // deep pine felt
const back = 0x3b6351;   // muted rear card
const paper = 0xfffdf8;  // warm ivory card
const line = 0xd6d1c4;   // delicate edge
const crimson = 0xb8352e;// classic vermilion diamond
const ink = 0x1f2521;    // corner pip

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const u = n / 100;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = bg;

      // Rear tilted card (simple rotated box)
      const rx = (px - 44 * u) * 0.96 - (py - 51 * u) * -0.28;
      const ry = (px - 44 * u) * -0.28 + (py - 51 * u) * 0.96;
      const dBack = roundedRectDist(rx, ry, 0, 0, 21 * u, 29 * u, 4 * u);
      if (dBack < 1) {
        const a = Math.max(0, Math.min(1, 0.5 - dBack));
        col = blend(col, back, a);
      }

      // Soft shadow under front card
      const dShadow = roundedRectDist(px, py, 56 * u, 52.5 * u, 22.5 * u, 31 * u, 4.5 * u);
      if (dShadow < 4 * u) {
        const sa = Math.max(0, Math.min(1, 1 - dShadow / (4 * u))) * 0.28;
        col = blend(col, 0x15221b, sa);
      }

      // Front ivory card
      const dFront = roundedRectDist(px, py, 54 * u, 50 * u, 22.5 * u, 31 * u, 4.5 * u);
      if (dFront < 1) {
        const a = Math.max(0, Math.min(1, 0.5 - dFront));
        const edge = dFront > -1.2 * u ? line : paper;
        col = blend(col, edge, a);
      }

      // Center crisp crimson diamond
      const dDia = diamondDist(px, py, 54 * u, 51 * u, 9.8 * u, 13.5 * u);
      if (dDia < 0.08) {
        const a = Math.max(0, Math.min(1, (0.04 - dDia) * 14));
        col = blend(col, crimson, a);
      }

      // Minimalist top-left corner dot / bar hint
      const dCorner = roundedRectDist(px, py, 40 * u, 29.5 * u, 2.2 * u, 4.2 * u, 1 * u);
      if (dCorner < 0.8) {
        const a = Math.max(0, Math.min(1, 0.5 - dCorner));
        col = blend(col, ink, a * 0.85);
      }

      data.writeUIntBE(col, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated solitaire-klondike icons (180, 192, 512)');
