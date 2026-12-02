/**
 * T-ILH-11 — TradingView derin bağlantısı (opsiyonel, "hızlı kazanç").
 *
 * İlham: `ahmetbysoy/tefeci` → `PositionsTab.tsx:70-90`. TAO'da kendi mum grafiği
 * var; dış bağlantı sayfaya GÖMÜLMEZ (CSP, gizlilik, bundle). Yalnız yeni sekme.
 * Yalnız yeni sekmede açılan sade bir bağlantı üretilir.
 *
 * Sembol biçimi: Binance USD-M perpetual → `BINANCE:BTCUSDT.P`.
 * Geçersiz/kirli sembolde `null` döner (bozuk link basmayalım).
 */

const BASE_URL = "https://www.tradingview.com/chart/?symbol=";
//: Binance USDT-M sembolleri: 3-20 karakter, harf + rakam.
const SYMBOL_PATTERN = /^[A-Z0-9]{3,20}$/;

export function buildTradingViewUrl(symbol: string): string | null {
  if (typeof symbol !== "string") return null;
  const normalized = symbol.trim().toUpperCase();
  if (!SYMBOL_PATTERN.test(normalized)) return null;
  const ticker = normalized.endsWith("USDT") ? `${normalized}.P` : `${normalized}USDT.P`;
  return `${BASE_URL}BINANCE%3A${encodeURIComponent(ticker)}`;
}
