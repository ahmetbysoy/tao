// TAO Visual Intelligence Revolution — Pure Deterministic Quant Analytics Engine.
// Exact TypeScript mirror of src/backend/quant_analytics.py (zero randomness, zero synthetic data).

import { HistoricalCandle } from "./candleReplay";
import { LiveLiquidationItem } from "./liquidation";
import { DebtRow, EventRow, PositionRow, TraderRow } from "./supabase";

export interface TimeValuePoint {
  timeSec: number;
  value: number;
}

/**
 * Exponential Moving Average (EMA) over ascending historical OHLCV candles.
 */
export function computeEMA(
  candles: HistoricalCandle[],
  period: number
): TimeValuePoint[] {
  if (candles.length === 0 || period <= 0) return [];
  const k = 2 / (period + 1);
  const out: TimeValuePoint[] = [];
  let ema = candles[0].close;

  for (let i = 0; i < candles.length; i++) {
    const close = candles[i].close;
    ema = i === 0 ? close : close * k + ema * (1 - k);
    out.push({
      timeSec: Math.floor(candles[i].ts / 1000),
      value: Number(ema.toFixed(6)),
    });
  }
  return out;
}

/**
 * Cumulative Session Volume-Weighted Average Price (VWAP).
 * Uses typical price (H+L+C)/3 weighted by actual exchange candle volume.
 */
export function computeVWAP(candles: HistoricalCandle[]): TimeValuePoint[] {
  if (candles.length === 0) return [];
  let cumPV = 0;
  let cumVol = 0;
  const out: TimeValuePoint[] = [];

  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(0, c.volume);
    cumPV += typical * vol;
    cumVol += vol;
    const vwap = cumVol > 0 ? cumPV / cumVol : typical;
    out.push({
      timeSec: Math.floor(c.ts / 1000),
      value: Number(vwap.toFixed(6)),
    });
  }
  return out;
}

/**
 * Realized sample volatility (%) from log-returns over trailing window.
 */
export function computeRealizedVolatilityPct(
  candles: HistoricalCandle[],
  window = 30
): number {
  const slice = candles.slice(-Math.max(2, window));
  if (slice.length < 3) return 0;
  const rets: number[] = [];
  for (let i = 1; i < slice.length; i++) {
    if (slice[i - 1].close > 0 && slice[i].close > 0) {
      rets.push(Math.log(slice[i].close / slice[i - 1].close));
    }
  }
  if (rets.length < 2) return 0;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance =
    rets.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (rets.length - 1);
  return Number((Math.sqrt(variance) * 100).toFixed(4));
}

export interface LiquidationPriceBucket {
  priceLevel: number;
  bucketLow: number;
  bucketHigh: number;
  longLiqUsdt: number;
  shortLiqUsdt: number;
  totalUsdt: number;
  eventCount: number;
  latestTimestampMs: number;
  intensity01: number;
}

/**
 * FAZ 2.2: Aggregates REAL Binance !forceOrder@arr market liquidations into exact price buckets.
 * Strictly separates LONG vs SHORT market liquidations (never mixes simulation bots).
 */
