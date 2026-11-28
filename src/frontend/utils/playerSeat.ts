/**
 * Wave 4C: Live 6th Seat ("Masaya Sen de Otur") Paper-Trading Engine.
 * Runs 100% on real live Binance Futures mark prices with exact isolated liquidation math
 * (0.04% taker fee + 0.5% maintenance margin — identical to the 5 AI bots).
 */

export type SeatSymbol = "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
export type SeatSide = "LONG" | "SHORT";
export type PlayerAvatarId =
  | "player_baron"
  | "player_sniper"
  | "player_kabadayi"
  | "player_kahin";

export interface PlayerAvatarOption {
  id: PlayerAvatarId;
  label: string;
  role: string;
  src: string;
  ringClass: string;
}

export const PLAYER_AVATAR_OPTIONS: PlayerAvatarOption[] = [
  {
    id: "player_baron",
    label: "Gece Baronu",
    role: "Soğukkanlı Stratejist",
    src: "/avatars/player_baron.webp",
    ringClass: "border-amber-400/80 ring-amber-400/40",
  },
  {
    id: "player_sniper",
    label: "Fitil Keskin",
    role: "Gece Avcısı",
    src: "/avatars/player_sniper.webp",
    ringClass: "border-cyan-400/80 ring-cyan-400/40",
  },
  {
    id: "player_kabadayi",
    label: "Mahalle Ağası",
    role: "Kasa Hakimi",
    src: "/avatars/player_kabadayi.webp",
    ringClass: "border-red-400/80 ring-red-400/40",
  },
  {
    id: "player_kahin",
    label: "Tahta Kâhini",
    role: "Emir Defteri Kâhini",
    src: "/avatars/player_kahin.webp",
    ringClass: "border-emerald-400/80 ring-emerald-400/40",
  },
];

export function isValidPlayerAvatarId(val: unknown): val is PlayerAvatarId {
  return (
    val === "player_baron" ||
    val === "player_sniper" ||
    val === "player_kabadayi" ||
    val === "player_kahin"
  );
}

export function getPlayerAvatarSrc(id?: PlayerAvatarId): string {
  const safeId: PlayerAvatarId = isValidPlayerAvatarId(id) ? id : "player_baron";
  return `/avatars/${safeId}.webp`;
}

export interface PlayerSeatPosition {
  id: string;
  symbol: SeatSymbol;
  side: SeatSide;
  leverage: number;
  marginUsdt: number;
  entryPrice: number;
  liquidationPrice: number;
  openedAtMs: number;
}

export interface PlayerSeatState {
  seated: boolean;
  nickname: string;
  avatarId: PlayerAvatarId;
  balance: number;
  realizedPnl: number;
  wins: number;
  losses: number;
  liquidations: number;
  positions: PlayerSeatPosition[];
}

export const TAKER_FEE_RATE = 0.0004;
export const MAINT_MARGIN_RATE = 0.005;
export const STARTING_SEAT_BALANCE = 1000;
const STORAGE_KEY = "tao_player_seat_v1";

export function calcIsolatedLiquidationPrice(
  entryPrice: number,
  side: SeatSide,
  leverage: number
): number {
  const safeLev = Math.max(1, leverage);
  const invLev = 1 / safeLev;
  if (side === "LONG") {
    return entryPrice * Math.max(0.01, 1 - invLev + MAINT_MARGIN_RATE);
  }
  return entryPrice * (1 + invLev - MAINT_MARGIN_RATE);
}

export function computePlayerPositionPnl(
  pos: PlayerSeatPosition,
  markPrice: number
): number {
  if (!markPrice || markPrice <= 0 || !pos.entryPrice) return 0;
  const notional = pos.marginUsdt * pos.leverage;
  const qty = notional / pos.entryPrice;
  const raw =
    pos.side === "LONG"
      ? (markPrice - pos.entryPrice) * qty
      : (pos.entryPrice - markPrice) * qty;
  const closeFee = qty * markPrice * TAKER_FEE_RATE;
  return raw - closeFee;
}

export function computePlayerSeatTotals(
  state: PlayerSeatState,
  livePrices: Record<string, number>
): { openPnl: number; lockedMargin: number; totalEquity: number } {
  let openPnl = 0;
  let lockedMargin = 0;
  for (const p of state.positions) {
    lockedMargin += p.marginUsdt;
    const mark = livePrices[p.symbol] || p.entryPrice;
    openPnl += computePlayerPositionPnl(p, mark);
  }
  return {
    openPnl,
    lockedMargin,
    totalEquity: state.balance + lockedMargin + openPnl,
  };
}

