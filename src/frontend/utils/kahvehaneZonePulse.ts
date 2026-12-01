/**
 * TODO-VIS-018 — Yeraltı Kahvehanesi Bölge Yoğunluk Nabzı.
 *
 * Turns the 4 zone cards into the interactive navigator of the 2.5D table.
 * Every pulse is derived from REAL room telemetry (open positions, overdue debts,
 * recent liquidations, net open PnL, max leverage) — ZERO mock activity, ZERO
 * `Math.random()`, and a deterministic focus-target picker.
 */

export type KahvehaneZoneId =
  | "likidasyon_cukuru"
  | "tefeci_masasi"
  | "kaldirac_masasi"
  | "cay_ocagi";

export const KAHVEHANE_ZONE_IDS: readonly KahvehaneZoneId[] = [
  "kaldirac_masasi",
  "tefeci_masasi",
  "likidasyon_cukuru",
  "cay_ocagi",
];

export type ZonePulseTier = "quiet" | "warm" | "hot" | "critical";

export interface ZoneActivityStats {
  occupantCount: number;
  openPositions: number;
  overdueDebts: number;
  recentLiquidations: number;
  netPnlUsd: number;
  maxLeverage: number;
}

export interface ZonePulse {
  /** 0 → tamamen sakin masa, 1 → kaynayan bölge. */
  intensity01: number;
  tier: ZonePulseTier;
  /** Real count of live events behind the glow (never a decorative constant). */
  liveEvents: number;
  label: string;
  ringColor: string;
  glowShadow: string;
}

export interface ZoneFocusCandidate {
  traderId: string;
  positions: number;
  absPnlUsd: number;
  overdueDebts: number;
  maxLeverage: number;
}

export function computeZonePulse(stats: ZoneActivityStats): ZonePulse {
  const leverageBoost =
    stats.maxLeverage >= 50 ? 0.18 : stats.maxLeverage >= 20 ? 0.1 : stats.maxLeverage > 0 ? 0.04 : 0;
  const intensity = Math.max(
    0,
    Math.min(
      1,
      stats.openPositions * 0.16 +
        stats.overdueDebts * 0.22 +
        stats.recentLiquidations * 0.3 +
        Math.min(Math.abs(stats.netPnlUsd), 480) / 240 +
        leverageBoost
    )
  );

  const tier: ZonePulseTier =
    intensity >= 0.8 ? "critical" : intensity >= 0.5 ? "hot" : intensity >= 0.22 ? "warm" : "quiet";

  const ringColor =
    tier === "critical"
      ? "rgba(248, 113, 113, 0.85)"
      : tier === "hot"
      ? "rgba(251, 146, 60, 0.8)"
      : tier === "warm"
      ? "rgba(251, 191, 36, 0.65)"
      : "rgba(63, 63, 70, 0.65)";

  const glowAlpha = 0.12 + intensity * 0.38;
  const glowShadow =
    tier === "quiet"
      ? "inset 0 0 0 1px rgba(63, 63, 70, 0.55)"
      : `inset 0 0 0 1px ${ringColor}, 0 0 ${Math.round(10 + intensity * 22)}px ${
          tier === "critical"
            ? `rgba(248, 113, 113, ${glowAlpha.toFixed(3)})`
            : tier === "hot"
            ? `rgba(251, 146, 60, ${glowAlpha.toFixed(3)})`
            : `rgba(251, 191, 36, ${glowAlpha.toFixed(3)})`
        }`;

  const liveEvents = stats.openPositions + stats.overdueDebts + stats.recentLiquidations;
  const label =
    liveEvents === 0
      ? "sakin masa"
      : `${liveEvents} canlı olay${
          stats.overdueDebts > 0 ? ` · ${stats.overdueDebts} vadesi geçen` : ""
        }`;

  return { intensity01: intensity, tier, liveEvents, label, ringColor, glowShadow };
}

/**
 * Deterministic "where does this zone click send the camera" resolver.
 * Highest live activity wins; `traderId` lexical tie-break keeps it reproducible.
 */
export function pickZoneFocusTarget(
  candidates: readonly ZoneFocusCandidate[]
): string | null {
  let best: ZoneFocusCandidate | null = null;
  let bestScore = -1;
  for (const candidate of candidates) {
    const score =
      candidate.positions * 3 +
      candidate.overdueDebts * 4 +
      Math.min(candidate.absPnlUsd, 600) / 100 +
      candidate.maxLeverage / 25;
    if (score > bestScore + 1e-9) {
      best = candidate;
      bestScore = score;
    } else if (Math.abs(score - bestScore) <= 1e-9 && best && candidate.traderId < best.traderId) {
      best = candidate;
      bestScore = score;
    }
  }
  return best ? best.traderId : null;
}
