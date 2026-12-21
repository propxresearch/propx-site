// Cloudflare Pages Function: Auto-fetches all published EAs (including cover images & prices)
// from MQL5 Seller Profile: https://www.mql5.com/en/users/rampalgds/seller
// Automatically mapped to: /api/mql5-products on Cloudflare Pages

const SELLER_URL = "https://www.mql5.com/en/users/rampalgds/seller";
const NETLIFY_RELAY_URL = "https://propx-site.netlify.app/api/mql5-products";

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, " "));
}

function normalizeUrl(raw) {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/&amp;/g, "&");
  if (!cleaned || cleaned.startsWith("data:")) return "";
  if (cleaned.startsWith("//")) return "https:" + cleaned;
  if (cleaned.startsWith("/")) return "https://www.mql5.com" + cleaned;
  return cleaned;
}

function extractImageFromBlock(block) {
  const imgTags = [...block.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const candidates = [];

  for (const tag of imgTags) {
    const attrs = ["data-src", "data-lazy-src", "data-original", "src"];
    for (const attr of attrs) {
      const m = tag.match(new RegExp(attr + '\\s*=\\s*"([^"]+)"', "i"));
      if (m && m[1]) {
        const url = normalizeUrl(m[1]);
        if (url) candidates.push(url);
      }
    }
    const srcsetMatch = tag.match(/srcset\s*=\s*"([^"]+)"/i);
    if (srcsetMatch && srcsetMatch[1]) {
      const parts = srcsetMatch[1].split(",").map((s) => s.trim().split(/\s+/)[0]);
      for (const p of parts) {
        const url = normalizeUrl(p);
        if (url) candidates.push(url);
      }
    }
  }

  // Prefer MQL5 CDN product logo images (e.g. c.mql5.com/31/...), skip tiny UI sprites/avatars
  const filtered = candidates.filter(
    (u) => !/(avatar|spacer|blank|pixel|sprite|icon-star|rating)/i.test(u)
  );
  const cdnHit = filtered.find((u) => /c\.mql5\.com/i.test(u));
  return cdnHit || filtered[0] || "";
}

function extractProductFromBlock(block) {
  const linkMatch = block.match(/href="(\/en\/market\/product\/(\d+)[^"]*)"/i);
  if (!linkMatch) return null;

  const id = linkMatch[2];
  const url = "https://www.mql5.com/en/market/product/" + id;
  const image = extractImageFromBlock(block);

  const prodAnchors = [
    ...block.matchAll(
      new RegExp('<a[^>]+href="\\/en\\/market\\/product\\/' + id + '[^"]*"[^>]*>([\\s\\S]*?)<\\/a>', "gi")
    )
  ];

  // Title: prefer explicit title class, else first non-empty, non-price product anchor
  let title = "";
  const titleClassMatch = block.match(/class="[^"]*product-card__title[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
  if (titleClassMatch) {
    title = stripTags(titleClassMatch[1]);
  }
  if (!title) {
    for (const a of prodAnchors) {
      const txt = stripTags(a[1]);
      if (txt && !/^(\d+(?:[.,]\d+)?\s*USD|Free)$/i.test(txt)) {
        title = txt;
        break;
      }
    }
  }
  if (!title) title = "PropX MT5 Product #" + id;

  // Price: check product price anchor first, then price class, then stripped text
  let price = "";
  let priceAnchorIndex = -1;
  for (const a of prodAnchors) {
    const txt = stripTags(a[1]);
    if (/^(\d+(?:[.,]\d+)?\s*USD|Free)$/i.test(txt)) {
      price = txt;
      priceAnchorIndex = a.index;
      break;
    }
  }
  if (!price) {
    const priceClassMatch = block.match(/class="[^"]*price[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    if (priceClassMatch) {
      const candidate = stripTags(priceClassMatch[1]).match(/(\d+(?:[.,]\d+)?\s*USD|\bFree\b)/i);
      if (candidate) price = candidate[1];
    }
  }
  if (!price) {
    const fallbackPrice = stripTags(block).match(/\b(\d+(?:[.,]\d+)?\s*USD|Free)\b/i);
    if (fallbackPrice) price = fallbackPrice[1];
  }

  // Category
  const catRegex = /<a[^>]+href="\/en\/market\/mt[45]\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i;
  const catMatch = block.match(catRegex);
  const category = catMatch ? "MT5 " + stripTags(catMatch[1]) : "MT5 Expert Advisor";

  // Description
  let description = "";
  const descClassMatch = block.match(/class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p|span)>/i);
  if (descClassMatch) {
    description = stripTags(descClassMatch[1]);
  }
  if (!description && catMatch) {
    const afterCat = block.indexOf(catMatch[0]) + catMatch[0].length;
    const endIdx = priceAnchorIndex > afterCat ? priceAnchorIndex : block.length;
    description = stripTags(block.slice(afterCat, endIdx));
  }
  if (description.length > 260) {
    description = description.slice(0, 257).trimEnd() + "...";
  }

  return { id, title, url, image, price, category, description };
}

