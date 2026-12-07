// Generiše PNG ikonice u public/ (pokreni: npm run icons)
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'public');

// pad = true -> bez zaobljenih ivica i sa sigurnom zonom (maskable / apple-touch)
const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b1d8f"/><stop offset="1" stop-color="#140a30"/></linearGradient></defs>
  <rect width="512" height="512" rx="${pad ? 0 : 112}" fill="url(#g)"/>
  <g transform="translate(256 256) scale(${pad ? 0.78 : 1}) translate(-256 -256)">
    <rect x="96" y="150" width="190" height="230" rx="30" fill="#3a86ff" transform="rotate(-12 191 265)"/>
    <rect x="226" y="132" width="190" height="230" rx="30" fill="#ffd23f" transform="rotate(10 321 247)"/>
    <text x="321" y="292" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="190" text-anchor="middle" fill="#3a2500" transform="rotate(10 321 247)">A</text>
    <circle cx="150" cy="150" r="44" fill="#ff4d6d"/>
    <text x="150" y="176" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="72" text-anchor="middle" fill="#fff">?</text>
  </g>
</svg>`;

const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
  ['favicon.png', 64, false],
];

for (const [name, size, pad] of icons) {
  await sharp(Buffer.from(svg(pad), 'utf8'), { density: 72 * (size / 512) * 2 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(out, name));
  console.log('✓', name, `${size}x${size}`);
}
