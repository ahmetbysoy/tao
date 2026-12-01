/**
 * TODO-VIS-019 — Bileşik Faiz Akış Görselleştirmesi (yalnızca SUNUM katmanı).
 *
 * ÖNEMLİ: Burada hiçbir faiz/bileşik faiz matematiği YENİDEN YAZILMAZ. Tüm sayılar
 * `debtEndurance.ts::computeDebtEndurance` (yani `src/backend/tur2_engine.py`'nin birebir
 * TypeScript aynası) tarafından üretilen GERÇEK `DebtEnduranceSnapshot`'tan gelir; bu dosya
 * yalnızca o gerçek burn-rate / baskı / gecikme değerlerini SVG akış hızına çevirir.
 *
 * Deterministik: ZERO `Math.random()`, ZERO sahte faiz, ZERO sabit süre.
 */

import type { DebtEnduranceSnapshot } from "./debtEndurance";

export type DebtFlowTier = "idle" | "slow" | "warm" | "hot" | "overdue";

export interface DebtInterestFlow {
  tier: DebtFlowTier;
  /** SVG `stroke-dashoffset` animasyon süresi (sn). `idle` ise 0 → animasyon yok. */
  dashDurationSec: number;
  /** Tefeci kasasına akan altın parçacığın tur süresi (sn). */
  pulseDurationSec: number;
  /** Kesikli çizgi deseni (gerçek akış hızına göre kısalır/uzar). */
  dashPattern: string;
  intensity01: number;
  strokeColor: string;
  /** Gerçek bileşik faiz burn rate (USDT/dk) — motordan geldiği gibi. */
  burnRatePerMin: number;
  /** Burn rate'in borca oranı (%/dk) — akış hızının asıl sürücüsü. */
  burnPctPerMin: number;
  owedUsdt: number;
  pressurePct: number;
  isOverdue: boolean;
  label: string;
}

const TIER_COLORS: Record<DebtFlowTier, string> = {
  idle: "#3f3f46",
  slow: "#a16207",
  warm: "#f59e0b",
  hot: "#f97316",
  overdue: "#ef4444",
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Gerçek `DebtEnduranceSnapshot` → SVG akış parametreleri.
 * Aynı borç için `interest_rate` iki katına çıkarsa `burnRatePerMin` iki katına çıkar ve
 * akış süresi kısalır: görsel hız doğrudan gerçek bileşik faizden türetilir.
 */
export function computeDebtInterestFlow(snapshot: DebtEnduranceSnapshot): DebtInterestFlow {
  const owedUsdt = Math.max(0, Number(snapshot.owedUsdt) || 0);
  const burnRatePerMin = Math.max(0, Number(snapshot.burnRatePerMin) || 0);
  const pressurePct = clamp(Number(snapshot.pressurePct) || 0, 0, 100);

  if (owedUsdt <= 0) {
    return {
      tier: "idle",
      dashDurationSec: 0,
      pulseDurationSec: 0,
      dashPattern: "0 0",
      intensity01: 0,
      strokeColor: TIER_COLORS.idle,
      burnRatePerMin,
      burnPctPerMin: 0,
      owedUsdt,
      pressurePct: 0,
      isOverdue: false,
      label: "Akış yok · temiz sicil",
    };
  }

  const burnPctPerMin = clamp((burnRatePerMin / owedUsdt) * 100, 0, 100);
  const isOverdue = Boolean(snapshot.isOverdue);

  const tier: DebtFlowTier = isOverdue
    ? "overdue"
    : pressurePct >= 70 || burnPctPerMin >= 20
    ? "hot"
    : pressurePct >= 35 || burnPctPerMin >= 8
    ? "warm"
    : "slow";

  // Hız sürücüsü: gerçek %/dk burn + gerçek baskı + gecikme cezası.
  const speedFactor = clamp(0.55 + burnPctPerMin / 3 + pressurePct / 90 + (isOverdue ? 1.15 : 0), 0.55, 4);
  const dashDurationSec = Number(clamp(2.4 / speedFactor, 0.45, 2.4).toFixed(2));
  const pulseDurationSec = Number(clamp(dashDurationSec * 1.05, 0.5, 2.6).toFixed(2));
  const intensity01 = Number(
    clamp(burnPctPerMin / 28 + (pressurePct / 100) * 0.4 + (isOverdue ? 0.22 : 0), 0.08, 1).toFixed(3)
  );

  const dashPattern = isOverdue ? "9 6" : speedFactor >= 2.2 ? "6 6" : "7 9";

  return {
    tier,
    dashDurationSec,
    pulseDurationSec,
    dashPattern,
    intensity01,
    strokeColor: TIER_COLORS[tier],
    burnRatePerMin,
    burnPctPerMin: Number(burnPctPerMin.toFixed(2)),
    owedUsdt,
    pressurePct,
    isOverdue,
    label: `$${burnRatePerMin.toFixed(2)}/dk bileşik · %${burnPctPerMin.toFixed(1)}/dk`,
  };
}

/** Kesikli çizgi deseninin periyodu (dash + gap) — SVG animasyon hedefi için. */
export function dashPatternPeriod(pattern: string): number {
  const parts = pattern
    .split(" ")
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (parts.length === 0) return 0;
  return parts.reduce((acc, n) => acc + n, 0);
}
