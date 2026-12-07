# Asocijacije (PWA)

Mobilna React igra pogađanja pojmova, potpuno na srpskom i potpuno offline.

## Pokretanje
Folder `dist/` je gotova aplikacija (bez zavisnosti od CDN-a). Postavi ga na bilo koji HTTPS hosting
(Netlify, GitHub Pages, Vercel, Cloudflare Pages...) ili lokalno:

    cd dist && python3 -m http.server 8080

Otvori na telefonu i izaberi "Dodaj na početni ekran" / "Instaliraj aplikaciju".
Service worker (offline režim) radi samo preko HTTPS-a ili na `localhost`.

## Izvorni kod
- `src/App.jsx` – svi ekrani i logika igre
- `src/audio.js` – zvukovi (Web Audio API)
- `src/styles.css` – stilovi
- `src/data.json` – 28 kategorija / 2.798 pojmova (spojeno iz paket1–6.json)
- `public/` – index.html, manifest, service worker i PNG ikonice (192, 512, maskable 512, apple-touch, favicon)
- `scripts/generate-icons.mjs` – ponovo generiše PNG ikonice u `public/`; pokreće se sa `npm run icons`
- `build.mjs` – build (esbuild); pokreće se sa `node build.mjs`
