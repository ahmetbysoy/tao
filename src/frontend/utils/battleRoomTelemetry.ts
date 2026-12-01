/**
 * TODO-VIS-020 — "Neon Savaş Odası" telemetri yardımcıları (SAF & DETERMİNİSTİK).
 *
 * Buradaki hiçbir fonksiyon veri ÜRETMEZ: tüm girdiler mevcut gerçek hatlardan gelir
 * (`binanceStreamHub.subscribeDepth` → gerçek `depth20@500ms` OBI ve
 * `liquidation.ts` → gerçek `!forceOrder@arr` likidasyon olayları).
 * Yeni WS/REST/polling hattı yok — yalnızca "ne zaman görsel efekt tetiklenmeli" kararı.
 *
 * Sıfır `Math.random()`, sıfır sabit süre, sıfır eski olay yeniden oynatma.
 */

export type DominantSide = "bid" | "ask" | "balanced";

/** OBI duvar dengesizliği eşiği: |OBI| >= 0.65 → baskın taraf. */
export const OBI_SWEEP_THRESHOLD = 0.65;
/** Baskın tarafa yayılan neon enerji süpürmesi süresi. */
export const OBI_SWEEP_DURATION_MS = 600;
/** Sonar dalgası yalnızca bu büyüklükteki gerçek likidasyonda oluşur. */
export const SONAR_MIN_NOTIONAL_USDT = 50_000;
/** Dairesel sonar dalgasının ömrü. */
export const SONAR_WAVE_DURATION_MS = 800;
/** Yalnızca bu kadar taze olay "yeni vuruş" sayılır (geçmiş olay asla yeniden oynatılmaz). */
export const SONAR_FRESH_WINDOW_MS = 5_000;
/** Aynı karede en fazla bu kadar eşzamanlı sonar dalgası. */
export const SONAR_MAX_PUNCHES = 3;

export interface ObiSweepState {
  side: "bid" | "ask";
  startedMs: number;
  /** Eşiğin ne kadar aşıldığı: 0.65 → 0, 1.00 → 1. */
  intensity01: number;
}

export interface SonarPunch {
  id: string;
  symbol: string;
  notionalUsdt: number;
  liquidatedSide: "LONG" | "SHORT";
  startedMs: number;
}

