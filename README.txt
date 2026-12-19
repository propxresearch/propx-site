PropX Research — MT5 EA Website with MQL5 Auto-Sync
====================================================

Files included:
  index.html                         -> Main website (includes both current EAs as instant fallback)
  netlify/functions/mql5-products.mjs -> Free Netlify serverless function that auto-fetches your MQL5 seller page
  netlify.toml                       -> Routes /api/mql5-products to the Netlify function

Option A — Instant Static Deploy (No Auto-Sync, 30 seconds):
  Drag and drop index.html (inside a folder) onto https://app.netlify.com/drop
  Both existing EAs (PropX Gold Swing Trend & PropX Gold Swing Master EA) will display immediately.

Option B — Free Live Auto-Sync (Recommended, 2 minutes):
  1. Create a free repository on GitHub (https://github.com/new) and upload all files from this ZIP
     (keeping netlify/functions/mql5-products.mjs in its exact folder path).
  2. Go to https://app.netlify.com -> Add new project -> Import from Git -> GitHub -> select the repo -> Deploy.
  3. Open your live site: /api/mql5-products will automatically fetch https://www.mql5.com/en/users/rampalgds/seller
     and render any new EA you publish on MQL5 Market (cached for 30 minutes).