export function bucketMarketLiquidations(params: {
  items: LiveLiquidationItem[];
  symbol: string | "ALL";
  referencePrice: number;
  bucketPct?: number;
  maxBuckets?: number;
}): LiquidationPriceBucket[] {
  const { items, symbol, referencePrice, bucketPct = 0.0025, maxBuckets = 16 } = params;
  const filtered =
    symbol === "ALL"
      ? items
      : items.filter((item) => item.symbol === symbol);
  if (filtered.length === 0) return [];

  const refPx = referencePrice > 0 ? referencePrice : filtered[0].price;
  if (refPx <= 0) return [];
  const step = Math.max(refPx * bucketPct, 0.0001);

  const map = new Map<
    number,
    {
      longLiqUsdt: number;
      shortLiqUsdt: number;
      eventCount: number;
      latestTimestampMs: number;
    }
  >();

  for (const item of filtered) {
    if (!Number.isFinite(item.price) || item.price <= 0) continue;
    const bucketIdx = Math.floor(item.price / step);
    const cur = map.get(bucketIdx) ?? {
      longLiqUsdt: 0,
      shortLiqUsdt: 0,
      eventCount: 0,
      latestTimestampMs: 0,
    };
    if (item.liquidatedSide === "LONG") cur.longLiqUsdt += item.notionalUsdt;
    else cur.shortLiqUsdt += item.notionalUsdt;
    cur.eventCount += 1;
    cur.latestTimestampMs = Math.max(cur.latestTimestampMs, item.timestampMs);
    map.set(bucketIdx, cur);
  }

  const rawBuckets = Array.from(map.entries()).map(([idx, val]) => {
    const low = idx * step;
    const high = (idx + 1) * step;
    const totalUsdt = val.longLiqUsdt + val.shortLiqUsdt;
    return {
      priceLevel: Number(((low + high) / 2).toFixed(refPx < 10 ? 4 : 2)),
      bucketLow: low,
      bucketHigh: high,
      longLiqUsdt: val.longLiqUsdt,
      shortLiqUsdt: val.shortLiqUsdt,
      totalUsdt,
      eventCount: val.eventCount,
      latestTimestampMs: val.latestTimestampMs,
      intensity01: 0,
    };
  });

  rawBuckets.sort((a, b) => b.totalUsdt - a.totalUsdt);
  const top = rawBuckets.slice(0, maxBuckets).sort((a, b) => b.priceLevel - a.priceLevel);
  const maxTotal = Math.max(1, ...top.map((b) => b.totalUsdt));
  return top.map((b) => ({
    ...b,
    intensity01: Number((b.totalUsdt / maxTotal).toFixed(4)),
  }));
}

/**
 * Pearson correlation coefficient in [-1, 1] between two equal-length series (e.g. Price vs OI).
 */
export function computePearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom <= 1e-12) return 0;
  return Number(Math.max(-1, Math.min(1, num / denom)).toFixed(4));
}

export interface TraderIntelligenceMetrics {
  traderId: string;
  nickname: string;
  archetype: string;
  balance: number;
  lockedMargin: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalEquity: number;
  roiPct: number;
  winCount: number;
  lossCount: number;
  winRatePct: number;
  liquidationCount: number;
  maxDrawdownPct: number;
  profitFactor: number;
  avgDurationSec: number;
  avgLeverage: number;
  marginUtilizationPct: number;
  nearestLiqDistancePct: number | null;
  riskScore: number; // 0..100
  adverseMoveImpact: {
    pct2: number;
    pct5: number;
    pct10: number;
  };
  equityCurve: Array<{ tsMs: number; equity: number }>;
  closedTradeCount: number;
}

const START_CAPITAL = 1000;

/**
 * FAZ 3: Computes institutional-grade performance, drawdown, profit factor, duration,
 * margin utilization, liquidation proximity, and adverse stress-test scenarios per trader.
 */
