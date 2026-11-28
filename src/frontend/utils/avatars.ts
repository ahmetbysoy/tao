import { TraderRow } from "./supabase";

export type TraderExpression =
  | "idle"
  | "fear"
  | "profit"
  | "tilt"
  | "liquidated"
  | "talking";

export type MouthState = "closed" | "half" | "open";

const CORE_TRADER_IDS = new Set(["selo", "mehmet", "nuri", "kemal", "sevil"]);
/** Characters with pixel-aligned _talk_half.webp and _talk_open.webp lip-sync sprite frames. */
export const LIPSYNC_FRAME_IDS = new Set([
  "selo",
  "mehmet",
  "nuri",
  "kemal",
  "sevil",
  "tefeci",
]);

export const CIRAK_AVATAR_SRC = "/avatars/cirak.webp";
export const CIRAK_RAID_AVATAR_SRC = "/avatars/cirak_raid.webp";
export const TEFECI_AVATAR_SRC = "/avatars/tefeci.webp";
export const TEFECI_ANGRY_AVATAR_SRC = "/avatars/tefeci_angry.webp";
export const TEFECI_COLLECT_AVATAR_SRC = "/avatars/tefeci_collect.webp";

const preloadedLipSync = new Set<string>();

/**
 * Pre-decode lip-sync mouth frames for a speaker so frame swaps happen with 0ms flicker.
 */
export function preloadLipSyncFrames(traderId: string): void {
  if (typeof window === "undefined") return;
  if (!LIPSYNC_FRAME_IDS.has(traderId) || preloadedLipSync.has(traderId)) return;
  preloadedLipSync.add(traderId);
  for (const suffix of ["", "_talk_half", "_talk_open"]) {
    const img = new Image();
    img.decoding = "async";
    img.src = `/avatars/${traderId}${suffix}.webp`;
  }
}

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
 */
export function getTraderAvatarSrc(
  traderId: string,
  fearOrPanicked: boolean,
  expression?: TraderExpression
): string {
  const resolvedExp: TraderExpression =
    expression ?? (fearOrPanicked ? "fear" : "idle");

  if (traderId === "tefeci") {
    if (resolvedExp === "profit") return TEFECI_COLLECT_AVATAR_SRC;
    if (resolvedExp === "fear" || resolvedExp === "tilt" || resolvedExp === "liquidated") {
      return TEFECI_ANGRY_AVATAR_SRC;
    }
    return TEFECI_AVATAR_SRC;
  }
  if (traderId === "cirak") {
    if (resolvedExp === "fear" || resolvedExp === "tilt" || resolvedExp === "liquidated") {
      return CIRAK_RAID_AVATAR_SRC;
    }
    return CIRAK_AVATAR_SRC;
  }

  if (!CORE_TRADER_IDS.has(traderId)) {
    return TEFECI_AVATAR_SRC;
  }
  if (resolvedExp === "liquidated") {
    return `/avatars/${traderId}_liquidated.webp`;
  }
  if (resolvedExp === "profit") {
    return `/avatars/${traderId}_profit.webp`;
  }
  if (resolvedExp === "tilt") {
    return `/avatars/${traderId}_tilt.webp`;
  }
  if (resolvedExp === "fear") {
    return `/avatars/${traderId}_fear.webp`;
  }
  return `/avatars/${traderId}.webp`;
}

/**
 * FAZ C2: Pixel-aligned Lip-Sync Frame Resolver.
 * Returns base / _talk_half / _talk_open portrait while speaking so mouth animates with 0px head jitter.
 */
export function getTraderLipSyncSrc(
  traderId: string,
  mouthState: MouthState,
  fearOrPanicked = false,
  expression?: TraderExpression
): string {
  if (mouthState !== "closed" && LIPSYNC_FRAME_IDS.has(traderId)) {
    return mouthState === "open"
      ? `/avatars/${traderId}_talk_open.webp`
      : `/avatars/${traderId}_talk_half.webp`;
  }
  return getTraderAvatarSrc(traderId, fearOrPanicked, expression);
}
