import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  Time,
} from "lightweight-charts";
import {
  Activity,
  CandlestickChart,
  Eye,
  RefreshCw,
  Skull,
} from "lucide-react";
import {
  CandleSource,
  fetchHistoricalCandles,
  HistoricalCandle,
  REPLAY_INTERVALS,
  ReplayInterval,
  ReplaySymbol,
} from "../utils/candleReplay";
import { OpenPosition } from "./LivePnL";
import { getTraderAvatarSrc } from "../utils/avatars";
import { LedgerEntry } from "./DebtLedger";
import { MarketFundingRow } from "../utils/supabase";
import { formatCompactUsd, LiveLiquidationItem } from "../utils/liquidation";
import {
  computeBollingerBands,
  computeEMA,
  computeRealizedVolatilityPct,
  computeVWAP,
} from "../utils/quantAnalytics";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { GameTooltip } from "./GameTooltip";
import { hapticShort } from "../utils/haptics";

interface LiveCandlestickBoardProps {
  symbol: ReplaySymbol;
  onSymbolChange: (symbol: ReplaySymbol) => void;
  interval: ReplayInterval;
  onIntervalChange: (interval: ReplayInterval) => void;
  openPositions: OpenPosition[];
  closedLedger: LedgerEntry[];
  marketLiquidations: LiveLiquidationItem[];
  fundingSnapshots: MarketFundingRow[];
  livePrices: Record<string, number>;
  binanceConnected: boolean;
  focusedTimeSec?: number | null;
  onCrosshairTimeChange?: (timeSec: number | null) => void;
  onCandlesLoaded?: (candles: HistoricalCandle[]) => void;
  /** Hide duplicate symbol/interval pickers when an external master toolbar controls them */
  hideExternalSelector?: boolean;
}

const SYMBOLS: Array<{ key: ReplaySymbol; label: string; decimals: number }> = [
  { key: "BTCUSDT", label: "BTC", decimals: 2 },
  { key: "ETHUSDT", label: "ETH", decimals: 2 },
  { key: "SOLUSDT", label: "SOL", decimals: 3 },
];

const INTERVAL_SEC: Record<ReplayInterval, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1h": 3600,
};

/**
 * FAZ 1 + FAZ 2.1: Unified Institutional Trading Chart (TradingView Lightweight-Charts v5).
 * Multi-layer quant workbench:
 * - Real exchange OHLCV candlesticks + live Binance kline stream for active symbol & interval
 * - Volume Histogram + Session VWAP + EMA20 overlays (toggleable)
 * - Simulation open-position Entry, Stop-Loss (SL), Take-Profit (TP), and Liquidation (LIQ) lines
 * - Separated Real Binance Market Liquidation pins vs Simulation PATLADI markers
 * - Synchronized crosshair & external event-timestamp jump support
 */