export function resolveDominantSide(obi: number): DominantSide {
  if (!Number.isFinite(obi)) return "balanced";
  if (obi >= OBI_SWEEP_THRESHOLD) return "bid";
  if (obi <= -OBI_SWEEP_THRESHOLD) return "ask";
  return "balanced";
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Gerçek OBI serisinde YENİ bir baskınlık geçişi olup olmadığını söyler.
 * - İlk karede (`prevObi === null`) tetiklenmez → açılışta sahte süpürme yok.
 * - Yalnızca `balanced → bid/ask` veya `bid → ask` geçişinde tetiklenir.
 * - Baskın tarafta kalmaya devam ederken yeniden tetiklenmez.
 */
export function detectObiSweepCrossing(
  prevObi: number | null,
  nextObi: number,
  nowMs: number
): ObiSweepState | null {
  if (prevObi === null) return null;
  const prevSide = resolveDominantSide(prevObi);
  const nextSide = resolveDominantSide(nextObi);
  if (nextSide === "balanced" || nextSide === prevSide) return null;
  const magnitude = Math.abs(nextObi);
  const intensity01 = Number(
    clamp01((magnitude - OBI_SWEEP_THRESHOLD) / (1 - OBI_SWEEP_THRESHOLD)).toFixed(3)
  );
  return { side: nextSide, startedMs: nowMs, intensity01 };
}

/** 0 → 1 arası süpürme ilerlemesi; süre bitince 1 (efekt kapanır). */
export function sweepProgress01(startedMs: number, nowMs: number): number {
  if (!Number.isFinite(startedMs) || nowMs <= startedMs) return 0;
  return clamp01((nowMs - startedMs) / OBI_SWEEP_DURATION_MS);
}

export function sonarWaveProgress01(startedMs: number, nowMs: number): number {
  if (!Number.isFinite(startedMs) || nowMs <= startedMs) return 0;
  return clamp01((nowMs - startedMs) / SONAR_WAVE_DURATION_MS);
}

/**
 * Gerçek likidasyon listesinden YALNIZCA yeni ve yeterince büyük olayları seçer.
 *
 * `watermarkMs === null` → ilk gözlem: hiçbir vuruş üretilmez, yalnızca zaman damgası
 * ilerletilir (component açıldığında geçmiş olaylar yeniden oynatılmaz).
 * Aksi halde `timestampMs > watermarkMs` (kesin büyük) + `notionalUsdt >= 50K` +
 * `nowMs - timestampMs <= 5s` koşullarını sağlayanlar, en yeniden eskiye, en fazla 3 adet.
 *
 * Watermark, listedeki EN YÜKSEK zaman damgasına ilerler (küçük olaylar da sayılır), böylece
 * aynı olay bir sonraki render'da tekrar değerlendirilmez.
 */
export function selectFreshSonarPunches(
  items: Array<{
    id: string;
    symbol: string;
    notionalUsdt: number;
    liquidatedSide: "LONG" | "SHORT";
    timestampMs: number;
  }>,
  watermarkMs: number | null,
  nowMs: number
): { punches: SonarPunch[]; watermarkMs: number } {
  let maxTs = watermarkMs ?? 0;
  for (const item of items) {
    // Watermark yalnız GERÇEK (gelecekte olmayan) olaylarla ilerler; gelecek damgalı bozuk bir
    // olay watermark'ı ileri taşıyıp sonraki gerçek likidasyonları susturamaz.
    if (!Number.isFinite(item.timestampMs)) continue;
    if (item.timestampMs > nowMs) continue;
    if (item.timestampMs > maxTs) maxTs = item.timestampMs;
  }

  if (watermarkMs === null) {
    return { punches: [], watermarkMs: maxTs };
  }

  const punches: SonarPunch[] = [];
  for (const item of items) {
    if (!(item.timestampMs > watermarkMs)) continue;
    // Gelecek zaman damgası reddedilir: saat kayması/hatalı olay "yeni likidasyon" sayılamaz.
    if (!(item.timestampMs <= nowMs)) continue;
    if (nowMs - item.timestampMs > SONAR_FRESH_WINDOW_MS) continue;
    if (!Number.isFinite(item.notionalUsdt) || item.notionalUsdt < SONAR_MIN_NOTIONAL_USDT) continue;
    punches.push({
      id: item.id,
      symbol: item.symbol,
      notionalUsdt: item.notionalUsdt,
      liquidatedSide: item.liquidatedSide,
      startedMs: item.timestampMs,
    });
  }

  punches.sort((a, b) => b.startedMs - a.startedMs);
  return { punches: punches.slice(0, SONAR_MAX_PUNCHES), watermarkMs: maxTs };
}

/** Vuruş büyüklüğüne göre dalga gücü (50K → 0.45, 1M+ → 1). */
export function sonarIntensity01(notionalUsdt: number): number {
  if (!Number.isFinite(notionalUsdt) || notionalUsdt < SONAR_MIN_NOTIONAL_USDT) return 0;
  const logMag = Math.log10(notionalUsdt / SONAR_MIN_NOTIONAL_USDT) / Math.log10(1_000_000 / SONAR_MIN_NOTIONAL_USDT);
  return Number((0.45 + clamp01(logMag) * 0.55).toFixed(3));
}

/**
 * Efektler yalnızca hareket izni varken ve düşük güç modunda DEĞİLKEN canlı çizilir.
 * `prefers-reduced-motion: reduce` veya `quality === "low"` → "static" mod (animasyonsuz iz).
 */
export function resolveBattleRoomEffectMode(
  quality: string | null | undefined,
  prefersReducedMotion: boolean
): "sweep" | "static" {
  if (prefersReducedMotion) return "static";
  if (quality === "low") return "static";
  return "sweep";
}