export function computeTraderIntelligence(params: {
  traders: TraderRow[];
  positions: PositionRow[];
  livePrices: Record<string, number>;
}): TraderIntelligenceMetrics[] {
  const { traders, positions, livePrices } = params;

  return traders.map((tr) => {
    const myPositions = positions.filter((p) => p.trader_id === tr.id);
    const openPos = myPositions.filter((p) => p.status === "open");
    const closedPos = myPositions
      .filter((p) => p.status !== "open")
      .sort((a, b) => Number(a.closed_at_ms ?? 0) - Number(b.closed_at_ms ?? 0));

    let lockedMargin = 0;
    let unrealizedPnl = 0;
    let nearestLiqDist: number | null = null;
    let weightedLevSum = 0;
    let impact2 = 0;
    let impact5 = 0;
    let impact10 = 0;

    for (const p of openPos) {
      const margin = Number(p.isolated_margin ?? 0);
      const lev = Number(p.leverage ?? 1);
      const entry = Number(p.entry_price ?? 0);
      const qty = Number(p.qty ?? 0);
      const liq = Number(p.liquidation_price ?? 0);
      const cur = livePrices[p.symbol] ?? entry;
      const upnl = p.side === "LONG" ? (cur - entry) * qty : (entry - cur) * qty;
      const notional = Math.abs(cur * qty);

      lockedMargin += margin;
      unrealizedPnl += upnl;
      weightedLevSum += margin * lev;

      // Adverse move scenario: cap isolated loss at -margin
      impact2 -= Math.min(margin, notional * 0.02);
      impact5 -= Math.min(margin, notional * 0.05);
      impact10 -= Math.min(margin, notional * 0.1);

      if (cur > 0 && liq > 0) {
        const distPct = (Math.abs(cur - liq) / cur) * 100;
        if (nearestLiqDist === null || distPct < nearestLiqDist) {
          nearestLiqDist = Number(distPct.toFixed(2));
        }
      }
    }

    // Reconstruct trade-by-trade cumulative equity curve & Max Drawdown %
    let runningEq = START_CAPITAL;
    let peakEq = START_CAPITAL;
    let maxDdPct = 0;
    let grossWin = 0;
    let grossLoss = 0;
    let durationSumSec = 0;
    let durationCount = 0;

    const curve: Array<{ tsMs: number; equity: number }> = [];
    for (const p of closedPos) {
      const pnl = Number(p.pnl ?? 0);
      runningEq = Math.max(0, runningEq + pnl);
      if (runningEq > peakEq) peakEq = runningEq;
      const ddPct = peakEq > 0 ? ((peakEq - runningEq) / peakEq) * 100 : 0;
      if (ddPct > maxDdPct) maxDdPct = ddPct;

      if (pnl > 0) grossWin += pnl;
      else if (pnl < 0) grossLoss += Math.abs(pnl);

      const openMs = Number(p.opened_at_ms ?? 0);
      const closeMs = Number(p.closed_at_ms ?? 0);
      if (openMs > 0 && closeMs > openMs) {
        durationSumSec += (closeMs - openMs) / 1000;
        durationCount += 1;
      }
      if (closeMs > 0) {
        curve.push({ tsMs: closeMs, equity: Number(runningEq.toFixed(2)) });
      }
    }

    const balance = Number(tr.balance ?? 0);
    const totalEquity = Math.max(0, balance + lockedMargin + unrealizedPnl);
    if (totalEquity < peakEq && peakEq > 0) {
      maxDdPct = Math.max(maxDdPct, ((peakEq - totalEquity) / peakEq) * 100);
    }
    curve.push({ tsMs: Date.now(), equity: Number(totalEquity.toFixed(2)) });

    const realizedPnl = Number(tr.realized_pnl ?? 0);
    const winCount = Number(tr.win_count ?? 0);
    const lossCount = Number(tr.loss_count ?? 0);
    const totalTrades = winCount + lossCount;
    const winRatePct = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
    const profitFactor =
      grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const roiPct = ((totalEquity - START_CAPITAL) / START_CAPITAL) * 100;
    const avgLeverage =
      lockedMargin > 0 ? weightedLevSum / lockedMargin : Number(tr.max_leverage ?? 10);
    const marginUtilizationPct =
      balance + lockedMargin > 0
        ? (lockedMargin / (balance + lockedMargin)) * 100
        : 0;

    // Composite institutional risk score 0..100
    const levRisk = Math.min(40, (avgLeverage / 75) * 40);
    const utilRisk = Math.min(25, (marginUtilizationPct / 100) * 25);
    const liqRisk =
      nearestLiqDist !== null ? Math.min(25, Math.max(0, (10 - nearestLiqDist) * 2.5)) : 0;
    const ddRisk = Math.min(10, (maxDdPct / 100) * 10);
    const riskScore = Math.round(Math.min(100, levRisk + utilRisk + liqRisk + ddRisk));

    return {
      traderId: tr.id,
      nickname: tr.nickname,
      archetype: tr.archetype,
      balance,
      lockedMargin,
      realizedPnl,
      unrealizedPnl,
      totalEquity: Number(totalEquity.toFixed(2)),
      roiPct: Number(roiPct.toFixed(2)),
      winCount,
      lossCount,
      winRatePct: Number(winRatePct.toFixed(1)),
      liquidationCount: Number(tr.liquidation_count ?? 0),
      maxDrawdownPct: Number(maxDdPct.toFixed(2)),
      profitFactor: Number(Math.min(9.99, profitFactor).toFixed(2)),
      avgDurationSec:
        durationCount > 0 ? Math.round(durationSumSec / durationCount) : 0,
      avgLeverage: Number(avgLeverage.toFixed(1)),
      marginUtilizationPct: Number(marginUtilizationPct.toFixed(1)),
      nearestLiqDistancePct: nearestLiqDist,
      riskScore,
      adverseMoveImpact: {
        pct2: Number(impact2.toFixed(2)),
        pct5: Number(impact5.toFixed(2)),
        pct10: Number(impact10.toFixed(2)),
      },
      equityCurve: curve,
      closedTradeCount: closedPos.length,
    };
  });
}

