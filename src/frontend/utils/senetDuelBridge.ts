/**
 * TODO-VIS-018 — Senet Düellosu → 2.5D Masa Köprüsü.
 *
 * Reuses the SINGLE existing Supabase Realtime `senet_duels` subscription that already lives in
 * `KahvehaneSocialDeck` and projects the genuinely ACTIVE duel onto the 2.5D kahvehane table.
 * Strictly deterministic: ZERO mock duels, ZERO `Math.random()`, ZERO hardcoded trader stats.
 */

import type { DuelSide, DuelSymbol, SenetDuelRow } from "./kahvehaneSocial";

/** Last N seconds of an active duel render the golden "son saniyeler" pulse. */
export const DUEL_GOLDEN_PULSE_WINDOW_SEC = 10;

export interface DuelStageBanner {
  duelId: string;
  symbol: DuelSymbol;
  symbolShort: string;
  stakePts: number;
  totalSec: number;
  startedAtMs: number;
  endsAtMs: number;
  creatorNickname: string;
  creatorSide: DuelSide;
  challengerNickname: string | null;
  challengerSide: DuelSide | null;
  entryPrice: number | null;
  /** Live mark-price delta vs. the real locked entry price (null until Binance tick arrives). */
  priceDeltaPct: number | null;
}

export interface DuelStageCountdown {
  remainingSec: number;
  elapsedSec: number;
  /** 0 → duel just started, 1 → duel window fully elapsed. */
  progress01: number;
  /** True only during the final `DUEL_GOLDEN_PULSE_WINDOW_SEC` seconds. */
  goldenPulse: boolean;
  expired: boolean;
}

function toMs(value: string | null | undefined): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Picks the duel that genuinely belongs on the table right now: `ACTIVE`, with a real
 * `ends_at` still in the future. Most urgent (earliest `ends_at`) wins so the table never
 * shows two duels at once; fully deterministic tie-break on `id`.
 */
export function selectActiveStageDuel(
  rows: readonly SenetDuelRow[],
  nowMs: number
): SenetDuelRow | null {
  let selected: SenetDuelRow | null = null;
  let selectedEndsMs = Number.POSITIVE_INFINITY;
  for (const row of rows) {
    if (!row || row.status !== "ACTIVE") continue;
    if (!row.ends_at) continue;
    const endsMs = toMs(row.ends_at);
    if (endsMs <= nowMs) continue;
    const isEarlier = endsMs < selectedEndsMs;
    const isTieBreak = endsMs === selectedEndsMs && Boolean(selected) && row.id < selected!.id;
    if (isEarlier || isTieBreak) {
      selected = row;
      selectedEndsMs = endsMs;
    }
  }
  return selected;
}

/**
 * Builds the immutable banner payload pushed into `IsometricKahvehaneCanvas`.
 * Returns `null` when there is no genuinely live duel — so the table stays perfectly clean.
 */
export function buildDuelStageBanner(
  duel: SenetDuelRow | null | undefined,
  options: { nowMs: number; livePrice?: number }
): DuelStageBanner | null {
  if (!duel || duel.status !== "ACTIVE" || !duel.ends_at) return null;
  const endsAtMs = toMs(duel.ends_at);
  if (endsAtMs <= options.nowMs) return null;

  const totalSec = Math.max(1, Math.round(Number(duel.duration_sec) || 60));
  const startedAtMs = toMs(duel.started_at) || endsAtMs - totalSec * 1000;
  const entryPrice =
    duel.entry_price !== null && duel.entry_price !== undefined ? Number(duel.entry_price) : null;
  const livePrice = Number(options.livePrice ?? 0);
  const priceDeltaPct =
    entryPrice && entryPrice > 0 && livePrice > 0
      ? ((livePrice - entryPrice) / entryPrice) * 100
      : null;

  return {
    duelId: duel.id,
    symbol: duel.symbol,
    symbolShort: duel.symbol.replace("USDT", ""),
    stakePts: Number(duel.stake_pts) || 0,
    totalSec,
    startedAtMs,
    endsAtMs,
    creatorNickname: duel.creator_nickname,
    creatorSide: duel.creator_side,
    challengerNickname: duel.challenger_nickname,
    challengerSide: duel.challenger_side,
    entryPrice,
    priceDeltaPct,
  };
}

/** Pure, allocation-free countdown recomputation (drives the 1s banner ticker). */
export function recomputeDuelCountdown(
  banner: DuelStageBanner,
  nowMs: number
): DuelStageCountdown {
  const remainingMs = Math.max(0, banner.endsAtMs - nowMs);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const elapsedSec = Math.max(0, Math.min(banner.totalSec, banner.totalSec - remainingSec));
  const progress01 = banner.totalSec > 0 ? clamp01(elapsedSec / banner.totalSec) : 1;
  return {
    remainingSec,
    elapsedSec,
    progress01,
    goldenPulse: remainingSec > 0 && remainingSec <= DUEL_GOLDEN_PULSE_WINDOW_SEC,
    expired: remainingMs <= 0,
  };
}

/** Screen-reader / Playwright friendly one-liner telemetry string. */
export function describeDuelStageBanner(
  banner: DuelStageBanner,
  countdown: DuelStageCountdown
): string {
  const left = `${banner.creatorNickname} ${banner.creatorSide}`;
  const right = banner.challengerNickname
    ? `${banner.challengerNickname} ${banner.challengerSide ?? ""}`.trim()
    : "rakip bekleniyor";
  return `Masa düellosu: ${banner.symbolShort} ${banner.stakePts} puan, ${left} - ${right}, ${countdown.remainingSec} saniye`;
}
