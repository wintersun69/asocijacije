// Build: bundluje React aplikaciju u dist/ (potpuno samostalno, bez CDN-a)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const esbuild = require('/opt/npm-tools/node_modules/esbuild');
const sharp = require('/home/claude/.npm-global/lib/node_modules/sharp');

const root = path.dirname(new URL(import.meta.url).pathname);
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, 'src/main.jsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  jsx: 'automatic',
  target: ['es2020'],
  outfile: path.join(dist, 'app.js'),
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.json': 'json' },
  nodePaths: ['/home/claude/.npm-global/lib/node_modules'],
  legalComments: 'none',
  logLevel: 'info',
});

// ikonice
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
const icon = async (name, size, pad) =>
  sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(path.join(dist, name));
await icon('icon-192.png', 192, false);
await icon('icon-512.png', 512, false);
await icon('icon-maskable-512.png', 512, true);
await icon('apple-touch-icon.png', 180, true);
await icon('favicon.png', 64, false);

// statički fajlovi
for (const f of ['index.html', 'manifest.webmanifest']) fs.copyFileSync(path.join(root, 'public', f), path.join(dist, f));

// service worker sa verzijom keša = hash sadržaja
const hash = crypto
  .createHash('sha1')
  .update(fs.readFileSync(path.join(dist, 'app.js')))
  .update(fs.readFileSync(path.join(dist, 'app.css')))
  .digest('hex')
  .slice(0, 10);
fs.writeFileSync(
  path.join(dist, 'sw.js'),
  fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8').replace('__VERSION__', hash)
);
console.log('OK, cache verzija:', hash);
