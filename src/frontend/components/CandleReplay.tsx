import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FastForward,
  GitCompare,
  History,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Skull,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  HistoricalCandle,
  REPLAY_START_BALANCE,
  ReplayInterval,
  ReplayPosition,
  ReplaySymbol,
  closeReplayPosition,
  evaluateReplayCandle,
  fetchHistoricalCandles,
  openReplayPosition,
} from "../utils/candleReplay";
import { EventRow, MarketFundingRow, PositionRow } from "../utils/supabase";
import { formatCompactUsd, LiveLiquidationItem } from "../utils/liquidation";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { fetchViaMarketProxy } from "../utils/marketProxy";
import { playClick } from "../utils/sfx";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { ChartLegend } from "./ChartPrimitives";
import { CharacterAvatar } from "./CharacterAvatar";
import { speakStreetEvent, TraderVoiceId } from "../utils/tts";

const SYMBOLS: ReplaySymbol[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const INTERVALS: ReplayInterval[] = ["1m", "5m", "15m", "1h"];
const SPEEDS = [1, 2, 4, 8] as const;
const LEVERAGES = [5, 10, 25, 50] as const;

type DayReplayPreset = "live" | "today24h" | "yesterday24h" | "twoDaysAgo24h";

const DAY_PRESETS: Array<{ key: DayReplayPreset; label: string }> = [
  { key: "live", label: "Son Mumlar" },
  { key: "today24h", label: "Bugün (24s)" },
  { key: "yesterday24h", label: "Dün (Tam Gün)" },
  { key: "twoDaysAgo24h", label: "2 Gün Önce (24s)" },
];

interface CandleReplayProps {
  events?: EventRow[];
  fundingSnapshots?: MarketFundingRow[];
  positions?: PositionRow[];
  liveLiquidations?: LiveLiquidationItem[];
}

interface SyncedReplayEvent {
  candleIdx: number;
  event: EventRow;
}

interface SyncedTradeMarker {
  candleIdx: number;
  position: PositionRow;
  kind: "OPEN" | "CLOSE" | "LIQ";
}

interface SyncedLiqMarker {
  candleIdx: number;
  item: LiveLiquidationItem;
}

interface ReplayOiPoint {
  tsMs: number;
  oiUsd: number;
}

function formatTs(tsMs: number): string {
  const d = new Date(tsMs);
  return d.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * FAZ 5: Event-Synchronized Candle Replay & Forensics Workbench.
 * - 100% real Binance/OKX historical OHLCV candles (via fetchHistoricalCandles)
 * - Synced historical simulation events (liquidations, trades, collections, whale alerts)
 * - Event-level forward/backward stepping + 1-candle stepping + 1x/2x/4x/8x playback
 * - Before vs After Event Forensics Comparison Card (-5 candles vs Current vs +5 candles)
 * - Interactive Virtual "Ne Olurdu?" Position Simulator using real evaluateReplayCandle
 */
const CandleReplayInner: React.FC<CandleReplayProps> = ({
  events = [],
  fundingSnapshots = [],
  positions = [],
  liveLiquidations = [],
}) => {
  const [symbol, setSymbol] = useState<ReplaySymbol>("BTCUSDT");
  const [interval, setIntervalOpt] = useState<ReplayInterval>("1m");
  const [dayPreset, setDayPreset] = useState<DayReplayPreset>("live");
  const [candles, setCandles] = useState<HistoricalCandle[]>([]);
  const [oiSeries, setOiSeries] = useState<ReplayOiPoint[]>([]);
  const [source, setSource] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cursor, setCursor] = useState<number>(30);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);

  // Virtual What-If Replay Position
  const [virtualBalance, setVirtualBalance] = useState<number>(REPLAY_START_BALANCE);
  const [leverage, setLeverage] = useState<number>(10);
  const [position, setPosition] = useState<ReplayPosition | null>(null);
  const [closedHistory, setClosedHistory] = useState<
    Array<{ side: string; pnl: number; reason: string; price: number }>
  >([]);

  const timerRef = useRef<number | null>(null);

  const loadCandles = async (
    sym: ReplaySymbol,
    iv: ReplayInterval,
    preset: DayReplayPreset = dayPreset
  ) => {
    setLoading(true);
    setPlaying(false);
    setError(null);
    setPosition(null);
    try {
      let res;
      if (preset === "live") {
        res = await fetchHistoricalCandles(sym, iv, 120);
      } else {
        // Full 24h Trading Day reconstruction: 96 x 15m candles
        const now = new Date();
        const utcStartToday = Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate()
        );
        const dayOffset =
          preset === "today24h" ? 0 : preset === "yesterday24h" ? 1 : 2;
        const endTimeMs =
          preset === "today24h"
            ? Date.now()
            : utcStartToday - (dayOffset - 1) * 86_400_000 - 1;
        res = await fetchHistoricalCandles(sym, "15m", 96, endTimeMs);
      }
      setCandles(res.candles);
      setSource(res.source);
      setCursor(Math.min(35, Math.max(0, res.candles.length - 1)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Geçmiş mum verisi yüklenemedi.");
      setCandles([]);
    } finally {
      setLoading(false);
    }

    // Fetch real historical OI series via CORS-free Supabase Edge market proxy
    try {
      const ccy = sym.replace("USDT", "");
      const oiRes = await fetchViaMarketProxy({
        kind: "oi_hist",
        ccy,
        period: "5m",
      });
      if (oiRes && oiRes.ok) {
        const json = await oiRes.json();
        if (Array.isArray(json?.data)) {
          const parsed = json.data
            .map((r: string[]) => ({
              tsMs: Number(r[0]),
              oiUsd: Number(r[1]),
            }))
            .filter((p: ReplayOiPoint) => Number.isFinite(p.tsMs) && p.oiUsd > 0)
            .sort((a: ReplayOiPoint, b: ReplayOiPoint) => a.tsMs - b.tsMs);
          setOiSeries(parsed);
        }
      }
    } catch {
      // Optional OI enrichment gracefully skipped
    }
  };

  useEffect(() => {
    loadCandles(symbol, interval, dayPreset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, dayPreset]);

  // Map real historical Supabase events onto the loaded candle time range
  const syncedEvents = useMemo<SyncedReplayEvent[]>(() => {
    if (candles.length === 0 || events.length === 0) return [];
    const firstMs = candles[0].ts;
    const lastMs = candles[candles.length - 1].ts + 3_600_000;
    const matched: SyncedReplayEvent[] = [];
    for (const ev of events) {
      const ts = Date.parse(ev.created_at);
      if (!Number.isFinite(ts) || ts < firstMs || ts > lastMs) continue;
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < candles.length; i++) {
        const diff = Math.abs(candles[i].ts - ts);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      matched.push({ candleIdx: bestIdx, event: ev });
    }
    return matched.sort((a, b) => a.candleIdx - b.candleIdx);
  }, [candles, events]);

  // FAZ 5: Synced Trader Trades (OPEN / CLOSE / LIQ) mapped onto loaded replay candles
  const syncedTrades = useMemo<SyncedTradeMarker[]>(() => {
    if (candles.length === 0 || positions.length === 0) return [];
    const firstMs = candles[0].ts;
    const lastMs = candles[candles.length - 1].ts + 3_600_000;
    const out: SyncedTradeMarker[] = [];

    const findIdx = (tsMs: number) => {
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < candles.length; i++) {
        const diff = Math.abs(candles[i].ts - tsMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    for (const p of positions) {
      if (p.symbol !== symbol) continue;
      const openTs = Number(p.opened_at_ms ?? 0);
      if (openTs >= firstMs && openTs <= lastMs) {
        out.push({ candleIdx: findIdx(openTs), position: p, kind: "OPEN" });
      }
      const closeTs = Number(p.closed_at_ms ?? 0);
      if (p.status !== "open" && closeTs >= firstMs && closeTs <= lastMs) {
        out.push({
          candleIdx: findIdx(closeTs),
          position: p,
          kind: p.status === "liquidated" ? "LIQ" : "CLOSE",
        });
      }
    }
    return out.sort((a, b) => a.candleIdx - b.candleIdx);
  }, [candles, positions, symbol]);

  // FAZ 5: Synced Real Binance Liquidations mapped onto loaded replay candles
  const syncedLiqs = useMemo<SyncedLiqMarker[]>(() => {
    if (candles.length === 0 || liveLiquidations.length === 0) return [];
    const firstMs = candles[0].ts;
    const lastMs = candles[candles.length - 1].ts + 3_600_000;
    const out: SyncedLiqMarker[] = [];
    for (const item of liveLiquidations) {
      if (item.symbol !== symbol) continue;
      if (item.timestampMs < firstMs || item.timestampMs > lastMs) continue;
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < candles.length; i++) {
        const diff = Math.abs(candles[i].ts - item.timestampMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      out.push({ candleIdx: bestIdx, item });
    }
    return out;
  }, [candles, liveLiquidations, symbol]);

  // FAZ 5: Full-Day 24h Trading Session Summary
  const daySummary = useMemo(() => {
    if (candles.length < 2) return null;
    const first = candles[0];
    const last = candles[candles.length - 1];
    const high = Math.max(...candles.map((c) => c.high));
    const low = Math.min(...candles.map((c) => c.low));
    const vol = candles.reduce((s, c) => s + c.volume, 0);
    const chgPct = first.open > 0 ? ((last.close - first.open) / first.open) * 100 : 0;
    return {
      startStr: new Date(first.ts).toLocaleString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
      endStr: new Date(last.ts).toLocaleString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
      open: first.open,
      close: last.close,
      high,
      low,
      vol,
      chgPct,
    };
  }, [candles]);

  // Playback timer
  useEffect(() => {
    if (!playing || candles.length === 0) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    const tickMs = Math.max(120, Math.round(700 / speed));
    timerRef.current = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= candles.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, tickMs);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [playing, speed, candles.length]);

  const currentCandle = candles[cursor] ?? null;

  // Evaluate liquidation on every candle tick via real backend-mirrored engine
  useEffect(() => {
    if (!position || !currentCandle) return;
    if (cursor <= position.openedIndex) return;
    const outcome = evaluateReplayCandle(position, currentCandle);
    if (outcome.status === "liquidated") {
      setClosedHistory((h) => [
        {
          side: position.side,
          pnl: outcome.realizedPnl ?? -position.isolatedMargin,
          reason: "LİKİDASYON",
          price: outcome.exitPrice ?? position.liquidationPrice,
        },
        ...h.slice(0, 7),
      ]);
      setPosition(null);
      setPlaying(false);
    }
  }, [cursor, currentCandle, position]);

  const visibleStart = Math.max(0, cursor - 44);
  const visibleCandles = useMemo(
    () => candles.slice(visibleStart, cursor + 1),
    [candles, visibleStart, cursor]
  );

  // Event-level stepping
  const jumpEvent = (dir: -1 | 1) => {
    if (syncedEvents.length === 0) return;
    hapticShort();
    playClick();
    setPlaying(false);
    if (dir === 1) {
      const next = syncedEvents.find((se) => se.candleIdx > cursor);
      if (next) setCursor(next.candleIdx);
    } else {
      const prevs = syncedEvents.filter((se) => se.candleIdx < cursor);
      if (prevs.length > 0) setCursor(prevs[prevs.length - 1].candleIdx);
    }
  };

  // Before vs After Event Forensics Comparison (-5 candles vs Current vs +5 candles)
  const forensics = useMemo(() => {
    if (!currentCandle || candles.length === 0) return null;
    const beforeCandle = candles[Math.max(0, cursor - 5)];
    const afterCandle = candles[Math.min(candles.length - 1, cursor + 5)];
    const preMovePct =
      beforeCandle.close > 0
        ? ((currentCandle.close - beforeCandle.close) / beforeCandle.close) * 100
        : 0;
    const postMovePct =
      currentCandle.close > 0
        ? ((afterCandle.close - currentCandle.close) / currentCandle.close) * 100
        : 0;
    const rangePct =
      currentCandle.open > 0
        ? ((currentCandle.high - currentCandle.low) / currentCandle.open) * 100
        : 0;
    const volRatio =
      beforeCandle.volume > 0 ? currentCandle.volume / beforeCandle.volume : 1;
    const eventsAtCursor = syncedEvents.filter(
      (se) => Math.abs(se.candleIdx - cursor) <= 1
    );
    return {
      beforeCandle,
      afterCandle,
      preMovePct,
      postMovePct,
      rangePct,
      volRatio,
      eventsAtCursor,
    };
  }, [candles, cursor, currentCandle, syncedEvents]);

  const activeFunding = fundingSnapshots.find((f) => f.symbol === symbol);

  // Nearest real OI point synced to replay cursor timestamp
  const cursorOi = useMemo(() => {
    if (!currentCandle || oiSeries.length === 0) return null;
    let best = oiSeries[0];
    let bestDiff = Math.abs(oiSeries[0].tsMs - currentCandle.ts);
    for (let i = 1; i < oiSeries.length; i++) {
      const d = Math.abs(oiSeries[i].tsMs - currentCandle.ts);
      if (d < bestDiff) {
        best = oiSeries[i];
        bestDiff = d;
      }
    }
    const baseOi = oiSeries[0].oiUsd || 1;
    const deltaPct = ((best.oiUsd - baseOi) / baseOi) * 100;
    return { oiUsd: best.oiUsd, deltaPct };
  }, [currentCandle, oiSeries]);

  const openOutcome =
    position && currentCandle ? evaluateReplayCandle(position, currentCandle) : null;

  const handleOpen = (side: "LONG" | "SHORT") => {
    if (!currentCandle || position) return;
    hapticMedium();
    playClick();
    const isolatedMargin = Math.min(200, Math.max(25, virtualBalance * 0.25));
    if (virtualBalance < isolatedMargin) return;
    setVirtualBalance((b) => Number((b - isolatedMargin).toFixed(2)));
    setPosition(
      openReplayPosition({
        symbol,
        side,
        entryPrice: currentCandle.close,
        leverage,
        isolatedMargin,
        openedIndex: cursor,
      })
    );
  };

  const handleManualClose = () => {
    if (!position || !currentCandle) return;
    hapticShort();
    playClick();
    const netPnl = closeReplayPosition(position, currentCandle.close);
    setVirtualBalance((b) => Math.max(0, Number((b + position.isolatedMargin + netPnl).toFixed(2))));
    setClosedHistory((h) => [
      { side: position.side, pnl: netPnl, reason: "MANUEL KAPATMA", price: currentCandle.close },
      ...h.slice(0, 7),
    ]);
    setPosition(null);
  };

  const decimals = symbol === "SOLUSDT" ? 3 : 2;
  const chartW = 680;
  const chartH = 215;

  const { minP, maxP } = useMemo(() => {
    if (visibleCandles.length === 0) return { minP: 0, maxP: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of visibleCandles) {
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
    }
    const pad = (hi - lo) * 0.08 || hi * 0.002;
    return { minP: lo - pad, maxP: hi + pad };
  }, [visibleCandles]);

  const toY = (price: number) => {
    const span = maxP - minP || 1;
    return chartH - 18 - ((price - minP) / span) * (chartH - 34);
  };

  return (
    <section className="relative overflow-hidden rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      {/* FAZ B5: Vintage Archive Header Backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden opacity-25">
        <img
          src="/scenes/replay-archive-bg.webp"
          alt=""
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 to-[#080b11]" />
      </div>

      {/* Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-sky-300 uppercase sm:text-base">
              <History className="h-4 w-4 text-sky-400" />
              Geçmiş Mum Replay &amp; Olay Forensics Laboratuvarı
            </h2>
            <DataProvenanceBadge
              kind="real_market"
              sourceLabel={source ? `Mum: ${source}` : "Binance/OKX"}
            />
            <DataProvenanceBadge
              kind="simulation"
              sourceLabel={`${syncedEvents.length} Senkron Olay`}
            />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Gerçek OHLCV geçmişini simülasyon olayları ile adım adım oynat, olay öncesi/sonrası etkiyi kıyasla ve sanal strateji dene.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SYMBOLS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                hapticShort();
                setSymbol(s);
              }}
              className={`min-h-[34px] cursor-pointer rounded-lg border px-2.5 font-mono text-[11px] font-bold transition ${
                symbol === s
                  ? "border-sky-400/70 bg-sky-500/20 text-sky-200"
                  : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {s.replace("USDT", "")}
            </button>
          ))}
          {INTERVALS.map((iv) => (
            <button
              key={iv}
              type="button"
              onClick={() => {
                hapticShort();
                setDayPreset("live");
                setIntervalOpt(iv);
              }}
              className={`min-h-[34px] cursor-pointer rounded-lg border px-2 font-mono text-[11px] font-bold transition ${
                dayPreset === "live" && interval === iv
                  ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                  : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {iv}
            </button>
          ))}
        </div>
      </div>

      {/* FAZ 5: Full Trading Day (24h) Reconstruction Selector + Session Summary */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2 font-mono text-[10px] tabular-nums">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-bold text-zinc-300 uppercase">
            <Calendar className="h-3.5 w-3.5 text-sky-400" />
            Gün Yeniden Oluşturma:
          </span>
          {DAY_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                hapticShort();
                setDayPreset(p.key);
              }}
              className={`min-h-[28px] cursor-pointer rounded-md border px-2 font-bold transition ${
                dayPreset === p.key
                  ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                  : "border-zinc-800 bg-black/50 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {daySummary && (
          <div className="flex flex-wrap items-center gap-3 text-zinc-400">
            <span>
              {daySummary.startStr} → {daySummary.endStr}
            </span>
            <span className={daySummary.chgPct >= 0 ? "font-bold text-emerald-400" : "font-bold text-rose-400"}>
              Dönem {daySummary.chgPct >= 0 ? "+" : ""}
              {daySummary.chgPct.toFixed(2)}%
            </span>
            <span>
              H:${daySummary.high.toFixed(decimals)} / L:${daySummary.low.toFixed(decimals)}
            </span>
            <span className="text-sky-300">
              {syncedTrades.length} İşlem · {syncedLiqs.length} Liq
            </span>
          </div>
        )}
      </div>

      {/* Legend + FAZ B5 Character Replay Reaction Strip */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <ChartLegend
          items={[
            { label: "Simülasyon Olayı", color: "#f59e0b" },
            { label: "Trader İşlemi", color: "#a78bfa" },
            { label: "Binance Likidasyon", color: "#ef4444" },
          ]}
        />
        {forensics && (() => {
          const move = forensics.preMovePct;
          const speakerId: TraderVoiceId =
            move <= -0.35 ? "selo" : move >= 0.35 ? "mehmet" : "sevil";
          const speakerName =
            speakerId === "selo"
              ? "Selo Roket"
              : speakerId === "mehmet"
              ? "Fitilci Mehmet"
              : "Madam Sevil";
          const note =
            speakerId === "selo"
              ? `Sert satış (%${move.toFixed(2)}) — "Burası tam tilt bölgesi, kaldıraç küçült!"`
              : speakerId === "mehmet"
              ? `Yukarı ivme (+%${move.toFixed(2)}) — "Fitili iyi yakaladı, hacmi izle!"`
              : `Sakin bant (%${move.toFixed(2)}) — "Disiplinli bekle, kırılımı teyit et."`;
          return (
            <button
              type="button"
              onClick={() => {
                hapticShort();
                speakStreetEvent(
                  speakerId,
                  move <= -0.35 ? "big_loss" : move >= 0.35 ? "wick_catch" : "big_profit",
                  (currentCandle?.close ?? 60000) + cursor,
                  true
                );
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-500/35 bg-black/70 px-2.5 py-1 text-left font-mono text-[10px] text-amber-100 transition hover:border-amber-400/70"
            >
              <CharacterAvatar
                traderId={speakerId}
                alt={speakerName}
                sizeClass="h-6 w-6"
                roundedClass="rounded-full"
              />
              <span>
                <strong className="text-amber-300">{speakerName}:</strong> {note}
              </span>
            </button>
          );
        })()}
      </div>

      {/* TODO-011: Forensic Filmstrip Desk + Interactive Crosshair Candle Chart */}
      <div className="mt-3 overflow-hidden rounded-lg border border-sky-500/30 bg-[#05070c]">
        {/* VHS / Forensic Timecode Strip + Film Sprocket Holes */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#080d18] px-3 py-1.5 font-mono text-[10px]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-sky-400/50 bg-sky-500/15 px-1.5 py-0.5 font-black text-sky-200 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
              {playing ? "OYNATILIYOR" : "KARE DONDURULDU"} · {speed}x
            </span>
            <span className="text-zinc-400">
              KARE <strong className="text-zinc-200">{cursor + 1}</strong>/{Math.max(1, candles.length)}
            </span>
          </div>
          {(() => {
            const inspected =
              hoveredIdx !== null && visibleCandles[hoveredIdx]
                ? visibleCandles[hoveredIdx]
                : currentCandle;
            if (!inspected) return null;
            const pct =
              inspected.open > 0
                ? ((inspected.close - inspected.open) / inspected.open) * 100
                : 0;
            return (
              <div className="flex flex-wrap items-center gap-2 tabular-nums text-zinc-300">
                <span className="text-sky-300/90">{formatTs(inspected.ts)}</span>
                <span>O:{inspected.open.toFixed(decimals)}</span>
                <span className="text-emerald-300">H:{inspected.high.toFixed(decimals)}</span>
                <span className="text-rose-300">L:{inspected.low.toFixed(decimals)}</span>
                <span className="font-black text-white">C:{inspected.close.toFixed(decimals)}</span>
                <span className={pct >= 0 ? "font-bold text-emerald-400" : "font-bold text-rose-400"}>
                  {pct >= 0 ? "+" : ""}
                  {pct.toFixed(2)}%
                </span>
              </div>
            );
          })()}
        </div>

        {/* Filmstrip perforation rail */}
        <div
          aria-hidden="true"
          className="flex justify-between gap-1.5 border-b border-zinc-900 bg-black/90 px-2 py-1"
        >
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className="h-1.5 w-2.5 rounded-[2px] bg-zinc-800/80" />
          ))}
        </div>

        <div className="p-2.5">
        {loading ? (
          <div className="flex h-[215px] items-center justify-center gap-2 font-mono text-xs text-zinc-400">
            <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
            Gerçek geçmiş mum verileri yükleniyor...
          </div>
        ) : error ? (
          <div className="flex h-[215px] flex-col items-center justify-center gap-2 text-center font-mono text-xs text-rose-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadCandles(symbol, interval)}
              className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-1.5 text-rose-200"
            >
              Tekrar Dene
            </button>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="h-[225px] w-full cursor-crosshair overflow-visible"
            role="img"
            aria-label={`${symbol} ${interval} geçmiş mum replay grafiği`}
            onMouseLeave={() => setHoveredIdx(null)}
            onMouseMove={(e) => {
              if (visibleCandles.length === 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * chartW;
              const slot = (chartW - 68) / Math.max(visibleCandles.length, 1);
              const idx = Math.max(0, Math.min(visibleCandles.length - 1, Math.floor(relX / slot)));
              setHoveredIdx(idx);
            }}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 14 + frac * (chartH - 32);
              const priceVal = maxP - frac * (maxP - minP);
              return (
                <g key={frac}>
                  <line x1={0} y1={y} x2={chartW - 60} y2={y} stroke="#18181b" strokeWidth={1} />
                  <text
                    x={chartW - 56}
                    y={y + 3}
                    fill="#71717a"
                    fontSize={9}
                    fontFamily="monospace"
                  >
                    ${priceVal.toFixed(decimals)}
                  </text>
                </g>
              );
            })}

            {visibleCandles.map((c, idx) => {
              const globalIdx = visibleStart + idx;
              const slot = (chartW - 68) / Math.max(visibleCandles.length, 1);
              const x = idx * slot + slot * 0.5;
              const bodyW = Math.max(3, Math.min(10, slot * 0.65));
              const isGreen = c.close >= c.open;
              const color = isGreen ? "#10b981" : "#f43f5e";
              const yHigh = toY(c.high);
              const yLow = toY(c.low);
              const yOpen = toY(c.open);
              const yClose = toY(c.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
              const hasSyncedEvent = syncedEvents.some((se) => se.candleIdx === globalIdx);
              const hasSyncedTrade = syncedTrades.some((st) => st.candleIdx === globalIdx);
              const hasSyncedLiq = syncedLiqs.some((sl) => sl.candleIdx === globalIdx);

              return (
                <g key={c.ts}>
                  {hoveredIdx === idx && (
                    <line
                      x1={x}
                      y1={10}
                      x2={x}
                      y2={chartH - 12}
                      stroke="#38bdf8"
                      strokeOpacity={0.75}
                      strokeWidth={1.1}
                      strokeDasharray="3 3"
                    />
                  )}
                  {hasSyncedEvent && (
                    <>
                      <line
                        x1={x}
                        y1={12}
                        x2={x}
                        y2={chartH - 14}
                        stroke="#f59e0b"
                        strokeOpacity={0.35}
                        strokeDasharray="2 2"
                      />
                      <circle cx={x} cy={14} r={3.5} fill="#f59e0b" />
                    </>
                  )}
                  {hasSyncedTrade && (
                    <circle cx={x} cy={24} r={3.2} fill="#a78bfa" />
                  )}
                  {hasSyncedLiq && (
                    <circle cx={x} cy={chartH - 14} r={3.4} fill="#ef4444" />
                  )}
                  <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth={1.2} />
                  <rect
                    x={x - bodyW / 2}
                    y={bodyTop}
                    width={bodyW}
                    height={bodyH}
                    fill={color}
                    rx={1}
                  />
                </g>
              );
            })}

            {/* Virtual Position Overlay Lines */}
            {position && (
              <>
                <line
                  x1={0}
                  y1={toY(position.entryPrice)}
                  x2={chartW - 60}
                  y2={toY(position.entryPrice)}
                  stroke="#38bdf8"
                  strokeDasharray="4 3"
                  strokeWidth={1.3}
                />
                <line
                  x1={0}
                  y1={toY(position.liquidationPrice)}
                  x2={chartW - 60}
                  y2={toY(position.liquidationPrice)}
                  stroke="#ef4444"
                  strokeDasharray="3 3"
                  strokeWidth={1.3}
                />
              </>
            )}
          </svg>
        )}

        {/* Scrubber + Event Step Controls */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setPlaying((p) => !p);
              }}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 font-mono text-xs font-bold text-sky-200 transition hover:bg-sky-500/30"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Duraklat" : "Oynat"}
            </button>

            {/* 1-Candle Step Back / Forward */}
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.max(0, c - 1));
              }}
              title="1 Mum Geri"
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[11px] text-zinc-300 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> 1M
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.min(candles.length - 1, c + 1));
              }}
              title="1 Mum İleri"
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[11px] text-zinc-300 hover:text-white"
            >
              1M <ChevronRight className="h-3.5 w-3.5" />
            </button>

            {/* Event-Level Forward / Backward Stepping */}
            <button
              type="button"
              disabled={syncedEvents.length === 0}
              onClick={() => jumpEvent(-1)}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2 font-mono text-[10px] font-bold text-amber-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" /> Olay
            </button>
            <button
              type="button"
              disabled={syncedEvents.length === 0}
              onClick={() => jumpEvent(1)}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2 font-mono text-[10px] font-bold text-amber-200 disabled:opacity-40"
            >
              Olay <ChevronRight className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticShort();
                setPlaying(false);
                setPosition(null);
                setCursor(Math.min(35, Math.max(0, candles.length - 1)));
              }}
              title="Sıfırla"
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-zinc-400 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1">
              <FastForward className="h-3.5 w-3.5 text-zinc-500" />
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`min-h-[32px] cursor-pointer rounded border px-1.5 font-mono text-[10px] font-bold ${
                    speed === sp
                      ? "border-sky-400/70 bg-sky-500/20 text-sky-200"
                      : "border-zinc-800 bg-zinc-950 text-zinc-500"
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          {currentCandle && (
            <div className="font-mono text-xs tabular-nums text-zinc-300">
              <span className="text-zinc-500">{formatTs(currentCandle.ts)}</span>{" "}
              · <strong className="text-white">${currentCandle.close.toFixed(decimals)}</strong>
            </div>
          )}
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, candles.length - 1)}
          value={cursor}
          onChange={(e) => {
            setPlaying(false);
            setCursor(Number(e.target.value));
          }}
          aria-label="Replay mum zaman çubuğu"
          className="mt-2 w-full accent-sky-400"
        />

        {/* TODO-011: Annotated Forensic Timeline Rail — click any drama pin to jump */}
        {candles.length > 1 && (syncedEvents.length > 0 || syncedLiqs.length > 0) && (
          <div className="relative mt-1 h-4 w-full rounded bg-zinc-900/90 px-1">
            {syncedEvents.slice(0, 24).map((se, i) => {
              const pct = (se.candleIdx / Math.max(1, candles.length - 1)) * 100;
              return (
                <button
                  key={`ev-pin-${se.event.id}-${i}`}
                  type="button"
                  title={se.event.message}
                  onClick={() => {
                    hapticShort();
                    setPlaying(false);
                    setCursor(se.candleIdx);
                  }}
                  style={{ left: `${pct}%` }}
                  className="absolute top-0.5 h-3 w-1.5 -translate-x-1/2 cursor-pointer rounded-full bg-amber-400 transition hover:scale-125"
                />
              );
            })}
            {syncedLiqs.slice(0, 24).map((sl, i) => {
              const pct = (sl.candleIdx / Math.max(1, candles.length - 1)) * 100;
              return (
                <button
                  key={`liq-pin-${sl.item.id}-${i}`}
                  type="button"
                  title={`Likidasyon: ${sl.item.symbol} ${formatCompactUsd(sl.item.notionalUsdt)}`}
                  onClick={() => {
                    hapticShort();
                    setPlaying(false);
                    setCursor(sl.candleIdx);
                  }}
                  style={{ left: `${pct}%` }}
                  className="absolute top-0.5 h-3 w-1.5 -translate-x-1/2 cursor-pointer rounded-full bg-red-500 transition hover:scale-125"
                />
              );
            })}
          </div>
        )}
        </div>
      </div>

      {/* Before vs After Event Forensics Comparison Card */}
      {forensics && (
        <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-zinc-300 uppercase">
            <span className="inline-flex items-center gap-1.5">
              <GitCompare className="h-3.5 w-3.5 text-sky-400" />
              Olay Öncesi / Anı / Sonrası Forensics (-5 Mum → An → +5 Mum)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-zinc-400">
              {activeFunding && (
                <span>
                  Funding {(Number(activeFunding.funding_rate) * 10_000).toFixed(2)} bps · OBI{" "}
                  {Number(activeFunding.imbalance).toFixed(2)}
                </span>
              )}
              {cursorOi && (
                <span className="text-sky-300">
                  OI {formatCompactUsd(cursorOi.oiUsd)} ({cursorOi.deltaPct >= 0 ? "+" : ""}
                  {cursorOi.deltaPct.toFixed(2)}%)
                </span>
              )}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-zinc-800 bg-black/60 p-2">
              <div className="text-[9px] text-zinc-500">ÖNCEKİ 5 MUM Δ</div>
              <div
                className={`font-black ${
                  forensics.preMovePct >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {forensics.preMovePct >= 0 ? "+" : ""}
                {forensics.preMovePct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-black/60 p-2">
              <div className="text-[9px] text-zinc-500">SONRAKİ 5 MUM Δ</div>
              <div
                className={`font-black ${
                  forensics.postMovePct >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {forensics.postMovePct >= 0 ? "+" : ""}
                {forensics.postMovePct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-black/60 p-2">
              <div className="text-[9px] text-zinc-500">MUM ARALIĞI (VOL)</div>
              <div className="font-black text-amber-300">
                %{forensics.rangePct.toFixed(2)}
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-black/60 p-2">
              <div className="text-[9px] text-zinc-500">HACİM KATSAYISI</div>
              <div className="font-black text-sky-300">
                {forensics.volRatio.toFixed(2)}x
              </div>
            </div>
          </div>

          {forensics.eventsAtCursor.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-zinc-800 pt-2">
              {forensics.eventsAtCursor.slice(0, 3).map((se) => (
                <div
                  key={se.event.id}
                  className="flex items-center justify-between rounded bg-amber-950/30 px-2 py-1 text-[10px] text-amber-200"
                >
                  <span className="truncate">
                    <strong className="mr-1.5">[{se.event.type}]</strong>
                    {se.event.message}
                  </span>
                  <span className="shrink-0 text-amber-400">
                    {new Date(se.event.created_at).toLocaleTimeString("tr-TR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Virtual "Ne Olurdu?" Trade Simulator */}
      <div className="mt-3 grid gap-3 lg:grid-cols-12">
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/75 p-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <span className="text-zinc-400">
              Sanal Bakiye:{" "}
              <strong className="text-amber-300">${virtualBalance.toFixed(2)}</strong>
            </span>
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-zinc-500">Kaldıraç:</span>
              {LEVERAGES.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  disabled={!!position}
                  onClick={() => setLeverage(lv)}
                  className={`min-h-[30px] cursor-pointer rounded border px-2 text-[10px] font-bold disabled:opacity-40 ${
                    leverage === lv
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : "border-zinc-800 bg-zinc-950 text-zinc-500"
                  }`}
                >
                  {lv}x
                </button>
              ))}
            </div>
          </div>

          {!position ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!currentCandle}
                onClick={() => handleOpen("LONG")}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-600/20 font-mono text-xs font-black text-emerald-200 uppercase transition hover:bg-emerald-600/35 disabled:opacity-40"
              >
                <TrendingUp className="h-4 w-4" />
                Burada LONG Aç
              </button>
              <button
                type="button"
                disabled={!currentCandle}
                onClick={() => handleOpen("SHORT")}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-600/20 font-mono text-xs font-black text-rose-200 uppercase transition hover:bg-rose-600/35 disabled:opacity-40"
              >
                <TrendingDown className="h-4 w-4" />
                Burada SHORT Aç
              </button>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-sky-950/20 p-2.5 font-mono text-xs">
              <div>
                <div className="font-bold text-white">
                  {position.side} {position.leverage}x · Giriş $
                  {position.entryPrice.toFixed(decimals)}
                </div>
                <div className="text-[10px] text-zinc-400">
                  Liq: <span className="text-rose-400">${position.liquidationPrice.toFixed(decimals)}</span>{" "}
                  · Teminat: <span className="text-amber-300">${position.isolatedMargin.toFixed(0)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {openOutcome && (
                  <span
                    className={`font-black ${
                      openOutcome.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {openOutcome.unrealizedPnl >= 0 ? "+" : ""}$
                    {openOutcome.unrealizedPnl.toFixed(2)} ({openOutcome.roePct.toFixed(1)}%)
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleManualClose}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200 hover:bg-zinc-800"
                >
                  Kapat
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Replay Trade History */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/75 p-3 font-mono text-[11px] lg:col-span-5">
          <div className="mb-1.5 text-[10px] font-bold text-zinc-400 uppercase">
            Replay Sanal İşlem Geçmişi
          </div>
          {closedHistory.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Henüz replay işlemi kapanmadı. Geçmiş bir mumda LONG/SHORT açıp Oynat&apos;a bas!
            </p>
          ) : (
            <div className="space-y-1">
              {closedHistory.slice(0, 4).map((h, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded bg-black/50 px-2 py-1"
                >
                  <span className="flex items-center gap-1 text-zinc-300">
                    {h.reason === "LİKİDASYON" && (
                      <Skull className="h-3 w-3 text-rose-400" />
                    )}
                    {h.side} · {h.reason}
                  </span>
                  <span
                    className={
                      h.pnl >= 0
                        ? "font-bold text-emerald-400"
                        : "font-bold text-rose-400"
                    }
                  >
                    {h.pnl >= 0 ? "+" : ""}${h.pnl.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export const CandleReplay = React.memo(CandleReplayInner);
