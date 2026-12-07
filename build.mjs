// Build: bundluje React aplikaciju u dist/ (potpuno samostalno, bez CDN-a)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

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
  legalComments: 'none',
  logLevel: 'info',
});

// statički fajlovi iz public/ (index.html, manifest, PNG ikonice); sw.js se obrađuje ispod
// Ikonice se generišu jednom u public/ komandom `npm run icons`.
for (const f of fs.readdirSync(path.join(root, 'public'))) {
  if (f === 'sw.js') continue;
  fs.copyFileSync(path.join(root, 'public', f), path.join(dist, f));
}

// service worker sa verzijom keša = hash sadržaja svih fajlova (i samog sw.js)
const swSource = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
const h = crypto.createHash('sha1');
for (const f of fs.readdirSync(dist).sort()) h.update(f).update(fs.readFileSync(path.join(dist, f)));
const hash = h.update(swSource).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(dist, 'sw.js'), swSource.replace('__VERSION__', hash));
console.log('OK, cache verzija:', hash);