export interface TraderCapitalFlow {
  traderId: string;
  nickname: string;
  issuedPrincipal: number;
  repaidTotal: number;
  outstandingDebt: number;
  estimatedInterestIncome: number;
  enforcerCount: number;
  debtToEquityRatio: number;
}

/**
 * FAZ 4: Computes exact Tefeci ↔ Trader capital flow metrics & interest income attribution.
 */
export function computeCapitalFlows(params: {
  traders: TraderRow[];
  debts: DebtRow[];
  openPnlByTrader: Record<string, number>;
}): {
  flows: TraderCapitalFlow[];
  totalIssued: number;
  totalRepaid: number;
  totalOutstanding: number;
  totalInterestIncome: number;
} {
  const { traders, debts, openPnlByTrader } = params;
  const flows: TraderCapitalFlow[] = traders.map((tr) => {
    const myDebts = debts.filter((d) => d.trader_id === tr.id);
    const issuedPrincipal = myDebts.reduce((s, d) => s + Number(d.principal ?? 0), 0);
    const repaidTotal = myDebts.reduce((s, d) => s + Number(d.total_repaid ?? 0), 0);
    const outstandingDebt = myDebts
      .filter((d) => d.status === "aktif" || d.status === "gecikti")
      .reduce(
        (s, d) => s + Math.max(0, Number(d.principal ?? 0) - Number(d.total_repaid ?? 0)),
        0
      );
    const estimatedInterestIncome = myDebts.reduce(
      (s, d) => s + Number(d.principal ?? 0) * Number(d.interest_rate ?? 0.08),
      0
    );
    const enforcerCount = myDebts.reduce((s, d) => s + Number(d.enforcer_count ?? 0), 0);
    const eq = Math.max(
      1,
      Number(tr.balance ?? 0) + Number(openPnlByTrader[tr.id] ?? 0)
    );

    return {
      traderId: tr.id,
      nickname: tr.nickname,
      issuedPrincipal: Number(issuedPrincipal.toFixed(2)),
      repaidTotal: Number(repaidTotal.toFixed(2)),
      outstandingDebt: Number(outstandingDebt.toFixed(2)),
      estimatedInterestIncome: Number(estimatedInterestIncome.toFixed(2)),
      enforcerCount,
      debtToEquityRatio: Number((outstandingDebt / eq).toFixed(2)),
    };
  });

  return {
    flows,
    totalIssued: Number(flows.reduce((s, f) => s + f.issuedPrincipal, 0).toFixed(2)),
    totalRepaid: Number(flows.reduce((s, f) => s + f.repaidTotal, 0).toFixed(2)),
    totalOutstanding: Number(
      flows.reduce((s, f) => s + f.outstandingDebt, 0).toFixed(2)
    ),
    totalInterestIncome: Number(
      flows.reduce((s, f) => s + f.estimatedInterestIncome, 0).toFixed(2)
    ),
  };
}

