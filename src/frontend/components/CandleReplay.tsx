import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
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
import { EventRow, MarketFundingRow, PositionRow, TraderRow } from "../utils/supabase";
import { formatCompactUsd, LiveLiquidationItem } from "../utils/liquidation";
import { TraderExpression } from "../utils/avatars";
import { cinematicDirector, QualityTier } from "../utils/cinematicDirector";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { fetchViaMarketProxy } from "../utils/marketProxy";
import { playClick, playTapeClick } from "../utils/sfx";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { ChartLegend } from "./ChartPrimitives";
import { CharacterAvatar } from "./CharacterAvatar";
import { ConfirmDialog } from "./ConfirmDialog";
import { GameTooltip } from "./GameTooltip";
import { ReplayEvidenceCard, ReplayEvidenceData } from "./ReplayEvidenceCard";
import { speakAs, speakStreetEvent, TraderVoiceId } from "../utils/tts";

const SYMBOLS: ReplaySymbol[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const INTERVALS: ReplayInterval[] = ["1m", "5m", "15m", "1h"];
const SPEEDS = [1, 2, 4, 8] as const;
const LEVERAGES = [5, 10, 25, 50] as const;

const CHART_PADDING_X = 16;
const SHOCK_RING_DURATION_MS = 600;

const KNOWN_VOICE_IDS = new Set<TraderVoiceId>([
  "tefeci",
  "selo",
  "mehmet",
  "nuri",
  "kemal",
  "sevil",
]);

const DEFAULT_TRADER_NAMES: Record<TraderVoiceId, string> = {
  tefeci: "Tefeci Reis",
  selo: "Selo Roket",
  mehmet: "Fitilci Mehmet",
  nuri: "Fonlama Nuri",
  kemal: "Tahta Kemal",
  sevil: "Madam Sevil",
};

type DayReplayPreset = "live" | "today24h" | "yesterday24h" | "twoDaysAgo24h";

const DAY_PRESETS: Array<{ key: DayReplayPreset; label: string; shortLabel: string }> = [
  { key: "live", label: "Son Mumlar", shortLabel: "Son" },
  { key: "today24h", label: "Bugün (24s)", shortLabel: "Bugün" },
  { key: "yesterday24h", label: "Dün (Tam Gün)", shortLabel: "Dün" },
  { key: "twoDaysAgo24h", label: "2 Gün Önce (24s)", shortLabel: "2G Önce" },
];

interface CandleReplayProps {
  events?: EventRow[];
  fundingSnapshots?: MarketFundingRow[];
  positions?: PositionRow[];
  liveLiquidations?: LiveLiquidationItem[];
  traders?: TraderRow[];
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

interface ShockRingState {
  key: string;
  candleIdx: number;
  color: string;
}

function formatTs(tsMs: number): string {
  const d = new Date(tsMs);
  return d.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatVhsTimecode(tsMs: number, frameIdx: number): string {
  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ff = String((frameIdx * 7) % 30).padStart(2, "0");
  return `${hh}:${mm}:${ss}:${ff}`;
}

function resolveVoiceId(raw: string | null | undefined, message?: string): TraderVoiceId {
  if (raw && KNOWN_VOICE_IDS.has(raw as TraderVoiceId)) {
    return raw as TraderVoiceId;
  }
  const lower = (message ?? "").toLowerCase();
  if (lower.includes("selo")) return "selo";
  if (lower.includes("mehmet") || lower.includes("fitilci")) return "mehmet";
  if (lower.includes("nuri") || lower.includes("fonlama")) return "nuri";
  if (lower.includes("kemal") || lower.includes("tahta")) return "kemal";
  if (lower.includes("sevil") || lower.includes("madam")) return "sevil";
  return "tefeci";
}

function extractNumericPayload(
  payload: Record<string, unknown> | null | undefined,
  keys: string[]
): number | null {
  if (!payload || typeof payload !== "object") return null;
  for (const key of keys) {
    const val = payload[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function parseDollarFromMessage(msg: string): number | null {
  const mSigned = msg.match(/([+-])?\$([0-9][0-9,]*(?:\.[0-9]+)?)/);
  if (!mSigned) return null;
  const num = Number(mSigned[2].replace(/,/g, ""));
  if (!Number.isFinite(num)) return null;
  return mSigned[1] === "-" ? -num : num;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * FAZ 5 + TODO-VIS-011: Event-Synchronized Candle Replay & Forensic VHS Crime-Board Desk.
 * - Full-width ResizeObserver-scaled SVG candle chart (paddingX: 16px, >= 85% width coverage)
 * - 600ms expanding crimson/amber shockwave ring on event candles
 * - Red crime-board string connected ReplayEvidenceCard (trader avatar, real PnL, summary, voice)
 * - CRT VHS phosphor layer & real-time SMPTE frame counter
 * - Mobile single-row horizontally scrollable chip strip keeping chart above the fold
 * - Preserves evaluateReplayCandle math 100% untouched
 */
const CandleReplayInner: React.FC<CandleReplayProps> = ({
  events = [],
  fundingSnapshots = [],
  positions = [],
  liveLiquidations = [],
  traders = [],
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
  const [dismissedEvidenceKey, setDismissedEvidenceKey] = useState<string | null>(null);
  const [shockRing, setShockRing] = useState<ShockRingState | null>(null);
  const [quality, setQuality] = useState<QualityTier>(() => cinematicDirector.getQuality());
  const [measuredWidth, setMeasuredWidth] = useState<number>(960);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Virtual What-If Replay Position
  const [virtualBalance, setVirtualBalance] = useState<number>(REPLAY_START_BALANCE);
  const [leverage, setLeverage] = useState<number>(10);
  const [position, setPosition] = useState<ReplayPosition | null>(null);
  const [closedHistory, setClosedHistory] = useState<
    Array<{ side: string; pnl: number; reason: string; price: number }>
  >([]);

  const prefersReducedMotion = usePrefersReducedMotion();
  const timerRef = useRef<number | null>(null);
  const shockTimerRef = useRef<number | null>(null);
  const shockSeqRef = useRef<number>(0);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  // Subscribe to cinematic quality tier for VHS phosphor overlay gating
  useEffect(() => {
    return cinematicDirector.subscribeQuality((nextQ) => setQuality(nextQ));
  }, []);

  // Measure actual chart container width so SVG fills 100% width with 1:1 aspect ratio (zero side gaps)
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const syncWidth = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w >= 260) setMeasuredWidth(w);
    };
    syncWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.round(entry.contentRect.width);
          if (w >= 260) setMeasuredWidth(w);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncWidth);
    return () => window.removeEventListener("resize", syncWidth);
  }, []);

  const traderNameMap = useMemo(() => {
    const map: Record<string, string> = { ...DEFAULT_TRADER_NAMES };
    for (const tr of traders) {
      if (tr?.id && tr?.nickname) {
        map[tr.id] = tr.nickname;
      }
    }
    return map;
  }, [traders]);

  const loadCandles = async (
    sym: ReplaySymbol,
    iv: ReplayInterval,
    preset: DayReplayPreset = dayPreset
  ) => {
    setLoading(true);
    setPlaying(false);
    setError(null);
    setPosition(null);
    setShockRing(null);
    setDismissedEvidenceKey(null);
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

  // Unified sorted forensic event indices across events, trades, and liquidations
  const forensicEventIndices = useMemo<number[]>(() => {
    const idxSet = new Set<number>();
    for (const se of syncedEvents) idxSet.add(se.candleIdx);
    for (const st of syncedTrades) idxSet.add(st.candleIdx);
    for (const sl of syncedLiqs) idxSet.add(sl.candleIdx);
    return Array.from(idxSet).sort((a, b) => a - b);
  }, [syncedEvents, syncedTrades, syncedLiqs]);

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
  const decimals = symbol === "SOLUSDT" ? 3 : 2;

  // Resolve real crime-board evidence card when cursor sits on an event/trade/liq candle
  const activeEvidence = useMemo<ReplayEvidenceData | null>(() => {
    if (!currentCandle) return null;
    const priceLabel = `$${currentCandle.close.toFixed(decimals)}`;
    const timestampLabel = formatTs(currentCandle.ts);
    const candlePct =
      currentCandle.open > 0
        ? ((currentCandle.close - currentCandle.open) / currentCandle.open) * 100
        : 0;

    // Priority 1: Real synced Supabase event on this exact candle
    const evMatch = syncedEvents.find((se) => se.candleIdx === cursor);
    if (evMatch) {
      const ev = evMatch.event;
      const typeUpper = (ev.type ?? "").toUpperCase();
      const msgLower = (ev.message ?? "").toLowerCase();
      const traderId = resolveVoiceId(ev.trader_id, ev.message);
      const traderName = traderNameMap[traderId] ?? DEFAULT_TRADER_NAMES[traderId];

      const isLiq =
        typeUpper.includes("LIQ") ||
        msgLower.includes("likide") ||
        msgLower.includes("patladı");
      const isFear =
        typeUpper.includes("ENFORCER") ||
        typeUpper.includes("CIRAK") ||
        msgLower.includes("çırak") ||
        msgLower.includes("korku");
      const isProfit =
        typeUpper.includes("COLLECT") ||
        typeUpper.includes("PROFIT") ||
        typeUpper.includes("REPAY") ||
        msgLower.includes("tahsil") ||
        msgLower.includes("kâr");
      const isWhale = typeUpper.includes("WHALE") || msgLower.includes("balina");

      const expression: TraderExpression = isLiq
        ? "liquidated"
        : isFear
        ? "fear"
        : isProfit
        ? "profit"
        : "tilt";

      const tone: ReplayEvidenceData["tone"] =
        isLiq || isWhale ? "danger" : isProfit ? "profit" : "amber";
      const badge = isLiq
        ? "LİKİDASYON"
        : isWhale
        ? "BALİNA ŞOKU"
        : isFear
        ? "ÇIRAK BASKINI"
        : isProfit
        ? "TAHSİLAT"
        : ev.type || "SİMÜLASYON OLAYI";

      const payloadPnl = extractNumericPayload(ev.payload, [
        "pnl",
        "realized_pnl",
        "net_pnl",
        "profit",
      ]);
      const payloadAmt = extractNumericPayload(ev.payload, [
        "amount",
        "principal",
        "notional",
      ]);
      const msgDollar = parseDollarFromMessage(ev.message ?? "");

      let pnlUsd: number | null = payloadPnl;
      if (pnlUsd === null && isLiq && (payloadAmt !== null || msgDollar !== null)) {
        pnlUsd = -Math.abs(payloadAmt ?? msgDollar ?? 0);
      } else if (pnlUsd === null && isProfit && (payloadAmt !== null || msgDollar !== null)) {
        pnlUsd = Math.abs(payloadAmt ?? msgDollar ?? 0);
      }

      const pnlLabel =
        pnlUsd !== null
          ? `${pnlUsd >= 0 ? "+" : "-"}$${Math.abs(pnlUsd).toLocaleString("en-US", {
              maximumFractionDigits: 2,
            })}`
          : payloadAmt !== null
          ? `$${Math.abs(payloadAmt).toLocaleString("en-US", {
              maximumFractionDigits: 0,
            })}`
          : `MUM ${candlePct >= 0 ? "+" : ""}${candlePct.toFixed(2)}%`;

      const voiceLine = isLiq
        ? `${traderName} bu mumda likide oldu! Kaldıraç kurbanı.`
        : isWhale
        ? "Balina darbesi tahtayı sarstı, faizler fırlıyor!"
        : isFear
        ? `${traderName} kapıda çırağı görünce eli ayağı titredi.`
        : isProfit
        ? `${traderName} masadan nakdi çıkardı, kasa güldü.`
        : `${traderName} bu mumda kritik hamle yaptı.`;

      return {
        id: `ev-${ev.id}-${cursor}`,
        candleIdx: cursor,
        traderId,
        traderName,
        expression,
        badge,
        tone,
        pnlUsd,
        pnlLabel,
        summary: ev.message || `${badge} kaydı`,
        timestampLabel,
        priceLabel,
        voiceLine,
      };
    }

    // Priority 2: Real synced trader position marker on this candle
    const tradeMatch =
      syncedTrades.find((st) => st.candleIdx === cursor && st.kind === "LIQ") ??
      syncedTrades.find((st) => st.candleIdx === cursor);
    if (tradeMatch) {
      const pos = tradeMatch.position;
      const traderId = resolveVoiceId(pos.trader_id);
      const traderName = traderNameMap[traderId] ?? DEFAULT_TRADER_NAMES[traderId];
      const pnlVal = Number(pos.pnl ?? 0);
      const isLiq = tradeMatch.kind === "LIQ" || pos.status === "liquidated";
      const expression: TraderExpression = isLiq
        ? "liquidated"
        : pnlVal > 0
        ? "profit"
        : pos.mood === "panicked"
        ? "fear"
        : "tilt";
      const tone: ReplayEvidenceData["tone"] = isLiq
        ? "danger"
        : pnlVal >= 0
        ? "profit"
        : "amber";
      const badge = isLiq
        ? `POZ LİKİDE · ${pos.leverage}x`
        : tradeMatch.kind === "CLOSE"
        ? `${pos.side} KAPANDI · ${pos.leverage}x`
        : `${pos.side} AÇILDI · ${pos.leverage}x`;
      const summary =
        pos.log_reason ||
        pos.reason_entry ||
        `${pos.symbol} ${pos.side} ${pos.leverage}x · Giriş $${Number(pos.entry_price).toFixed(decimals)}`;
      const voiceLine = isLiq
        ? `${pos.leverage}x ${pos.side} pozisyonum fitilde patladı!`
        : pnlVal >= 0
        ? `${pos.symbol} ${pos.side} işlemden ${pnlVal.toFixed(0)} dolar aldım!`
        : `${pos.symbol} ${pos.side} terste yakalandım, acı tecrübe.`;

      return {
        id: `tr-${pos.id}-${tradeMatch.kind}-${cursor}`,
        candleIdx: cursor,
        traderId,
        traderName,
        expression,
        badge,
        tone,
        pnlUsd: pnlVal,
        pnlLabel: `${pnlVal >= 0 ? "+" : "-"}$${Math.abs(pnlVal).toFixed(2)}`,
        summary,
        timestampLabel,
        priceLabel,
        voiceLine,
      };
    }

    // Priority 3: Real Binance liquidation marker on this candle
    const liqMatch = syncedLiqs.find((sl) => sl.candleIdx === cursor);
    if (liqMatch) {
      const item = liqMatch.item;
      return {
        id: `liq-${item.id}-${cursor}`,
        candleIdx: cursor,
        traderId: "tefeci",
        traderName: traderNameMap.tefeci ?? "Tefeci Reis",
        expression: "tilt",
        badge: `BİNANCE ${item.liquidatedSide} LİQ`,
        tone: "danger",
        pnlUsd: -Math.abs(item.notionalUsdt),
        pnlLabel: `-${formatCompactUsd(item.notionalUsdt)}`,
        summary: `${item.symbol} ${item.liquidatedSide} tarafında ${formatCompactUsd(item.notionalUsdt)} tutarında gerçek borsa likidasyonu gerçekleşti.`,
        timestampLabel,
        priceLabel,
        voiceLine: `Piyasada ${formatCompactUsd(item.notionalUsdt)} likidasyon patladı, ortalık kan gölü!`,
      };
    }

    return null;
  }, [currentCandle, cursor, decimals, syncedEvents, syncedTrades, syncedLiqs, traderNameMap]);

  // Trigger 600ms shockwave ring ONCE whenever cursor lands on an event candle
  // Depend on primitive fields so live parent price ticks never re-fire the shockwave ring.
  const activeEvidenceId = activeEvidence?.id ?? null;
  const activeEvidenceCandleIdx = activeEvidence?.candleIdx ?? -1;
  const activeEvidenceTone = activeEvidence?.tone ?? "amber";

  useEffect(() => {
    if (!activeEvidenceId || activeEvidenceCandleIdx < 0) return;
    setDismissedEvidenceKey(null);
    shockSeqRef.current += 1;
    const ringColor =
      activeEvidenceTone === "danger"
        ? "#ef4444"
        : activeEvidenceTone === "profit"
        ? "#10b981"
        : "#f59e0b";
    setShockRing({
      key: `${activeEvidenceId}-${shockSeqRef.current}`,
      candleIdx: activeEvidenceCandleIdx,
      color: ringColor,
    });
    if (shockTimerRef.current) window.clearTimeout(shockTimerRef.current);
    shockTimerRef.current = window.setTimeout(() => {
      setShockRing(null);
    }, SHOCK_RING_DURATION_MS);

    return () => {
      if (shockTimerRef.current) window.clearTimeout(shockTimerRef.current);
    };
  }, [activeEvidenceId, activeEvidenceCandleIdx, activeEvidenceTone]);

  // Evaluate liquidation on every candle tick via real backend-mirrored engine (UNMODIFIED MATH)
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

  // Event-level stepping across all real synced events / trades / liquidations
  const jumpEvent = (dir: -1 | 1) => {
    if (forensicEventIndices.length === 0) return;
    hapticShort();
    playTapeClick("step");
    setPlaying(false);
    setDismissedEvidenceKey(null);
    if (dir === 1) {
      const next = forensicEventIndices.find((idx) => idx > cursor);
      if (next !== undefined) {
        setCursor(next);
      } else {
        // Wrap cleanly to first event candle if user is already at/past the last event
        setCursor(forensicEventIndices[0]);
      }
    } else {
      const prevs = forensicEventIndices.filter((idx) => idx < cursor);
      if (prevs.length > 0) {
        setCursor(prevs[prevs.length - 1]);
      } else {
        setCursor(forensicEventIndices[forensicEventIndices.length - 1]);
      }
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
    setVirtualBalance((b) =>
      Math.max(0, Number((b + position.isolatedMargin + netPnl).toFixed(2)))
    );
    setClosedHistory((h) => [
      { side: position.side, pnl: netPnl, reason: "MANUEL KAPATMA", price: currentCandle.close },
      ...h.slice(0, 7),
    ]);
    setPosition(null);
  };

  // Full-width responsive SVG geometry (paddingX = 16px, >= 85% candle span on desktop & mobile)
  const isNarrow = measuredWidth < 560;
  const chartW = Math.max(300, measuredWidth);
  const chartH = isNarrow ? 190 : 240;
  const plotLeft = CHART_PADDING_X;
  const plotRight = chartW - CHART_PADDING_X;
  const plotW = Math.max(120, plotRight - plotLeft);
  const slot = plotW / Math.max(visibleCandles.length, 1);

  const { minP, maxP } = useMemo(() => {
    if (visibleCandles.length === 0) return { minP: 0, maxP: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of visibleCandles) {
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
    }
    const pad = (hi - lo) * 0.1 || hi * 0.002;
    return { minP: lo - pad, maxP: hi + pad };
  }, [visibleCandles]);

  const toY = (price: number) => {
    const span = maxP - minP || 1;
    return chartH - 16 - ((price - minP) / span) * (chartH - 34);
  };

  const visibleEvidence =
    activeEvidence && dismissedEvidenceKey !== activeEvidence.id ? activeEvidence : null;

  // Coordinates of active event candle inside current SVG viewport
  const eventAnchor = useMemo(() => {
    if (!visibleEvidence) return null;
    const localIdx = visibleEvidence.candleIdx - visibleStart;
    if (localIdx < 0 || localIdx >= visibleCandles.length) return null;
    const c = visibleCandles[localIdx];
    const x = plotLeft + localIdx * slot + slot * 0.5;
    const y = Math.max(18, toY(c.high) - 6);
    const dockRight = x < chartW * 0.52;
    return { x, y, dockRight };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEvidence, visibleStart, visibleCandles, plotLeft, slot, chartW, chartH, minP, maxP]);

  // Coordinates of active 600ms shockwave ring inside current SVG viewport
  const shockAnchor = useMemo(() => {
    if (!shockRing) return null;
    const localIdx = shockRing.candleIdx - visibleStart;
    if (localIdx < 0 || localIdx >= visibleCandles.length) return null;
    const c = visibleCandles[localIdx];
    const x = plotLeft + localIdx * slot + slot * 0.5;
    const y = Math.max(18, toY(c.high) - 4);
    return { x, y, ...shockRing };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shockRing, visibleStart, visibleCandles, plotLeft, slot, chartH, minP, maxP]);

  const vhsPhosphorActive = playing && quality !== "low" && !prefersReducedMotion;
  const totalForensicCount = forensicEventIndices.length;

  return (
    <section
      data-testid="candle-replay-desk"
      className="relative overflow-hidden rounded-xl border border-zinc-800/90 bg-[#080b11] p-2.5 shadow-xl sm:p-4"
    >
      {/* FAZ B5 + TODO-VIS-022: Vintage Archive Header Backdrop (AVIF + WebP fallback) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 overflow-hidden opacity-25 sm:h-28">
        <picture>
          <source media="(max-width: 767px)" srcSet="/scenes/replay-archive-bg-mobile.avif" type="image/avif" />
          <source srcSet="/scenes/replay-archive-bg.avif" type="image/avif" />
          <source media="(max-width: 767px)" srcSet="/scenes/replay-archive-bg-mobile.webp" type="image/webp" />
          <img
            src="/scenes/replay-archive-bg.webp"
            alt=""
            className="h-full w-full object-cover"
          />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 to-[#080b11]" />
      </div>

      {/* Header — Ultra-compact on mobile so candle chart stays above the fold */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-2 sm:items-start sm:pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <h2 className="font-display flex items-center gap-1.5 text-xs font-black tracking-wider text-sky-300 uppercase sm:gap-2 sm:text-base">
              <History className="h-3.5 w-3.5 shrink-0 text-sky-400 sm:h-4 sm:w-4" />
              <span className="truncate">Geçmiş Mum Replay &amp; Olay Forensics</span>
            </h2>
            <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
              <DataProvenanceBadge
                kind="real_market"
                sourceLabel={source ? `Mum: ${source}` : "Binance/OKX"}
              />
              <DataProvenanceBadge
                kind="simulation"
                sourceLabel={`${syncedEvents.length} Senkron Olay`}
              />
            </div>
          </div>
          <p className="mt-0.5 hidden text-[11px] text-zinc-400 sm:block">
            Gerçek OHLCV geçmişini simülasyon olayları ile adım adım oynat, olay öncesi/sonrası etkiyi kıyasla ve sanal strateji dene.
          </p>
        </div>

        {/* Desktop Symbol + Interval Controls */}
        <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
          {SYMBOLS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                hapticShort();
                playClick();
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
                playClick();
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

      {/* TODO-VIS-011: Mobile Single-Row Horizontally Scrollable Time/Filter Chip Strip */}
      <div
        data-testid="replay-mobile-chip-strip"
        className="relative z-10 mt-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5 font-mono text-[10px] sm:hidden"
        style={{ scrollbarWidth: "none" }}
      >
        {SYMBOLS.map((s) => (
          <button
            key={`m-sym-${s}`}
            type="button"
            onClick={() => {
              hapticShort();
              playClick();
              setSymbol(s);
            }}
            className={`min-h-[30px] shrink-0 cursor-pointer rounded-md border px-2 font-bold transition ${
              symbol === s
                ? "border-sky-400/75 bg-sky-500/20 text-sky-200"
                : "border-zinc-800 bg-zinc-950 text-zinc-400"
            }`}
          >
            {s.replace("USDT", "")}
          </button>
        ))}

        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-zinc-800" />

        {INTERVALS.map((iv) => (
          <button
            key={`m-iv-${iv}`}
            type="button"
            onClick={() => {
              hapticShort();
              playClick();
              setDayPreset("live");
              setIntervalOpt(iv);
            }}
            className={`min-h-[30px] shrink-0 cursor-pointer rounded-md border px-2 font-bold transition ${
              dayPreset === "live" && interval === iv
                ? "border-amber-400/75 bg-amber-500/20 text-amber-200"
                : "border-zinc-800 bg-zinc-950 text-zinc-400"
            }`}
          >
            {iv}
          </button>
        ))}

        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-zinc-800" />

        {DAY_PRESETS.map((p) => (
          <button
            key={`m-day-${p.key}`}
            type="button"
            onClick={() => {
              hapticShort();
              playClick();
              setDayPreset(p.key);
            }}
            className={`min-h-[30px] shrink-0 cursor-pointer rounded-md border px-2 font-bold transition ${
              dayPreset === p.key
                ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                : "border-zinc-800 bg-zinc-950 text-zinc-400"
            }`}
          >
            {p.shortLabel}
          </button>
        ))}

        <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-950/30 px-2 py-1 text-[9.5px] font-bold text-amber-200">
          {totalForensicCount} Olay
        </span>
      </div>

      {/* Desktop Full Trading Day (24h) Reconstruction Selector + Session Summary */}
      <div className="relative z-10 mt-2.5 hidden flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2 font-mono text-[10px] tabular-nums sm:flex">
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
                playClick();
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
            <span
              className={
                daySummary.chgPct >= 0
                  ? "font-bold text-emerald-400"
                  : "font-bold text-rose-400"
              }
            >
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

      {/* Desktop Legend + Character Replay Reaction Strip (hidden on mobile above chart to protect above-the-fold) */}
      <div className="relative z-10 mt-2 hidden flex-wrap items-center justify-between gap-2 sm:flex">
        <ChartLegend
          items={[
            { label: "Simülasyon Olayı", color: "#f59e0b" },
            { label: "Trader İşlemi", color: "#a78bfa" },
            { label: "Binance Likidasyon", color: "#ef4444" },
          ]}
        />
        {forensics &&
          (() => {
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

      {/* TODO-011 + TODO-VIS-011: Forensic VHS Filmstrip Monitor + Full-Width Chart + Shock Ring + Crime-Board Card */}
      <div className="relative z-10 mt-2 overflow-hidden rounded-lg border border-sky-500/35 bg-[#05070c] sm:mt-3">
        {/* TODO-VIS-011: Subtle CRT Phosphor Vignette & Scanline Layer */}
        <div
          data-testid="replay-vhs-overlay"
          data-active={vhsPhosphorActive ? "true" : "false"}
          data-quality={quality}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
          style={{
            opacity: quality === "low" ? 0.15 : vhsPhosphorActive ? 0.9 : 0.45,
            backgroundImage: prefersReducedMotion
              ? "radial-gradient(ellipse at center, transparent 58%, rgba(8,145,178,0.14) 100%)"
              : "repeating-linear-gradient(to bottom, rgba(56,189,248,0.032) 0px, rgba(56,189,248,0.032) 1px, transparent 1px, transparent 4px), radial-gradient(ellipse at center, transparent 56%, rgba(8,145,178,0.18) 92%, rgba(2,6,23,0.52) 100%)",
            boxShadow: vhsPhosphorActive
              ? "inset 0 0 38px rgba(56, 189, 248, 0.22), inset 0 0 14px rgba(245, 158, 11, 0.12)"
              : "inset 0 0 22px rgba(14, 165, 233, 0.10)",
          }}
        />

        {/* VHS / Forensic Timecode Strip + Real-Time Frame Counter */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 border-b border-zinc-800/80 bg-[#080d18] px-2.5 py-1.5 font-mono text-[10px] sm:px-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-black uppercase ${
                playing
                  ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                  : "border-sky-400/50 bg-sky-500/15 text-sky-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  playing ? "bg-rose-400" : "bg-sky-300"
                }`}
              />
              {playing ? "OYNATILIYOR" : "KARE DONDURULDU"} · {speed}x
            </span>

            {/* Real-Time VHS SMPTE Frame Counter */}
            <span
              data-testid="replay-frame-counter"
              className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-black/60 px-1.5 py-0.5 text-[9.5px] text-sky-200 tabular-nums"
            >
              <span className="text-zinc-500">VHS-05</span>
              <span>
                FRAME{" "}
                <strong className="text-white">
                  {String(cursor + 1).padStart(3, "0")}
                </strong>
                /{String(Math.max(1, candles.length)).padStart(3, "0")}
              </span>
              {currentCandle && (
                <span className="hidden text-amber-300/90 sm:inline">
                  {formatVhsTimecode(currentCandle.ts, cursor)}
                </span>
              )}
            </span>

            <span className="hidden text-zinc-400 md:inline">
              KARE <strong className="text-zinc-200">{cursor + 1}</strong>/
              {Math.max(1, candles.length)}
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
              <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-zinc-300 sm:gap-2">
                <span className="text-sky-300/90">{formatTs(inspected.ts)}</span>
                <span className="hidden sm:inline">O:{inspected.open.toFixed(decimals)}</span>
                <span className="hidden text-emerald-300 sm:inline">
                  H:{inspected.high.toFixed(decimals)}
                </span>
                <span className="hidden text-rose-300 sm:inline">
                  L:{inspected.low.toFixed(decimals)}
                </span>
                <span className="font-black text-white">C:{inspected.close.toFixed(decimals)}</span>
                <span
                  className={
                    pct >= 0 ? "font-bold text-emerald-400" : "font-bold text-rose-400"
                  }
                >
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
          className="relative z-10 flex justify-between gap-1.5 border-b border-zinc-900 bg-black/90 px-2 py-0.5 sm:py-1"
        >
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className="h-1 w-2 rounded-[2px] bg-zinc-800/80 sm:h-1.5 sm:w-2.5" />
          ))}
        </div>

        <div className="relative z-10 p-1.5 sm:p-2.5">
          {/* Full-width Chart Stage + Crime-Board Floating ReplayEvidenceCard */}
          <div ref={chartContainerRef} className="relative w-full">
            {loading ? (
              <div
                style={{ height: chartH }}
                className="flex items-center justify-center gap-2 font-mono text-xs text-zinc-400"
              >
                <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
                Gerçek geçmiş mum verileri yükleniyor...
              </div>
            ) : error ? (
              <div
                style={{ height: chartH }}
                className="flex flex-col items-center justify-center gap-2 text-center font-mono text-xs text-rose-300"
              >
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
              <>
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  style={{ height: chartH }}
                  className="block w-full cursor-crosshair overflow-visible"
                  role="img"
                  aria-label={`${symbol} ${interval} geçmiş mum replay grafiği`}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onMouseMove={(e) => {
                    if (visibleCandles.length === 0) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX =
                      ((e.clientX - rect.left) / Math.max(1, rect.width)) * chartW;
                    const idx = Math.max(
                      0,
                      Math.min(visibleCandles.length - 1, Math.floor((relX - plotLeft) / slot))
                    );
                    setHoveredIdx(idx);
                  }}
                >
                  {/* Full-width horizontal price grid */}
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = 14 + frac * (chartH - 32);
                    return (
                      <line
                        key={`grid-${frac}`}
                        x1={plotLeft}
                        y1={y}
                        x2={plotRight}
                        y2={y}
                        stroke="#18181b"
                        strokeWidth={1}
                      />
                    );
                  })}

                  {/* Full-width Candlesticks (paddingX = 16px, >= 85% width coverage) */}
                  {visibleCandles.map((c, idx) => {
                    const globalIdx = visibleStart + idx;
                    const x = plotLeft + idx * slot + slot * 0.5;
                    const bodyW = Math.max(3, Math.min(18, slot * 0.68));
                    const isGreen = c.close >= c.open;
                    const color = isGreen ? "#10b981" : "#f43f5e";
                    const yHigh = toY(c.high);
                    const yLow = toY(c.low);
                    const yOpen = toY(c.open);
                    const yClose = toY(c.close);
                    const bodyTop = Math.min(yOpen, yClose);
                    const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
                    const isActiveCursor = globalIdx === cursor;
                    const hasSyncedEvent = syncedEvents.some((se) => se.candleIdx === globalIdx);
                    const hasSyncedTrade = syncedTrades.some((st) => st.candleIdx === globalIdx);
                    const hasSyncedLiq = syncedLiqs.some((sl) => sl.candleIdx === globalIdx);

                    return (
                      <g key={c.ts}>
                        {isActiveCursor && (
                          <line
                            x1={x}
                            y1={10}
                            x2={x}
                            y2={chartH - 12}
                            stroke="#38bdf8"
                            strokeOpacity={0.35}
                            strokeWidth={1}
                          />
                        )}
                        {hoveredIdx === idx && (
                          <line
                            x1={x}
                            y1={10}
                            x2={x}
                            y2={chartH - 12}
                            stroke="#38bdf8"
                            strokeOpacity={0.8}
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
                              strokeOpacity={0.38}
                              strokeDasharray="2 2"
                            />
                            <circle cx={x} cy={14} r={3.5} fill="#f59e0b" />
                          </>
                        )}
                        {hasSyncedTrade && <circle cx={x} cy={24} r={3.2} fill="#a78bfa" />}
                        {hasSyncedLiq && <circle cx={x} cy={chartH - 14} r={3.4} fill="#ef4444" />}
                        <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth={1.3} />
                        <rect
                          data-candle-body="true"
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
                        x1={plotLeft}
                        y1={toY(position.entryPrice)}
                        x2={plotRight}
                        y2={toY(position.entryPrice)}
                        stroke="#38bdf8"
                        strokeDasharray="4 3"
                        strokeWidth={1.3}
                      />
                      <line
                        x1={plotLeft}
                        y1={toY(position.liquidationPrice)}
                        x2={plotRight}
                        y2={toY(position.liquidationPrice)}
                        stroke="#ef4444"
                        strokeDasharray="3 3"
                        strokeWidth={1.3}
                      />
                    </>
                  )}

                  {/* Right-edge translucent overlay price labels (keeps candles full-width >=85%) */}
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = 14 + frac * (chartH - 32);
                    const priceVal = maxP - frac * (maxP - minP);
                    const labelText = `$${priceVal.toFixed(decimals)}`;
                    const pillW = Math.max(46, labelText.length * 5.8 + 8);
                    return (
                      <g key={`lbl-${frac}`} pointerEvents="none">
                        <rect
                          x={chartW - pillW - 2}
                          y={y - 7}
                          width={pillW}
                          height={13}
                          rx={3}
                          fill="#05070c"
                          fillOpacity={0.82}
                        />
                        <text
                          x={chartW - 6}
                          y={y + 3}
                          textAnchor="end"
                          fill="#94a3b8"
                          fontSize={9}
                          fontFamily="monospace"
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })}

                  {/* TODO-VIS-011: Red Crime-Board String Connector from Event Candle to ReplayEvidenceCard */}
                  {eventAnchor && (
                    <g data-testid="replay-crime-string">
                      {isNarrow ? (
                        <line
                          x1={eventAnchor.x}
                          y1={eventAnchor.y}
                          x2={eventAnchor.x}
                          y2={chartH}
                          stroke="#ef4444"
                          strokeWidth={1.6}
                          strokeDasharray="4 2.5"
                          strokeOpacity={0.9}
                        />
                      ) : (
                        <path
                          d={`M ${eventAnchor.x.toFixed(1)} ${eventAnchor.y.toFixed(1)} Q ${(
                            (eventAnchor.x + (eventAnchor.dockRight ? chartW - 304 : 304)) /
                            2
                          ).toFixed(1)} ${Math.max(14, eventAnchor.y - 24).toFixed(1)} ${(
                            eventAnchor.dockRight ? chartW - 304 : 304
                          ).toFixed(1)} 34`}
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth={1.7}
                          strokeDasharray="5 3"
                          strokeOpacity={0.9}
                        />
                      )}
                      <circle
                        cx={eventAnchor.x}
                        cy={eventAnchor.y}
                        r={4.2}
                        fill="#ef4444"
                        stroke="#fef08a"
                        strokeWidth={1.4}
                      />
                    </g>
                  )}

                  {/* TODO-VIS-011: 600ms Expanding Crimson/Amber Event Shockwave Ring */}
                  {shockAnchor && (
                    <g key={shockAnchor.key}>
                      {prefersReducedMotion ? (
                        <circle
                          data-testid="replay-shock-ring"
                          data-reduced-motion="true"
                          cx={shockAnchor.x}
                          cy={shockAnchor.y}
                          r={16}
                          fill="none"
                          stroke={shockAnchor.color}
                          strokeWidth={2.2}
                          strokeOpacity={0.85}
                        />
                      ) : (
                        <>
                          <m.circle
                            data-testid="replay-shock-ring"
                            data-reduced-motion="false"
                            cx={shockAnchor.x}
                            cy={shockAnchor.y}
                            fill="none"
                            stroke={shockAnchor.color}
                            strokeWidth={2.4}
                            initial={{ r: 5, opacity: 0.95 }}
                            animate={{ r: 34, opacity: 0 }}
                            transition={{ duration: 0.6, ease: "easeOut" }}
                          />
                          <m.circle
                            cx={shockAnchor.x}
                            cy={shockAnchor.y}
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth={1.4}
                            initial={{ r: 4, opacity: 0.85 }}
                            animate={{ r: 22, opacity: 0 }}
                            transition={{ duration: 0.52, delay: 0.08, ease: "easeOut" }}
                          />
                        </>
                      )}
                    </g>
                  )}
                </svg>

                {/* Desktop Floating Crime-Board ReplayEvidenceCard (docked opposite the event candle) */}
                {!isNarrow && (
                  <AnimatePresence mode="wait">
                    {visibleEvidence && eventAnchor && (
                      <div
                        className={`pointer-events-auto absolute top-2 z-30 w-[296px] ${
                          eventAnchor.dockRight ? "right-2" : "left-2"
                        }`}
                      >
                        <ReplayEvidenceCard
                          evidence={visibleEvidence}
                          reducedMotion={prefersReducedMotion}
                          onSpeak={(evData) => {
                            hapticShort();
                            playClick();
                            speakAs(evData.traderId, evData.voiceLine);
                          }}
                          onDismiss={() => setDismissedEvidenceKey(visibleEvidence.id)}
                        />
                      </div>
                    )}
                  </AnimatePresence>
                )}

                {/* Mobile Anchored Crime-Board ReplayEvidenceCard (cleanly below chart with red stem) */}
                {isNarrow && (
                  <AnimatePresence mode="wait">
                    {visibleEvidence && (
                      <div className="relative mt-1.5">
                        <ReplayEvidenceCard
                          evidence={visibleEvidence}
                          reducedMotion={prefersReducedMotion}
                          onSpeak={(evData) => {
                            hapticShort();
                            playClick();
                            speakAs(evData.traderId, evData.voiceLine);
                          }}
                          onDismiss={() => setDismissedEvidenceKey(visibleEvidence.id)}
                        />
                      </div>
                    )}
                  </AnimatePresence>
                )}
              </>
            )}
          </div>

          {/* Scrubber + Cassette Event Step Controls */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-800/80 pt-2 sm:mt-2.5 sm:gap-2 sm:pt-2.5">
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                data-testid="replay-play-btn"
                onClick={() => {
                  hapticShort();
                  playTapeClick("press");
                  setPlaying((p) => !p);
                }}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-sky-500/60 bg-sky-500/20 px-2.5 font-mono text-xs font-bold text-sky-200 transition hover:bg-sky-500/30 sm:min-h-[36px] sm:px-3"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "Duraklat" : "Oynat"}
              </button>

              {/* 1-Candle Step Back / Forward */}
              <GameTooltip accent="sky" content="1 Mum Geri Sar">
                <button
                  type="button"
                  onClick={() => {
                    hapticShort();
                    playTapeClick("step");
                    setPlaying(false);
                    setCursor((c) => Math.max(0, c - 1));
                  }}
                  /* D5.2 (a11y): görünen "1M" etiketi adda geçmeli (WCAG 2.5.3). */
                  aria-label="1M — 1 mum geri sar"
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[11px] text-zinc-300 hover:text-white sm:min-h-[36px]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> 1M
                </button>
              </GameTooltip>
              <GameTooltip accent="sky" content="1 Mum İleri Sar">
                <button
                  type="button"
                  onClick={() => {
                    hapticShort();
                    playTapeClick("step");
                    setPlaying(false);
                    setCursor((c) => Math.min(candles.length - 1, c + 1));
                  }}
                  aria-label="1M — 1 mum ileri sar"
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[11px] text-zinc-300 hover:text-white sm:min-h-[36px]"
                >
                  1M <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </GameTooltip>

              {/* Event-Level Forward / Backward Stepping */}
              <button
                type="button"
                data-testid="replay-prev-event-btn"
                disabled={forensicEventIndices.length === 0}
                onClick={() => jumpEvent(-1)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-900/40 disabled:opacity-40 sm:min-h-[36px]"
              >
                <ChevronLeft className="h-3 w-3" /> Olay
              </button>
              <button
                type="button"
                data-testid="replay-next-event-btn"
                disabled={forensicEventIndices.length === 0}
                onClick={() => jumpEvent(1)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-900/40 disabled:opacity-40 sm:min-h-[36px]"
              >
                Olay <ChevronRight className="h-3 w-3" />
              </button>

              <GameTooltip
                accent="amber"
                content={
                  position
                    ? "Açık simülasyon pozisyonunu iptal edip başa sar"
                    : "Replay simülasyonunu başa sar"
                }
              >
                <button
                  type="button"
                  data-testid="replay-reset-btn"
                  onClick={() => {
                    hapticShort();
                    playTapeClick("press");
                    if (position) {
                      setConfirmResetOpen(true);
                    } else {
                      setPlaying(false);
                      setShockRing(null);
                      setCursor(Math.min(35, Math.max(0, candles.length - 1)));
                    }
                  }}
                  aria-label="Replay simülasyonunu sıfırla"
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-zinc-400 hover:text-white sm:min-h-[36px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </GameTooltip>

              <div className="flex items-center gap-1">
                <FastForward className="h-3.5 w-3.5 text-zinc-500" />
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      hapticShort();
                      playTapeClick("step");
                      setSpeed(sp);
                    }}
                    className={`min-h-[30px] cursor-pointer rounded border px-1.5 font-mono text-[10px] font-bold sm:min-h-[32px] ${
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
                <span className="text-zinc-500">{formatTs(currentCandle.ts)}</span> ·{" "}
                <strong className="text-white">${currentCandle.close.toFixed(decimals)}</strong>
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
                      playClick();
                      setPlaying(false);
                      setDismissedEvidenceKey(null);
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
                      playClick();
                      setPlaying(false);
                      setDismissedEvidenceKey(null);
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
              <div className="font-black text-amber-300">%{forensics.rangePct.toFixed(2)}</div>
            </div>
            <div className="rounded border border-zinc-800 bg-black/60 p-2">
              <div className="text-[9px] text-zinc-500">HACİM KATSAYISI</div>
              <div className="font-black text-sky-300">{forensics.volRatio.toFixed(2)}x</div>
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
                  Liq:{" "}
                  <span className="text-rose-400">
                    ${position.liquidationPrice.toFixed(decimals)}
                  </span>{" "}
                  · Teminat:{" "}
                  <span className="text-amber-300">${position.isolatedMargin.toFixed(0)}</span>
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
                    {h.reason === "LİKİDASYON" && <Skull className="h-3 w-3 text-rose-400" />}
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

      <ConfirmDialog
        open={confirmResetOpen}
        title="Replay Simülasyonunu Sıfırla"
        subtitle="Açık pozisyon ve geçmiş kayıtları temizlenecek"
        tone="amber"
        confirmLabel="Sıfırla"
        cancelLabel="Devam Et"
        description={
          <>
            Açık{" "}
            <strong className="text-amber-300">
              {position ? `${position.leverage}x ${position.side}` : "simülasyon"}
            </strong>{" "}
            pozisyonun iptal edilecek ve kasa yeniden{" "}
            <strong className="text-emerald-300">${REPLAY_START_BALANCE}</strong> başlangıç
            bakiyesine sarılacak. Emin misin?
          </>
        }
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          setPlaying(false);
          setPosition(null);
          setShockRing(null);
          setCursor(Math.min(35, Math.max(0, candles.length - 1)));
        }}
      />
    </section>
  );
};

export const CandleReplay = React.memo(CandleReplayInner);