const LiveCandlestickBoardInner: React.FC<LiveCandlestickBoardProps> = ({
  symbol,
  onSymbolChange,
  interval,
  onIntervalChange,
  openPositions,
  closedLedger,
  marketLiquidations,
  fundingSnapshots,
  livePrices,
  binanceConnected,
  focusedTimeSec,
  onCrosshairTimeChange,
  onCandlesLoaded,
  hideExternalSelector = false,
}) => {
  const [source, setSource] = useState<CandleSource | null>(null);
  const [candles, setCandles] = useState<HistoricalCandle[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [klineLive, setKlineLive] = useState<boolean>(false);
  const [lastTickMs, setLastTickMs] = useState<number>(0);

  // Layer toggles (clean analytical control)
  const [showVwap, setShowVwap] = useState(true);
  const [showEma, setShowEma] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showSimPositions, setShowSimPositions] = useState(true);
  const [showRealLiqs, setShowRealLiqs] = useState(true);
  const [showFundingMarkers, setShowFundingMarkers] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Live Crosshair OHLCV + Indicator HUD state
  const [hoveredTimeSec, setHoveredTimeSec] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const vwapSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const emaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbUpperSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbLowerSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  const symbolRef = useRef<ReplaySymbol>(symbol);
  symbolRef.current = symbol;
  const intervalRef = useRef<ReplayInterval>(interval);
  intervalRef.current = interval;
  const onCrosshairRef = useRef(onCrosshairTimeChange);
  onCrosshairRef.current = onCrosshairTimeChange;
  const onCandlesLoadedRef = useRef(onCandlesLoaded);
  onCandlesLoadedRef.current = onCandlesLoaded;

  const activePositions = useMemo(
    () => openPositions.filter((p) => p.symbol === symbol),
    [openPositions, symbol]
  );

  const activeFunding = useMemo(
    () => fundingSnapshots.find((f) => f.symbol === symbol) ?? null,
    [fundingSnapshots, symbol]
  );

  const realizedVolPct = useMemo(
    () => computeRealizedVolatilityPct(candles, 30),
    [candles]
  );

  const indicatorLookup = useMemo(() => {
    const vwapArr = computeVWAP(candles);
    const emaArr = computeEMA(candles, 20);
    const map = new Map<
      number,
      { candle: HistoricalCandle; vwap: number; ema: number }
    >();
    candles.forEach((c, i) => {
      map.set(Math.floor(c.ts / 1000), {
        candle: c,
        vwap: vwapArr[i]?.value ?? c.close,
        ema: emaArr[i]?.value ?? c.close,
      });
    });
    let hi = -Infinity;
    let lo = Infinity;
    for (const c of candles) {
      if (c.high > hi) hi = c.high;
      if (c.low < lo) lo = c.low;
    }
    const rangePct = lo > 0 && Number.isFinite(hi) ? ((hi - lo) / lo) * 100 : 0;
    return { map, rangePct };
  }, [candles]);

  // Initialize TradingView Lightweight-Charts v5 multi-series instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#070a10" },
        textColor: "#94a3b8",
        fontFamily: "JetBrains Mono, ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(51, 65, 85, 0.28)" },
        horzLines: { color: "rgba(51, 65, 85, 0.28)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(56, 189, 248, 0.55)",
          labelBackgroundColor: "#0ea5e9",
        },
        horzLine: {
          color: "rgba(56, 189, 248, 0.55)",
          labelBackgroundColor: "#0ea5e9",
        },
      },
      rightPriceScale: {
        borderColor: "#1e293b",
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: el.clientWidth < 520 ? 290 : 390,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#ef4444",
      borderUpColor: "#34d399",
      borderDownColor: "#f87171",
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    const vwapSeries = chart.addSeries(LineSeries, {
      color: "#f59e0b",
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "VWAP",
    });

    const emaSeries = chart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "EMA20",
    });

    const bbUpperSeries = chart.addSeries(LineSeries, {
      color: "rgba(167, 139, 250, 0.7)",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
      title: "BB+",
    });

    const bbLowerSeries = chart.addSeries(LineSeries, {
      color: "rgba(167, 139, 250, 0.7)",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
      title: "BB-",
    });

    const markerPlugin = createSeriesMarkers(candleSeries, []);

    chart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === "number") {
        setHoveredTimeSec(param.time);
        onCrosshairRef.current?.(param.time);
      } else {
        setHoveredTimeSec(null);
        onCrosshairRef.current?.(null);
      }
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    vwapSeriesRef.current = vwapSeries;
    emaSeriesRef.current = emaSeries;
    bbUpperSeriesRef.current = bbUpperSeries;
    bbLowerSeriesRef.current = bbLowerSeries;
    markersRef.current = markerPlugin;

    const ro = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        const w = containerRef.current.clientWidth;
        chartRef.current.applyOptions({
          width: w,
          height: w < 520 ? 290 : 390,
        });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      vwapSeriesRef.current = null;
      emaSeriesRef.current = null;
      bbUpperSeriesRef.current = null;
      bbLowerSeriesRef.current = null;
      markersRef.current = null;
      priceLinesRef.current = [];
    };
  }, []);

  // Load real OHLCV historical candles whenever symbol or interval changes
  const reloadSeries = async (sym: ReplaySymbol, iv: ReplayInterval) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchHistoricalCandles(sym, iv, 140);
      setSource(res.source);
      setCandles(res.candles);
      onCandlesLoadedRef.current?.(res.candles);
      setLastTickMs(Date.now());
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} — Sahte mum üretilmedi.`
          : "Gerçek mum geçmişi alınamadı."
      );
    } finally {
      setLoading(false);
    }
  };

  // FAZ 7: Progressive Historical Dataset Loader (prepends +140 older real candles via endTime cursor)
  const loadOlderCandles = async () => {
    if (loadingOlder || candles.length === 0 || candles.length >= 560) return;
    setLoadingOlder(true);
    try {
      const oldestTs = candles[0].ts;
      const res = await fetchHistoricalCandles(symbol, interval, 140, oldestTs - 1);
      if (res.candles.length > 0) {
        const mergedMap = new Map<number, HistoricalCandle>();
        [...res.candles, ...candles].forEach((c) => mergedMap.set(c.ts, c));
        const merged = Array.from(mergedMap.values()).sort((a, b) => a.ts - b.ts);
        setCandles(merged);
        onCandlesLoadedRef.current?.(merged);
      }
    } catch {
      // Non-fatal: keep already-loaded real candles
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    reloadSeries(symbol, interval);
  }, [symbol, interval]);

  // Populate Candlesticks, Volume, VWAP & EMA20 series cleanly
  useEffect(() => {
    if (
      !candleSeriesRef.current ||
      !volumeSeriesRef.current ||
      !vwapSeriesRef.current ||
      !emaSeriesRef.current ||
      candles.length === 0
    ) {
      return;
    }

    const formattedCandles = candles.map((c) => ({
      time: Math.floor(c.ts / 1000) as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeriesRef.current.setData(formattedCandles);

    if (showVolume) {
      volumeSeriesRef.current.setData(
        candles.map((c) => ({
          time: Math.floor(c.ts / 1000) as Time,
          value: c.volume,
          color:
            c.close >= c.open
              ? "rgba(16, 185, 129, 0.35)"
              : "rgba(239, 68, 68, 0.35)",
        }))
      );
    } else {
      volumeSeriesRef.current.setData([]);
    }

    if (showVwap) {
      vwapSeriesRef.current.setData(
        computeVWAP(candles).map((pt) => ({
          time: pt.timeSec as Time,
          value: pt.value,
        }))
      );
    } else {
      vwapSeriesRef.current.setData([]);
    }

    if (showEma) {
      emaSeriesRef.current.setData(
        computeEMA(candles, 20).map((pt) => ({
          time: pt.timeSec as Time,
          value: pt.value,
        }))
      );
    } else {
      emaSeriesRef.current.setData([]);
    }

    if (showBollinger && bbUpperSeriesRef.current && bbLowerSeriesRef.current) {
      const bb = computeBollingerBands(candles, 20, 2);
      bbUpperSeriesRef.current.setData(
        bb.map((pt) => ({ time: pt.timeSec as Time, value: pt.upper }))
      );
      bbLowerSeriesRef.current.setData(
        bb.map((pt) => ({ time: pt.timeSec as Time, value: pt.lower }))
      );
    } else {
      bbUpperSeriesRef.current?.setData([]);
      bbLowerSeriesRef.current?.setData([]);
    }

    chartRef.current?.timeScale().fitContent();
  }, [candles, showVolume, showVwap, showEma, showBollinger]);

  // Live Binance Futures kline WebSocket synchronized to active symbol & interval
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    const streamName = `${symbol.toLowerCase()}@kline_${interval}`;
    const url = `wss://fstream.binance.com/market/stream?streams=${streamName}`;

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(url);
      ws.onopen = () => setKlineLive(true);
      ws.onclose = () => {
        setKlineLive(false);
        if (!closed) {
          retryTimer = window.setTimeout(connect, 3500);
        }
      };
      ws.onerror = () => setKlineLive(false);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const k = msg?.data?.k;
          if (!k || k.s !== symbolRef.current || !candleSeriesRef.current) return;
          const t = Math.floor(Number(k.t) / 1000) as Time;
          const o = parseFloat(k.o);
          const h = parseFloat(k.h);
          const l = parseFloat(k.l);
          const c = parseFloat(k.c);
          const v = parseFloat(k.v ?? "0");
          if (
            Number.isFinite(o) &&
            Number.isFinite(h) &&
            Number.isFinite(l) &&
            Number.isFinite(c)
          ) {
            candleSeriesRef.current.update({ time: t, open: o, high: h, low: l, close: c });
            if (showVolume && volumeSeriesRef.current && Number.isFinite(v)) {
              volumeSeriesRef.current.update({
                time: t,
                value: v,
                color:
                  c >= o
                    ? "rgba(16, 185, 129, 0.38)"
                    : "rgba(239, 68, 68, 0.38)",
              });
            }
            setLastTickMs(Date.now());
          }
        } catch {
          // Ignore malformed frame
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [symbol, interval, showVolume]);

  // Overlay Simulation Positions (Entry, SL, TP, LIQ) + Separated Real Market vs Sim Markers
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    priceLinesRef.current.forEach((pl) => {
      try {
        series.removePriceLine(pl);
      } catch {
        // Ignore already removed
      }
    });
    priceLinesRef.current = [];

    if (showSimPositions) {
      activePositions.forEach((pos) => {
        const shortName = pos.nickname.split(" ")[0];
        const entryLine = series.createPriceLine({
          price: pos.entryPrice,
          color: pos.side === "LONG" ? "#10b981" : "#f43f5e",
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: `SIM ${shortName} ${pos.side} ${pos.leverage}x`,
        });
        const liqLine = series.createPriceLine({
          price: pos.liquidationPrice,
          color: "#ef4444",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `LIQ ${shortName}`,
        });
        priceLinesRef.current.push(entryLine, liqLine);

        if (pos.stopLoss && pos.stopLoss > 0) {
          priceLinesRef.current.push(
            series.createPriceLine({
              price: pos.stopLoss,
              color: "#fb923c",
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: false,
              title: `SL ${shortName}`,
            })
          );
        }
        if (pos.takeProfit && pos.takeProfit > 0) {
          priceLinesRef.current.push(
            series.createPriceLine({
              price: pos.takeProfit,
              color: "#34d399",
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: false,
              title: `TP ${shortName}`,
            })
          );
        }
      });
    }

    if (markersRef.current && candles.length > 0) {
      const ivSec = INTERVAL_SEC[interval];
      const minTime = Math.floor(candles[0].ts / 1000);
      const maxTime = Math.floor(candles[candles.length - 1].ts / 1000) + ivSec;

      const combinedMarkers: Array<{
        time: Time;
        position: "aboveBar" | "belowBar";
        color: string;
        shape: "arrowDown" | "arrowUp" | "circle";
        text: string;
      }> = [];

      // 1. REAL Binance Market Liquidations (!forceOrder@arr) for active symbol
      if (showRealLiqs) {
        marketLiquidations
          .filter((item) => item.symbol === symbol)
          .slice(0, 12)
          .forEach((item) => {
            const aligned = Math.floor(item.timestampMs / 1000 / ivSec) * ivSec;
            if (aligned >= minTime && aligned <= maxTime) {
              combinedMarkers.push({
                time: aligned as Time,
                position: item.liquidatedSide === "LONG" ? "belowBar" : "aboveBar",
                color: item.notionalUsdt >= 100_000 ? "#f59e0b" : "#38bdf8",
                shape: "circle",
                text: `MKT ${item.liquidatedSide[0]}-LIQ ${formatCompactUsd(item.notionalUsdt)}`,
              });
            }
          });
      }

      // 2. Simulation Closed Trade Exits / Liquidations
      if (showSimPositions) {
        closedLedger
          .filter((e) => e.symbol === symbol && e.closedAtMs)
          .slice(0, 10)
          .forEach((e) => {
            const aligned = Math.floor((e.closedAtMs ?? 0) / 1000 / ivSec) * ivSec;
            if (aligned >= minTime && aligned <= maxTime) {
              const isLiq = e.reasonExit.toLowerCase().includes("likidasyon");
              combinedMarkers.push({
                time: aligned as Time,
                position: isLiq ? "aboveBar" : e.netPnl >= 0 ? "belowBar" : "aboveBar",
                color: isLiq ? "#ef4444" : e.netPnl >= 0 ? "#10b981" : "#f43f5e",
                shape: isLiq ? "arrowDown" : e.netPnl >= 0 ? "arrowUp" : "arrowDown",
                text: isLiq
                  ? `SIM PATLADI · ${e.nickname.split(" ")[0]}`
                  : `SIM ${e.nickname.split(" ")[0]} ${e.netPnl >= 0 ? "+" : ""}$${e.netPnl.toFixed(0)}`,
              });
            }
          });
      }

      // 3. Real Funding Rate Snapshot Anchor on Timeline
      if (showFundingMarkers && activeFunding) {
        const fTs = activeFunding.updated_at
          ? Date.parse(activeFunding.updated_at)
          : candles[candles.length - 1].ts;
        const alignedF = Math.floor(
          (Number.isFinite(fTs) ? fTs : candles[candles.length - 1].ts) /
            1000 /
            ivSec
        ) * ivSec;
        const clampedF = Math.max(minTime, Math.min(maxTime - ivSec, alignedF));
        const bps = Number(activeFunding.funding_rate) * 10_000;
        combinedMarkers.push({
          time: clampedF as Time,
          position: "aboveBar",
          color: bps >= 0 ? "#fb7185" : "#34d399",
          shape: "circle",
          text: `FUND ${bps >= 0 ? "+" : ""}${bps.toFixed(2)}bps`,
        });
      }

      combinedMarkers.sort((a, b) => Number(a.time) - Number(b.time));
      markersRef.current.setMarkers(combinedMarkers);
    }
  }, [
    activePositions,
    closedLedger,
    marketLiquidations,
    candles,
    symbol,
    interval,
    showSimPositions,
    showRealLiqs,
    showFundingMarkers,
    activeFunding,
  ]);

  // Cross-chart Event Synchronization: jump chart viewport to focusedTimeSec when clicked from another panel
  useEffect(() => {
    if (!focusedTimeSec || !chartRef.current || candles.length < 5) return;
    const ivSec = INTERVAL_SEC[interval];
    const from = (focusedTimeSec - ivSec * 25) as Time;
    const to = (focusedTimeSec + ivSec * 15) as Time;
    try {
      chartRef.current.timeScale().setVisibleRange({ from, to });
    } catch {
      // Ignore if focused timestamp falls outside loaded candle window
    }
  }, [focusedTimeSec, interval, candles.length]);

  const decimals = SYMBOLS.find((s) => s.key === symbol)?.decimals ?? 2;
  const livePx = livePrices[symbol] ?? candles[candles.length - 1]?.close ?? 0;
  const fundingBps = activeFunding ? activeFunding.funding_rate * 10_000 : null;
  const lagSec = lastTickMs > 0 ? Math.max(0, Math.round((Date.now() - lastTickMs) / 1000)) : null;

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11] p-2.5 shadow-xl sm:p-4">
      {/* Unified Chart Institutional Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-2 sm:pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <h2 className="font-display flex items-center gap-1.5 text-xs font-black tracking-wider text-zinc-100 uppercase sm:gap-2 sm:text-base">
              <CandlestickChart className="h-3.5 w-3.5 shrink-0 text-sky-400 sm:h-4 sm:w-4" />
              <span>Unified Quant Chart</span>
            </h2>
            <DataProvenanceBadge
              kind="real_market"
              sourceLabel={
                klineLive
                  ? `Binance ${interval}`
                  : source === "okx_swap"
                  ? "OKX Swap"
                  : "Binance REST"
              }
              freshnessLabel={
                lagSec !== null ? (lagSec <= 2 ? "Canlı" : `${lagSec}s`) : undefined
              }
              disconnected={!binanceConnected && !klineLive && candles.length === 0}
            />
            {showSimPositions && activePositions.length > 0 && (
              <span className="hidden sm:inline-flex">
                <DataProvenanceBadge
                  kind="simulation"
                  sourceLabel={`${activePositions.length} Açık Pozisyon`}
                />
              </span>
            )}
          </div>

          {/* Real-Time Quantitative Telemetry Bar (single scrollable strip on mobile) */}
          <div
          tabIndex={0}
          role="group"
          aria-label="Canlı piyasa göstergeleri"
          className="flex flex-nowrap items-center gap-x-2.5 gap-y-0.5 overflow-x-auto font-mono text-[10px] whitespace-nowrap tabular-nums text-zinc-400 sm:flex-wrap sm:gap-x-3 sm:text-[11px]"
        >
            <span>
              {symbol}:{" "}
              <strong className="text-white">
                {livePx > 0 ? `$${livePx.toFixed(decimals)}` : "—"}
              </strong>
            </span>
            <span>
              Vol (30m):{" "}
              <strong className="text-sky-300">%{realizedVolPct.toFixed(2)}</strong>
            </span>
            <span>
              Aralık:{" "}
              <strong className="text-zinc-200">
                %{indicatorLookup.rangePct.toFixed(2)}
              </strong>
            </span>
            {fundingBps !== null && (
              <span>
                8s Fund:{" "}
                <strong
                  className={fundingBps >= 0 ? "text-rose-400" : "text-emerald-400"}
                >
                  {fundingBps >= 0 ? "+" : ""}
                  {fundingBps.toFixed(2)} bps
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Symbol & Interval Controls (deduplicated when external master toolbar is present) */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {!hideExternalSelector && (
            <>
              <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                {SYMBOLS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => {
                      hapticShort();
                      onSymbolChange(s.key);
                    }}
                    className={`min-h-[34px] cursor-pointer rounded-md px-2.5 font-mono text-xs font-bold transition ${
                      symbol === s.key
                        ? "bg-sky-500/20 text-sky-200"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                {REPLAY_INTERVALS.map((iv) => (
                  <button
                    key={iv.key}
                    type="button"
                    onClick={() => {
                      hapticShort();
                      onIntervalChange(iv.key);
                    }}
                    className={`min-h-[34px] cursor-pointer rounded-md px-2 font-mono text-[11px] font-bold transition ${
                      interval === iv.key
                        ? "bg-amber-500/20 text-amber-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {iv.key}
                  </button>
                ))}
              </div>
            </>
          )}

          <GameTooltip
            align="end"
            accent="sky"
            content="Daha eski gerçek borsa mumlarını yükle"
          >
            <button
              type="button"
              disabled={loadingOlder || candles.length === 0 || candles.length >= 560}
              onClick={() => {
                hapticShort();
                loadOlderCandles();
              }}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[10px] font-bold text-zinc-300 transition hover:bg-zinc-900 hover:text-white disabled:opacity-40 sm:min-h-[34px] sm:px-2.5"
            >
              {loadingOlder ? "Yükleniyor..." : `+140 (${candles.length})`}
            </button>
          </GameTooltip>

          <GameTooltip align="end" accent="sky" content="Grafiği yeniden yükle">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                hapticShort();
                reloadSeries(symbol, interval);
              }}
              aria-label="Grafiği yenile"
              className="inline-flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-50 sm:min-h-[34px] sm:min-w-[34px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </GameTooltip>
        </div>
      </div>

      {/* Layer Toggles & Legend Bar (horizontal single strip on mobile for above-the-fold chart visibility) */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 font-mono sm:w-auto sm:flex-wrap sm:gap-1.5">
          <span className="hidden items-center gap-1 text-[10px] text-zinc-500 uppercase sm:inline-flex">
            <Eye className="h-3 w-3" /> Katmanlar:
          </span>
          {(
            [
              ["VWAP", showVwap, () => setShowVwap((v) => !v), "text-amber-300 border-amber-500/40 bg-amber-500/10"],
              ["EMA20", showEma, () => setShowEma((v) => !v), "text-sky-300 border-sky-500/40 bg-sky-500/10"],
              ["BB20", showBollinger, () => setShowBollinger((v) => !v), "text-purple-300 border-purple-500/40 bg-purple-500/10"],
              ["Hacim", showVolume, () => setShowVolume((v) => !v), "text-emerald-300 border-emerald-500/40 bg-emerald-500/10"],
              ["Piyasa Liq", showRealLiqs, () => setShowRealLiqs((v) => !v), "text-cyan-300 border-cyan-500/40 bg-cyan-500/10"],
              ["Funding", showFundingMarkers, () => setShowFundingMarkers((v) => !v), "text-violet-300 border-violet-500/40 bg-violet-500/10"],
              ["Sim Pozisyon", showSimPositions, () => setShowSimPositions((v) => !v), "text-rose-300 border-rose-500/40 bg-rose-500/10"],
            ] as const
          ).map(([label, active, toggle, activeClass]) => (
            <button
              key={label}
              type="button"
              onClick={toggle}
              aria-pressed={active}
              className={`min-h-[26px] shrink-0 cursor-pointer rounded-md border px-2 font-mono text-[10px] font-bold whitespace-nowrap transition sm:min-h-[28px] ${
                active
                  ? activeClass
                  : "border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-2 font-mono text-[10px] text-zinc-500 sm:flex">
          <span className="inline-flex items-center gap-1">
            <Activity className="h-3 w-3 text-emerald-400" /> Düz: Giriş
          </span>
          <span>Kesikli: Liq</span>
          <span>Noktalı: SL/TP</span>
        </div>
      </div>

      {/* Active Simulation Position Badges (single scrollable pill row on mobile) */}
      {showSimPositions && (
        <div
          tabIndex={0}
          role="group"
          aria-label="Mum serisi etiketleri"
          className="mt-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 font-mono text-[10px] sm:mt-2 sm:flex-wrap"
        >
          {activePositions.map((p) => (
            <span
              key={p.positionId}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 font-bold whitespace-nowrap ${
                p.side === "LONG"
                  ? "border-emerald-500/35 bg-emerald-950/30 text-emerald-200"
                  : "border-rose-500/35 bg-rose-950/30 text-rose-200"
              }`}
            >
              <img
                src={getTraderAvatarSrc(p.traderId, false)}
                alt={p.nickname}
                className="h-3.5 w-3.5 rounded-full object-cover"
              />
              <span>
                {p.nickname.split(" ")[0]} {p.side === "LONG" ? "L" : "S"} {p.leverage}x
              </span>
              <span className="hidden sm:inline">
                · Giriş ${p.entryPrice.toFixed(decimals)} · Liq ${p.liquidationPrice.toFixed(decimals)}
              </span>
            </span>
          ))}
          {activePositions.length === 0 && (
            <span className="inline-flex items-center gap-1 text-zinc-500">
              <Skull className="h-3 w-3" /> {symbol} paritesinde açık simülasyon pozisyonu yok
            </span>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mt-2.5 rounded-lg border border-red-500/45 bg-red-950/35 px-3 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Multi-Layer Lightweight-Charts Viewport with Interactive OHLCV + VWAP + EMA20 Crosshair HUD */}
      <div className="relative mt-3 w-full overflow-hidden rounded-lg border border-zinc-800/80 bg-[#070a10]">
        {(() => {
          const activeHud =
            (hoveredTimeSec !== null
              ? indicatorLookup.map.get(hoveredTimeSec)
              : undefined) ??
            (candles.length > 0
              ? indicatorLookup.map.get(
                  Math.floor(candles[candles.length - 1].ts / 1000)
                )
              : undefined);
          if (!activeHud) return null;
          const c = activeHud.candle;
          const bull = c.close >= c.open;
          return (
            <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-md border border-zinc-800/80 bg-[#070a10]/85 px-2 py-1 font-mono text-[10px] tabular-nums backdrop-blur-sm">
              <span className="font-bold text-zinc-400">
                {new Date(c.ts).toLocaleTimeString("tr-TR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span className="text-zinc-400">
                O <strong className={bull ? "text-emerald-400" : "text-rose-400"}>{c.open.toFixed(decimals)}</strong>
              </span>
              <span className="text-zinc-400">
                H <strong className="text-zinc-200">{c.high.toFixed(decimals)}</strong>
              </span>
              <span className="text-zinc-400">
                L <strong className="text-zinc-200">{c.low.toFixed(decimals)}</strong>
              </span>
              <span className="text-zinc-400">
                C <strong className={bull ? "text-emerald-400" : "text-rose-400"}>{c.close.toFixed(decimals)}</strong>
              </span>
              {showVwap && (
                <span className="text-amber-300">
                  VWAP {activeHud.vwap.toFixed(decimals)}
                </span>
              )}
              {showEma && (
                <span className="text-sky-300">
                  EMA20 {activeHud.ema.toFixed(decimals)}
                </span>
              )}
            </div>
          );
        })()}
        <div ref={containerRef} className="w-full" />
      </div>
    </section>
  );
};

export const LiveCandlestickBoard = React.memo(LiveCandlestickBoardInner);