export interface OiPriceDivergenceResult {
  regime:
    | "short_covering"
    | "overcrowded_long"
    | "aggressive_short"
    | "long_deleveraging"
    | "balanced";
  label: string;
  tone: "emerald" | "rose" | "amber" | "sky" | "zinc";
  priceDeltaPct: number;
  oiDeltaPct: number;
}

/**
 * FAZ 2.4: Deterministic Price vs Open Interest + Funding Divergence classifier.
 * Classifies institutional futures positioning regimes from real candle closes, OI history, and funding rate.
 */
export function classifyOiPriceDivergence(params: {
  priceDeltaPct: number;
  oiDeltaPct: number;
  fundingBps: number;
}): OiPriceDivergenceResult {
  const { priceDeltaPct, oiDeltaPct, fundingBps } = params;
  const p = Number(priceDeltaPct.toFixed(2));
  const o = Number(oiDeltaPct.toFixed(2));

  if (p >= 0.15 && o <= -0.3) {
    return {
      regime: "short_covering",
      label: "SHORT COVERING (Sıkışma)",
      tone: "emerald",
      priceDeltaPct: p,
      oiDeltaPct: o,
    };
  }
  if (p >= 0.15 && o >= 0.3 && fundingBps >= 0.8) {
    return {
      regime: "overcrowded_long",
      label: "AŞIRI LONG KALABALIĞI",
      tone: "amber",
      priceDeltaPct: p,
      oiDeltaPct: o,
    };
  }
  if (p <= -0.15 && o >= 0.3) {
    return {
      regime: "aggressive_short",
      label: "AGRESİF SHORT AÇILIŞI",
      tone: "rose",
      priceDeltaPct: p,
      oiDeltaPct: o,
    };
  }
  if (p <= -0.15 && o <= -0.3) {
    return {
      regime: "long_deleveraging",
      label: "LONG TASFİYESİ (Deleveraging)",
      tone: "sky",
      priceDeltaPct: p,
      oiDeltaPct: o,
    };
  }
  return {
    regime: "balanced",
    label: "DENGELİ REJİM",
    tone: "zinc",
    priceDeltaPct: p,
    oiDeltaPct: o,
  };
}

/**
 * Aligns each Open Interest timestamp against the nearest real OHLCV candle close
 * and computes Pearson r between real Price and real Open Interest.
 */
export function computeAlignedPriceOiCorrelation(
  candles: Array<{ ts: number; close: number }>,
  oiPoints: Array<{ tsMs: number; oiUsd: number }>
): { r: number; priceDeltaPct: number; alignedCount: number } {
  if (candles.length < 3 || oiPoints.length < 3) {
    return { r: 0, priceDeltaPct: 0, alignedCount: 0 };
  }
  const prices: number[] = [];
  const ois: number[] = [];
  for (const pt of oiPoints) {
    let best = candles[0];
    let bestDiff = Math.abs(candles[0].ts - pt.tsMs);
    for (let i = 1; i < candles.length; i++) {
      const d = Math.abs(candles[i].ts - pt.tsMs);
      if (d < bestDiff) {
        bestDiff = d;
        best = candles[i];
      }
    }
    prices.push(best.close);
    ois.push(pt.oiUsd);
  }
  const firstPx = prices[0];
  const lastPx = prices[prices.length - 1];
  const priceDeltaPct = firstPx > 0 ? ((lastPx - firstPx) / firstPx) * 100 : 0;
  return {
    r: computePearsonCorrelation(prices, ois),
    priceDeltaPct: Number(priceDeltaPct.toFixed(2)),
    alignedCount: prices.length,
  };
}

export interface BollingerPoint {
  timeSec: number;
  upper: number;
  middle: number;
  lower: number;
  bandwidthPct: number;
}

