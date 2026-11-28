// TAO — TEFECİ Real Market Data CORS Proxy (Zero-Dependency Supabase Edge Function)
// Proxies public read-only OKX Futures Open Interest, Funding History & Candles
// with 25-second edge memory caching and full browser CORS headers (0 mock data).

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

const VALID_CCYS = new Set(["BTC", "ETH", "SOL"]);
const VALID_INSTS = new Set(["BTC-USDT-SWAP", "ETH-USDT-SWAP", "SOL-USDT-SWAP"]);
const VALID_PERIODS = new Set(["5m", "15m", "1H"]);
const VALID_BARS = new Set(["1m", "5m", "15m", "1H"]);

const memCache = new Map<string, { expiresAt: number; body: string }>();

async function fetchCached(upstreamUrl: string, ttlMs: number): Promise<Response> {
  const now = Date.now();
  const hit = memCache.get(upstreamUrl);
  if (hit && hit.expiresAt > now) {
    return new Response(hit.body, {
      status: 200,
      headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=20", "X-Proxy-Cache": "HIT" },
    });
  }

  try {
    const res = await fetch(upstreamUrl, {
      headers: { Accept: "application/json", "User-Agent": "tefeci-market-proxy/1.0" },
    });
    const text = await res.text();
    if (res.ok) {
      if (memCache.size > 64) {
        const oldest = memCache.keys().next().value;
        if (oldest) memCache.delete(oldest);
      }
      memCache.set(upstreamUrl, { expiresAt: now + ttlMs, body: text });
    }
    return new Response(text, {
      status: res.status,
      headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=15", "X-Proxy-Cache": "MISS" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ code: "502", msg: String(err), data: [] }),
      { status: 502, headers: CORS_HEADERS }
    );
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: CORS_HEADERS,
    });
  }

  const url = new URL(req.url);
  const kind = (url.searchParams.get("kind") ?? "health").trim();

  if (kind === "health") {
    return new Response(
      JSON.stringify({ status: "ok", service: "tefeci-market-proxy" }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (kind === "oi_live") {
    return fetchCached("https://www.okx.com/api/v5/public/open-interest?instType=SWAP", 20_000);
  }

  if (kind === "oi_hist") {
    const ccy = (url.searchParams.get("ccy") ?? "BTC").toUpperCase();
    const period = url.searchParams.get("period") ?? "5m";
    if (!VALID_CCYS.has(ccy) || !VALID_PERIODS.has(period)) {
      return new Response(JSON.stringify({ error: "invalid_params" }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }
    return fetchCached(
      `https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-volume?ccy=${ccy}&period=${period}`,
      30_000
    );
  }

  if (kind === "funding_hist") {
    const instId = (url.searchParams.get("instId") ?? "BTC-USDT-SWAP").toUpperCase();
    const limit = Math.min(50, Math.max(5, Number(url.searchParams.get("limit") ?? "20") || 20));
    if (!VALID_INSTS.has(instId)) {
      return new Response(JSON.stringify({ error: "invalid_instId" }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }
    return fetchCached(
      `https://www.okx.com/api/v5/public/funding-rate-history?instId=${instId}&limit=${limit}`,
      60_000
    );
  }

  if (kind === "candles") {
    const instId = (url.searchParams.get("instId") ?? "BTC-USDT-SWAP").toUpperCase();
    const bar = url.searchParams.get("bar") ?? "1m";
    const limit = Math.min(300, Math.max(10, Number(url.searchParams.get("limit") ?? "120") || 120));
    const after = url.searchParams.get("after") ?? "";
    if (!VALID_INSTS.has(instId) || !VALID_BARS.has(bar)) {
      return new Response(JSON.stringify({ error: "invalid_candle_params" }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }
    const afterPart = /^\d+$/.test(after) ? `&after=${after}` : "";
    return fetchCached(
      `https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${bar}&limit=${limit}${afterPart}`,
      15_000
    );
  }

  return new Response(JSON.stringify({ error: "unknown_kind" }), {
    status: 400,
    headers: CORS_HEADERS,
  });
});
