# PropX Research — Official Website (`propxresearch.cloud`)

Dual-platform repository compatible with **Cloudflare Pages** (Primary: `propxresearch.cloud`) AND **Netlify** (Live Backup: `propx-site.netlify.app`).

## Live Routes
- `https://propxresearch.cloud/` — Main Trading / MT5 Expert Advisors homepage (`index.html`)
- `https://propxresearch.cloud/solar` — Unlisted Solar EV & Active EM Suspension page (`solar/index.html`, hidden from homepage & `noindex`)
- `https://propxresearch.cloud/api/mql5-products` — Live MQL5 Market auto-sync (`functions/api/mql5-products.js` on Cloudflare Pages; `netlify/functions/mql5-products.mjs` on Netlify)

## Updating Email Once Custom Domain Mail Is Ready
Search for `propxresearch@gmail.com` in `index.html` and `solar/index.html` and replace with your custom mailbox (e.g., `founder@propxresearch.cloud` or `contact@propxresearch.cloud`).