/**
 * Deterministic Bollinger Bands (default 20-period SMA ± 2σ) over real OHLCV candles.
 */
export function computeBollingerBands(
  candles: HistoricalCandle[],
  period = 20,
  stdDevMult = 2
): BollingerPoint[] {
  if (candles.length < period || period < 2) return [];
  const out: BollingerPoint[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = candles[j].close - mean;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / period);
    const upper = mean + stdDevMult * sd;
    const lower = mean - stdDevMult * sd;
    const bw = mean > 0 ? ((upper - lower) / mean) * 100 : 0;
    out.push({
      timeSec: Math.floor(candles[i].ts / 1000),
      upper: Number(upper.toFixed(6)),
      middle: Number(mean.toFixed(6)),
      lower: Number(lower.toFixed(6)),
      bandwidthPct: Number(bw.toFixed(3)),
    });
  }
  return out;
}

export interface TradeDecisionBucket {
  key: string;
  label: string;
  count: number;
  wins: number;
  winRatePct: number;
  totalPnl: number;
  avgPnl: number;
}

/**
 * FAZ 3.3: Groups closed simulation trades by real market-condition entry trigger
 * (Orderbook Imbalance, Liquidation Wick, Funding Divergence, Tilt/Human Flaw, Other).
 */
export function analyzeTradeDecisions(positions: PositionRow[]): TradeDecisionBucket[] {
  const closed = positions.filter((p) => p.status !== "open");
  const buckets = new Map<string, { label: string; count: number; wins: number; totalPnl: number }>();

  const classify = (reason: string): [string, string] => {
    const r = reason.toLowerCase();
    if (r.includes("tilt") || r.includes("hata") || r.includes("intikam") || r.includes("panik")) {
      return ["tilt_flaw", "Tilt / İnsan Hatası"];
    }
    if (r.includes("fitil") || r.includes("likidasyon") || r.includes("liq") || r.includes("wick")) {
      return ["liq_wick", "Likidasyon Fitili"];
    }
    if (r.includes("funding") || r.includes("fonlama")) {
      return ["funding_arb", "Funding Sapması"];
    }
    if (r.includes("orderbook") || r.includes("obi") || r.includes("duvar") || r.includes("tahta") || r.includes("kışkırt")) {
      return ["orderbook_flow", "Emir Defteri / OBI"];
    }
    return ["other_signal", "Genel Piyasa Sinyali"];
  };

  for (const p of closed) {
    const [key, label] = classify(`${p.reason_entry ?? ""} ${p.log_reason ?? ""}`);
    const cur = buckets.get(key) ?? { label, count: 0, wins: 0, totalPnl: 0 };
    const pnl = Number(p.pnl ?? 0);
    cur.count += 1;
    if (pnl > 0) cur.wins += 1;
    cur.totalPnl += pnl;
    buckets.set(key, cur);
  }

  return Array.from(buckets.entries())
    .map(([key, v]) => ({
      key,
      label: v.label,
      count: v.count,
      wins: v.wins,
      winRatePct: v.count > 0 ? Number(((v.wins / v.count) * 100).toFixed(1)) : 0,
      totalPnl: Number(v.totalPnl.toFixed(2)),
      avgPnl: v.count > 0 ? Number((v.totalPnl / v.count).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Extracts economic simulation timeline events (debt issuance, interest compounding,
 * collection, enforcer raids, liquidations) in reverse chronological order.
 */
export function filterEconomicTimelineEvents(events: EventRow[]): EventRow[] {
  const ECONOMIC_TYPES = new Set([
    "ISSUE_DEBT",
    "COMPOUND",
    "COLLECT_DEBT",
    "DOUBLE_INTEREST",
    "SEND_ENFORCER",
    "LIQUIDATION",
    "WHALE_ALERT",
    "SYSTEM",
  ]);
  return events
    .filter((ev) => ECONOMIC_TYPES.has(ev.type))
    .slice(0, 30);
}