export function openPlayerPosition(
  state: PlayerSeatState,
  params: {
    symbol: SeatSymbol;
    side: SeatSide;
    leverage: number;
    marginUsdt: number;
    livePrice: number;
  }
): { next: PlayerSeatState; error?: string; opened?: PlayerSeatPosition } {
  if (!params.livePrice || params.livePrice <= 0) {
    return { next: state, error: "Canlı Binance fiyatı henüz gelmedi." };
  }
  if (state.positions.length >= 3) {
    return { next: state, error: "Aynı anda en fazla 3 açık pozisyon tutabilirsin." };
  }
  const margin = Math.min(params.marginUsdt, state.balance);
  if (margin < 25) {
    return { next: state, error: "Yetersiz serbest bakiye (en az $25 gerekli)." };
  }
  const notional = margin * params.leverage;
  const openFee = notional * TAKER_FEE_RATE;
  if (state.balance < margin + openFee) {
    return { next: state, error: "Komisyon dahil serbest bakiye yetersiz." };
  }

  const pos: PlayerSeatPosition = {
    id: `seat-${Date.now()}-${params.symbol}`,
    symbol: params.symbol,
    side: params.side,
    leverage: params.leverage,
    marginUsdt: margin,
    entryPrice: params.livePrice,
    liquidationPrice: calcIsolatedLiquidationPrice(
      params.livePrice,
      params.side,
      params.leverage
    ),
    openedAtMs: Date.now(),
  };

  return {
    opened: pos,
    next: {
      ...state,
      seated: true,
      balance: Math.max(0, state.balance - margin - openFee),
      realizedPnl: state.realizedPnl - openFee,
      positions: [...state.positions, pos],
    },
  };
}

export function closePlayerPosition(
  state: PlayerSeatState,
  positionId: string,
  livePrice: number
): { next: PlayerSeatState; closedPnl: number; closedPos?: PlayerSeatPosition } {
  const pos = state.positions.find((p) => p.id === positionId);
  if (!pos || !livePrice || livePrice <= 0) {
    return { next: state, closedPnl: 0 };
  }
  const pnl = computePlayerPositionPnl(pos, livePrice);
  const returned = Math.max(0, pos.marginUsdt + pnl);
  const netDelta = returned - pos.marginUsdt;
  return {
    closedPos: pos,
    closedPnl: netDelta,
    next: {
      ...state,
      balance: state.balance + returned,
      realizedPnl: state.realizedPnl + netDelta,
      wins: state.wins + (netDelta > 0 ? 1 : 0),
      losses: state.losses + (netDelta <= 0 ? 1 : 0),
      positions: state.positions.filter((p) => p.id !== positionId),
    },
  };
}

/**
 * Checks all open player positions against real live mark prices for isolated liquidation.
 */
export function checkPlayerLiquidations(
  state: PlayerSeatState,
  livePrices: Record<string, number>
): { next: PlayerSeatState; liquidated: PlayerSeatPosition[] } {
  if (state.positions.length === 0) return { next: state, liquidated: [] };
  const surviving: PlayerSeatPosition[] = [];
  const liquidated: PlayerSeatPosition[] = [];

  for (const pos of state.positions) {
    const mark = livePrices[pos.symbol];
    if (!mark || mark <= 0) {
      surviving.push(pos);
      continue;
    }
    const isLiq =
      (pos.side === "LONG" && mark <= pos.liquidationPrice) ||
      (pos.side === "SHORT" && mark >= pos.liquidationPrice);
    if (isLiq) {
      liquidated.push(pos);
    } else {
      surviving.push(pos);
    }
  }

  if (liquidated.length === 0) return { next: state, liquidated: [] };
  const totalLostMargin = liquidated.reduce((s, p) => s + p.marginUsdt, 0);
  return {
    liquidated,
    next: {
      ...state,
      realizedPnl: state.realizedPnl - totalLostMargin,
      losses: state.losses + liquidated.length,
      liquidations: state.liquidations + liquidated.length,
      positions: surviving,
    },
  };
}

export function loadPlayerSeat(): PlayerSeatState {
  const def: PlayerSeatState = {
    seated: false,
    nickname: "Misafir Reis",
    avatarId: "player_baron",
    balance: STARTING_SEAT_BALANCE,
    realizedPnl: 0,
    wins: 0,
    losses: 0,
    liquidations: 0,
    positions: [],
  };
  if (typeof window === "undefined") return def;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<PlayerSeatState>;
    return {
      seated: Boolean(p.seated),
      nickname: typeof p.nickname === "string" && p.nickname.trim() ? p.nickname.slice(0, 20) : def.nickname,
      avatarId: isValidPlayerAvatarId(p.avatarId) ? p.avatarId : def.avatarId,
      balance: Number.isFinite(Number(p.balance)) ? Math.max(0, Number(p.balance)) : STARTING_SEAT_BALANCE,
      realizedPnl: Number.isFinite(Number(p.realizedPnl)) ? Number(p.realizedPnl) : 0,
      wins: Math.max(0, Number(p.wins ?? 0) || 0),
      losses: Math.max(0, Number(p.losses ?? 0) || 0),
      liquidations: Math.max(0, Number(p.liquidations ?? 0) || 0),
      positions: Array.isArray(p.positions) ? p.positions : [],
    };
  } catch {
    return def;
  }
}

export function savePlayerSeat(state: PlayerSeatState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}