function parseMql5SellerHtml(html) {
  const products = [];
  const seen = new Set();

  let starts = [...html.matchAll(/<div[^>]+class="(?:[^"]*\s)?product-card(?:\s[^"]*)?"[^>]*>/gi)].map(
    (m) => m.index
  );
  if (starts.length === 0) {
    starts = [...html.matchAll(/<div[^>]+class="[^"]*product-card[^"]*"[^>]*>/gi)].map((m) => m.index);
  }

  const footerIdx = html.search(/<footer\b/i);

  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const nextStart = i + 1 < starts.length ? starts[i + 1] : html.length;
    const hardCap = footerIdx > start ? Math.min(nextStart, footerIdx) : Math.min(nextStart, start + 8000);
    const block = html.slice(start, hardCap);

    const parsed = extractProductFromBlock(block);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    products.push(parsed);
  }

  return products;
}

export async function onRequestGet() {
  let directStatus = null;
  let directError = null;

  // 1. Try direct fetch from MQL5 with full browser headers
  try {
    const resp = await fetch(SELLER_URL, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://www.mql5.com/en/market",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-User": "?1"
      }
    });

    directStatus = resp.status;

    if (resp.ok) {
      const html = await resp.text();
      const products = parseMql5SellerHtml(html);

      if (products.length > 0) {
        return new Response(
          JSON.stringify({
            seller: "rampalgds",
            source: "mql5-direct",
            fetchedAt: new Date().toISOString(),
            count: products.length,
            products
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=300, s-maxage=1800",
              "Access-Control-Allow-Origin": "*"
            }
          }
        );
      }
    }
  } catch (err) {
    directError = err.message || "Direct fetch failed";
  }

  // 2. Fallback: Relay live MQL5 JSON via your Netlify backup function (bypasses Cloudflare IP 403 block)
  let relayStatus = null;
  let relayError = null;

  try {
    const relayResp = await fetch(NETLIFY_RELAY_URL, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; PropXResearchSync/1.0)"
      }
    });

    relayStatus = relayResp.status;

    if (relayResp.ok) {
      const relayData = await relayResp.json();
      if (relayData && Array.isArray(relayData.products) && relayData.products.length > 0) {
        return new Response(
          JSON.stringify({
            seller: relayData.seller || "rampalgds",
            source: "netlify-relay",
            fetchedAt: relayData.fetchedAt || new Date().toISOString(),
            count: relayData.products.length,
            products: relayData.products
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=300, s-maxage=1800",
              "Access-Control-Allow-Origin": "*"
            }
          }
        );
      }
    }
  } catch (err) {
    relayError = err.message || "Relay fetch failed";
  }

  return new Response(
    JSON.stringify({
      error: "MQL5 returned status " + (directStatus || directError || "unknown") +
             " (Netlify relay: " + (relayStatus || relayError || "empty") + ")",
      directStatus,
      relayStatus,
      products: []
    }),
    {
      status: 502,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    }
  );
}
