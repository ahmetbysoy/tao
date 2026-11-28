import { TraderRow } from "./supabase";

export type TraderExpression =
  | "idle"
  | "fear"
  | "profit"
  | "tilt"
  | "liquidated"
  | "talking";

const CORE_TRADER_IDS = new Set(["selo", "mehmet", "nuri", "kemal", "sevil"]);

export const CIRAK_AVATAR_SRC = "/avatars/cirak.webp";
export const TEFECI_AVATAR_SRC = "/avatars/tefeci.webp";

/**
 * Returns true when a trader is in active Fear Mode (Çırak dispatched), panicked, or busted.
 */
export function isTraderInFearVisualState(
  trader?: Pick<TraderRow, "mood" | "fear_trades_remaining"> | null
): boolean {
  if (!trader) return false;
  return (
    Number(trader.fear_trades_remaining ?? 0) > 0 ||
    trader.mood === "panicked" ||
    trader.mood === "busted"
  );
}

/**
 * FAZ C1: Deterministic 6-State Character Emotion State Machine.
 * Priority: talking > liquidated > fear > tilt > profit > idle.
 */
export function resolveTraderExpression(params: {
  trader?: Pick<TraderRow, "mood" | "fear_trades_remaining" | "balance"> | null;
  openPnl?: number;
  recentlyLiquidated?: boolean;
  isSpeaking?: boolean;
}): TraderExpression {
  if (params.isSpeaking) return "talking";
  if (params.recentlyLiquidated || params.trader?.mood === "busted") return "liquidated";
  if (isTraderInFearVisualState(params.trader)) return "fear";
  if ((params.openPnl ?? 0) <= -75 || params.trader?.mood === "angry") return "tilt";
  if ((params.openPnl ?? 0) >= 45 || params.trader?.mood === "euphoric") return "profit";
  return "idle";
}

export const EXPRESSION_RING_STYLES: Record<
  TraderExpression,
  { borderClass: string; badgeText: string; badgeClass: string }
> = {
  idle: {
    borderClass: "border-zinc-700/80",
    badgeText: "AKTİF",
    badgeClass: "bg-zinc-800 text-zinc-300",
  },
  profit: {
    borderClass: "border-emerald-400/90",
    badgeText: "KÂRDA",
    badgeClass: "bg-emerald-500/20 text-emerald-300",
  },
  fear: {
    borderClass: "border-yellow-400",
    badgeText: "KORKU",
    badgeClass: "bg-yellow-500/20 text-yellow-200",
  },
  tilt: {
    borderClass: "border-orange-500/90",
    badgeText: "TİLT",
    badgeClass: "bg-orange-500/20 text-orange-200",
  },
  liquidated: {
    borderClass: "border-red-500",
    badgeText: "LİKİDE",
    badgeClass: "bg-red-600/30 text-red-200",
  },
  talking: {
    borderClass: "border-amber-400",
    badgeText: "KONUŞUYOR",
    badgeClass: "bg-amber-500/25 text-amber-200",
  },
};

/**
 * Dynamically maps character + expression to its dedicated WebP portrait.
 * Uses fear variants immediately where available and normal portrait as guaranteed fallback.
 */
export function getTraderAvatarSrc(
  traderId: string,
  fearOrPanicked: boolean,
  expression?: TraderExpression
): string {
  if (traderId === "tefeci") return TEFECI_AVATAR_SRC;
  if (traderId === "cirak") return CIRAK_AVATAR_SRC;
  const resolvedExp: TraderExpression =
    expression ?? (fearOrPanicked ? "fear" : "idle");

  if (!CORE_TRADER_IDS.has(traderId)) {
    return TEFECI_AVATAR_SRC;
  }
  if (resolvedExp === "liquidated") {
    return `/avatars/${traderId}_liquidated.webp`;
  }
  if (resolvedExp === "profit") {
    return `/avatars/${traderId}_profit.webp`;
  }
  if (resolvedExp === "fear" || resolvedExp === "tilt") {
    return `/avatars/${traderId}_fear.webp`;
  }
  return `/avatars/${traderId}.webp`;
}
