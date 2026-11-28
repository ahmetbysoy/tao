/**
 * Wave 4A: CORS-Free Real Market Data Proxy Helper.
 * Routes public OKX Open Interest, Funding History & Candles through our
 * Supabase Edge Function `tefeci-market-proxy` so browsers receive 0 CORS errors.
 */

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export function buildMarketProxyUrl(params: Record<string, string | number>): string | null {
  if (!SUPABASE_URL) return null;
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => qs.set(k, String(v)));
  return `${SUPABASE_URL}/functions/v1/tefeci-market-proxy?${qs.toString()}`;
}

export async function fetchViaMarketProxy(
  params: Record<string, string | number>,
  signal?: AbortSignal
): Promise<Response | null> {
  const url = buildMarketProxyUrl(params);
  if (!url) return null;
  return fetch(url, {
    headers: SUPABASE_ANON_KEY
      ? {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        }
      : undefined,
    signal,
  });
}
