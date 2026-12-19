// Serverless Netlify Function: Auto-fetches all published EAs from MQL5 Seller Profile
// Endpoint: /api/mql5-products (mapped via netlify.toml)

const SELLER_URL = "https://www.mql5.com/en/users/rampalgds/seller";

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

function parseMql5SellerHtml(html) {
  const products = [];
  const seen = new Set();

  // Match each product card / market product link block on the MQL5 seller page
  const cardRegex = /<div[^>]+class="[^"]*product-card[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
  let match;

  while ((match = cardRegex.exec(html)) !== null) {
    const block = match[1];
    const linkMatch = block.match(/href="(\/en\/market\/product\/(\d+)[^"]*)"/i);
    if (!linkMatch) continue;

    const id = linkMatch[2];
    if (seen.has(id)) continue;
    seen.add(id);

    const url = "https://www.mql5.com/en/market/product/" + id;
    const titleMatch =
      block.match(/class="[^"]*product-card__title[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ||
      block.match(/<a[^>]+href="\/en\/market\/product\/\d+[^"]*"[^>]*title="([^"]+)"/i) ||
      block.match(/<a[^>]+href="\/en\/market\/product\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    const title = titleMatch ? stripTags(titleMatch[1]) : "PropX MT5 Product #" + id;

    const priceMatch = block.match(/(\d+(?:[.,]\d+)?\s*USD|Free)/i);
    const price = priceMatch ? priceMatch[1].replace(/\s+/g, " ").trim() : "View on MQL5";

    const catMatch = block.match(/href="\/en\/market\/mt[45]\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    const category = catMatch ? "MT5 " + stripTags(catMatch[1]) : "MT5 Expert Advisor";

    const descMatch = block.match(/class="[^"]*product-card__description[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const description = descMatch ? stripTags(descMatch[1]).slice(0, 260) : "";

    products.push({ id, title, url, price, category, description });
  }

  // Fallback parser if MQL5 changes its card CSS class names
  if (products.length === 0) {
    const anchorRegex = /<a[^>]+href="(\/en\/market\/product\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    while ((match = anchorRegex.exec(html)) !== null) {
      const id = match[2];
      const text = stripTags(match[3]);
      if (!text || /^(Free|\d+\s*USD)$/i.test(text) || seen.has(id)) continue;
      seen.add(id);

      // Look ahead nearby in HTML for a price
      const slice = html.slice(match.index, match.index + 1600);
      const priceMatch = slice.match(/(\d+(?:[.,]\d+)?\s*USD|Free)/i);

      products.push({
        id,
        title: text,
        url: "https://www.mql5.com/en/market/product/" + id,
        price: priceMatch ? priceMatch[1].replace(/\s+/g, " ").trim() : "View on MQL5",
        category: "MT5 Expert Advisor",
        description: ""
      });
    }
  }

  return products;
}

export default async function handler() {
  try {
    const resp = await fetch(SELLER_URL, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });

    if (!resp.ok) {
      return new Response(
        JSON.stringify({ error: "MQL5 returned status " + resp.status, products: [] }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    const html = await resp.text();
    const products = parseMql5SellerHtml(html);

    return new Response(
      JSON.stringify({
        seller: "rampalgds",
        fetchedAt: new Date().toISOString(),
        count: products.length,
        products
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=300, s-maxage=1800"
        }
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message || "Fetch failed", products: [] }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
