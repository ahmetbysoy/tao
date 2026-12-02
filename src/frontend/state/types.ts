/**
 * D2.1 — Oda modülleriyle paylaşılan yardımcı tipler.
 *
 * `LiqStats` daha önce App.tsx içinde tanımlıydı; `RoomPiyasa` prop sözleşmesinde
 * kullanıldığı için buraya taşındı. App.tsx artık buradan import ediyor.
 */
export interface LiqStats {
  cumulativeUsdt: number;
  eventCount: number;
  impactCount: number;
  whaleCount: number;
}

export interface LiveEquityPoint {
  tefeci_profit: number;
  total_debt_owed: number;
  total_trader_equity: number;
  total_unrealized_pnl: number;
}

export interface PlayerSeatTotals {
  openPnl: number;
  lockedMargin: number;
  totalEquity: number;
}

/** Bildirim yığını öğesi (App.tsx'ten taşındı; oda modülleri `addToast` tipinde kullanıyor). */
export interface ToastItem {
  id: number;
  title: string;
  message: string;
  tone: "danger" | "gold" | "success" | "info";
}
