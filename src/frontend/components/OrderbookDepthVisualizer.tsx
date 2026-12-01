import React, { useEffect, useRef, useState } from "react";
import { Box, Hand, Layers, Radar, ShieldAlert } from "lucide-react";
import { MarketFundingRow } from "../utils/supabase";
import { ReplaySymbol } from "../utils/candleReplay";
import { OpenPosition } from "./LivePnL";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { hapticShort } from "../utils/haptics";
import { binanceStreamHub } from "../utils/binanceStreamHub";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";
import {
  detectObiSweepCrossing,
  OBI_SWEEP_DURATION_MS,
  ObiSweepState,
  resolveBattleRoomEffectMode,
  sweepProgress01,
} from "../utils/battleRoomTelemetry";
import {
  advanceWallTracker,
  emptyWallTracker,
  WallAction,
  WallEvent,
  WallTrackerState,
} from "../utils/wallLifecycle";

interface OrderbookDepthVisualizerProps {
  symbol: ReplaySymbol;
  fundingSnapshots: MarketFundingRow[];
  openPositions?: OpenPosition[];
  onFocusTimestamp?: (timeSec: number) => void;
}

interface DepthLevel {
  price: number;
  qty: number;
}

/** Spoof/duvar uyarısının ekranda kalma süresi (bu süre sonunda dürüstçe temizlenir). */
const SPOOF_ALERT_TTL_MS = 15_000;

/** Kayan nokta toleranslı seviye eşleşmesi — duvar vurgusu yalnız AYNI fiyat seviyesinde. */
function sameLevelPrice(price: number, target: number | null): boolean {
  if (target === null || !Number.isFinite(price) || !Number.isFinite(target)) return false;
  const scale = Math.max(1, Math.abs(price), Math.abs(target));
  return Math.abs(price - target) <= 1e-9 * scale;
}

interface WallLifecycleEvent {
  id: number;
  tsMs: number;
  symbol: string;
  side: "BID" | "ASK";
  action: WallAction;
  price: number;
  sharePct: number;
}

interface DepthSnapshot {
  bids: DepthLevel[];
  asks: DepthLevel[];
  obi: number;
  wallAlert: string | null;
  spoofAlert: string | null;
  /** Aynı fiyat seviyesi eşleşmesiyle vurgulanacak duvar fiyatı (indeks DEĞİL). */
  spoofPrice: number | null;
  spoofAlertTsMs: number;
  tsMs: number;
}

function drawIsoPillar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  halfW: number,
  isoD: number,
  height: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  highlightGold: boolean
) {
  const topY = baseY - height;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY);
  ctx.lineTo(cx, topY + isoD);
  ctx.lineTo(cx, baseY + isoD);
  ctx.lineTo(cx - halfW, baseY);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + halfW, topY);
  ctx.lineTo(cx, topY + isoD);
  ctx.lineTo(cx, baseY + isoD);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, topY - isoD);
  ctx.lineTo(cx + halfW, topY);
  ctx.lineTo(cx, topY + isoD);
  ctx.lineTo(cx - halfW, topY);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();

  if (highlightGold) {
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/**
 * FAZ 2.3: Order Flow Intelligence (Synchronized to master terminal symbol).
 * - Default readable Cumulative Bid/Ask Depth Curve + opt-in 3D Isometric Column mode
 * - Rolling OBI (Orderbook Imbalance) History Sparkline (last 60 real samples)
 * - Order Wall Lifecycle & Spoofing Event Timeline (formed / grew / vanished) synced to chart
 * - Strict visual separation between REAL Binance Orderbook vs Simulation Positions
 */
const OrderbookDepthVisualizerInner: React.FC<OrderbookDepthVisualizerProps> = ({
  symbol,
  fundingSnapshots,
  openPositions = [],
  onFocusTimestamp,
}) => {
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [depthConnected, setDepthConnected] = useState(false);
  const [obiHistory, setObiHistory] = useState<number[]>([]);
  const [wallEvents, setWallEvents] = useState<WallLifecycleEvent[]>([]);
  const [meta, setMeta] = useState<{
    obi: number;
    wallAlert: string | null;
    spoofAlert: string | null;
    spreadBps: number;
    bestBid: number;
    bestAsk: number;
  }>({
    obi: 0,
    wallAlert: null,
    spoofAlert: null,
    spreadBps: 0,
    bestBid: 0,
    bestAsk: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lifecycle = useCanvasLifecycle(canvasRef, {
    minWidth: 280,
    minHeight: 175,
    defaultWidth: 360,
    defaultHeight: 200,
    threshold: 0.02,
  });
  const booksRef = useRef<Record<string, DepthSnapshot>>({});
  const wallEventIdRef = useRef<number>(0);
  const symbolRef = useRef<ReplaySymbol>(symbol);
  symbolRef.current = symbol;
  const viewModeRef = useRef<"2d" | "3d">(viewMode);
  viewModeRef.current = viewMode;

  // TODO-VIS-020: gerçek OBI serisinden türeyen neon süpürme durumu (yeni veri hattı YOK).
  // Sembol anahtarı ile tutulur: sembol değişince önceki sembolün OBI'si referans ALINMAZ.
  const prevObiRef = useRef<{ symbol: string; obi: number } | null>(null);
  // TODO-VIS-020 (bakım): duvar yaşam döngüsü, aynı fiyat seviyesi anahtarıyla izlenir.
  const wallTrackerRef = useRef<WallTrackerState>(emptyWallTracker());
  const sweepRef = useRef<ObiSweepState | null>(null);
  const reducedMotionRef = useRef<boolean>(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  // TODO-VIS-020: mobil dokunmatik fiyat/derinlik inceleme (touch-scrub) — mevcut veriden okur
  const scrubRef = useRef<{ active: boolean; x: number }>({ active: false, x: 0 });
  const scrubTelemetryRef = useRef<string>("");

  // Reset OBI rolling tape cleanly when switching master symbol
  useEffect(() => {
    setObiHistory([]);
    // Sembol değişimi: OBI referansı, aktif süpürme ve duvar takibi sıfırlanır →
    // yeni sembolün İLK karesi referans kare olur (semboller arası sahte geçiş üretilmez).
    prevObiRef.current = null;
    sweepRef.current = null;
    wallTrackerRef.current = emptyWallTracker();
    const el = canvasRef.current;
    if (el) {
      el.dataset.obiSweep = "none";
      el.dataset.obiSweepIntensity = "";
      el.dataset.obiSweepMode = "";
    }
    const snap = fundingSnapshots.find((s) => s.symbol === symbol);
    if (snap && !booksRef.current[symbol]) {
      setMeta((prev) => ({ ...prev, obi: snap.imbalance }));
    }
  }, [symbol, fundingSnapshots]);

  // FAZ 7: Subscribe to centralized multiplexed Binance Public Stream Hub (eliminates duplicate WS)
  useEffect(() => {
    let lastUiSync = 0;

    const unsubStatus = binanceStreamHub.subscribeStatus((tel) => {
      setDepthConnected(tel.connected);
    });

    const unsubDepth = binanceStreamHub.subscribeDepth((frame) => {
      const { symbol: sym, bids, asks, tsMs: now } = frame;
      const bidVol = bids.reduce((a, b) => a + b.qty, 0);
      const askVol = asks.reduce((a, b) => a + b.qty, 0);
      const total = bidVol + askVol;
      const obi = total > 0 ? (bidVol - askVol) / total : 0;

      let maxBidIdx = 0;
      let maxBid = { price: 0, qty: 0 };
      bids.forEach((b, idx) => {
        if (b.qty > maxBid.qty) {
          maxBid = b;
          maxBidIdx = idx;
        }
      });

      let maxAskIdx = 0;
      let maxAsk = { price: 0, qty: 0 };
      asks.forEach((a, idx) => {
        if (a.qty > maxAsk.qty) {
          maxAsk = a;
          maxAskIdx = idx;
        }
      });

      const dec = sym === "SOLUSDT" ? 3 : 2;
      const bestBid = bids[0]?.price ?? 0;
      const bestAsk = asks[0]?.price ?? 0;
      const bidShare = bidVol > 0 ? (maxBid.qty / bidVol) * 100 : 0;
      const askShare = askVol > 0 ? (maxAsk.qty / askVol) * 100 : 0;

      let wallAlert: string | null = null;
      if (bidShare >= 26) {
        wallAlert = `ALIM DUVARI @ $${maxBid.price.toFixed(dec)} (%${Math.round(bidShare)} derinlik)`;
      } else if (askShare >= 26) {
        wallAlert = `SATIM DUVARI @ $${maxAsk.price.toFixed(dec)} (%${Math.round(askShare)} derinlik)`;
      }

      const prev = booksRef.current[sym];
      const prevAlertFresh = Boolean(prev && now - prev.spoofAlertTsMs <= SPOOF_ALERT_TTL_MS);
      let spoofAlert: string | null = prevAlertFresh ? prev?.spoofAlert ?? null : null;
      let spoofPrice: number | null = prevAlertFresh ? prev?.spoofPrice ?? null : null;
      let spoofAlertTsMs = prevAlertFresh ? prev?.spoofAlertTsMs ?? 0 : 0;

      // TODO-VIS-020 (bakım): spoof kararı, AYNI FİYAT SEVİYESİNDEKİ duvarın yaşam döngüsünden
      // gelir (advanceWallTracker). En büyük emir miktarının yer değiştirmesi spoof sayılmaz;
      // kanıt yetersizse etiket "ÇEKİLDİ" olur, "SPOOF" denmez.
      if (sym === symbolRef.current) {
        const bidUpdate = advanceWallTracker(wallTrackerRef.current, {
          side: "bid",
          levels: bids,
          sideTotalQty: bidVol,
          bestPrice: bestBid,
          tsMs: now,
        });
        const askUpdate = advanceWallTracker(bidUpdate.state, {
          side: "ask",
          levels: asks,
          sideTotalQty: askVol,
          bestPrice: bestAsk,
          tsMs: now,
        });
        wallTrackerRef.current = askUpdate.state;

        const events = [bidUpdate.event, askUpdate.event].filter(
          (e): e is WallEvent => Boolean(e)
        );
        const actionRank = (e: WallEvent) =>
          e.action === "ÇEKİLDİ / SPOOF"
            ? 4
            : e.action === "ÇEKİLDİ"
            ? 3
            : e.action === "OLUŞTU"
            ? 2
            : 1;
        events.sort((a, b) => actionRank(b) - actionRank(a) || b.sharePct - a.sharePct);
        const primary = events[0] ?? null;
        const el = canvasRef.current;

        if (primary) {
          wallEventIdRef.current += 1;
          const evt: WallLifecycleEvent = {
            id: wallEventIdRef.current,
            tsMs: now,
            symbol: sym,
            side: primary.side === "bid" ? "BID" : "ASK",
            action: primary.action,
            price: primary.price,
            sharePct: primary.sharePct,
          };
          setWallEvents((list) => [evt, ...list].slice(0, 6));
          spoofAlert = `${evt.side} DUVARI ${primary.action} @ $${primary.price.toFixed(dec)}`;
          spoofPrice = primary.price;
          spoofAlertTsMs = now;
          if (el) {
            el.dataset.wallEvent = primary.action;
            el.dataset.wallEventPrice = primary.price.toFixed(dec);
            el.dataset.wallEventEvidence = primary.evidence;
            el.dataset.wallEventLifetimeMs = String(primary.lifetimeMs);
          }
        }
      }

      booksRef.current[sym] = {
        bids,
        asks,
        obi,
        wallAlert,
        spoofAlert,
        spoofPrice,
        spoofAlertTsMs,
        tsMs: now,
      };

      // TODO-VIS-020: gerçek OBI geçişi → neon süpürme (yalnızca eşik YENİ aşıldığında)
      if (sym === symbolRef.current) {
        // Sembol-anahtarlı referans: başka sembolün OBI'si ile karşılaştırma yapılmaz.
        const prevEntry = prevObiRef.current;
        const prevObi = prevEntry && prevEntry.symbol === sym ? prevEntry.obi : null;
        const crossing = detectObiSweepCrossing(prevObi, obi, now);
        prevObiRef.current = { symbol: sym, obi };
        if (crossing) {
          sweepRef.current = crossing;
          const el = canvasRef.current;
          if (el) {
            const mode = resolveBattleRoomEffectMode(
              lifecycle.qualityRef.current ?? "balanced",
              reducedMotionRef.current
            );
            el.dataset.obiSweep = crossing.side;
            el.dataset.obiSweepDurationMs = String(OBI_SWEEP_DURATION_MS);
            el.dataset.obiSweepIntensity = crossing.intensity01.toFixed(3);
            el.dataset.obiSweepMode = mode;
          }
        }
      }

      if (sym === symbolRef.current && now - lastUiSync >= 350) {
        lastUiSync = now;
        const spreadBps =
          bestBid > 0 && bestAsk > bestBid
            ? ((bestAsk - bestBid) / bestBid) * 10000
            : 0;
        setMeta({ obi, wallAlert, spoofAlert, spreadBps, bestBid, bestAsk });
        setObiHistory((hist) => [...hist.slice(-59), obi]);
      }
    });

    return () => {
      unsubStatus();
      unsubDepth();
    };
  }, []);

  // TODO-003 / FAZ G1: Unified Canvas Lifecycle (ResizeObserver + IO + DPR cap + shared FPS Watchdog)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let lastMs = 0;

    return lifecycle.startLoop((nowPerf: number) => {
      if (lifecycle.isPaused()) {
        lifecycle.resetFpsWindow(nowPerf);
        return;
      }
      const quality = lifecycle.qualityRef.current;
      const targetFps = quality === "high" ? 30 : quality === "balanced" ? 24 : 10;
      const minFrameMs = lifecycle.getFrameIntervalMs(targetFps);
      if (nowPerf - lastMs < minFrameMs) return;
      lastMs = nowPerf;
      lifecycle.reportFrame(nowPerf, targetFps);

      const { width: w, height: h, dpr } = lifecycle.syncBackingStore(canvas);

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = "#06090f";
      ctx.fillRect(0, 0, w, h);

      // Clean institutional horizontal gridlines
      ctx.strokeStyle = "rgba(51, 65, 85, 0.25)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const gy = (h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const book = booksRef.current[symbolRef.current];
      const midX = w / 2;
      const padBottom = 22;
      const chartH = h - padBottom - 16;
      const dec = symbolRef.current === "SOLUSDT" ? 3 : 2;

      if (book && book.bids.length > 0 && book.asks.length > 0) {
        if (viewModeRef.current === "2d") {
          let cumBid = 0;
          const bidPoints = book.bids.map((b) => {
            cumBid += b.qty;
            return { ...b, cum: cumBid };
          });
          let cumAsk = 0;
          const askPoints = book.asks.map((a) => {
            cumAsk += a.qty;
            return { ...a, cum: cumAsk };
          });
          const maxCum = Math.max(cumBid, cumAsk, 0.0001);
          const maxSingle = Math.max(
            ...book.bids.map((b) => b.qty),
            ...book.asks.map((a) => a.qty),
            0.0001
          );

          // Left: Cumulative Bid Curve + Individual Wall Bars
          const stepBid = (midX - 14) / Math.max(1, bidPoints.length);
          ctx.beginPath();
          ctx.moveTo(midX - 4, h - padBottom);
          bidPoints.forEach((pt, idx) => {
            ctx.lineTo(
              midX - 4 - idx * stepBid,
              h - padBottom - (pt.cum / maxCum) * chartH
            );
          });
          ctx.lineTo(10, h - padBottom);
          ctx.closePath();
          ctx.fillStyle = "rgba(16, 185, 129, 0.22)";
          ctx.fill();
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 2;
          ctx.stroke();

          bidPoints.forEach((pt, idx) => {
            const x = midX - 6 - idx * stepBid;
            const barH = Math.max(2, (pt.qty / maxSingle) * (chartH * 0.48));
            const isWall = sameLevelPrice(pt.price, book.spoofPrice);
            ctx.fillStyle = isWall ? "#facc15" : "rgba(52, 211, 153, 0.55)";
            ctx.fillRect(x - stepBid * 0.3, h - padBottom - barH, Math.max(2, stepBid * 0.45), barH);
          });

          // Right: Cumulative Ask Curve + Individual Wall Bars
          const stepAsk = (midX - 14) / Math.max(1, askPoints.length);
          ctx.beginPath();
          ctx.moveTo(midX + 4, h - padBottom);
          askPoints.forEach((pt, idx) => {
            ctx.lineTo(
              midX + 4 + idx * stepAsk,
              h - padBottom - (pt.cum / maxCum) * chartH
            );
          });
          ctx.lineTo(w - 10, h - padBottom);
          ctx.closePath();
          ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
          ctx.fill();
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2;
          ctx.stroke();

          askPoints.forEach((pt, idx) => {
            const x = midX + 6 + idx * stepAsk;
            const barH = Math.max(2, (pt.qty / maxSingle) * (chartH * 0.48));
            const isWall = sameLevelPrice(pt.price, book.spoofPrice);
            ctx.fillStyle = isWall ? "#facc15" : "rgba(248, 113, 113, 0.55)";
            ctx.fillRect(x, h - padBottom - barH, Math.max(2, stepAsk * 0.45), barH);
          });

          // TODO-VIS-020: mobil dokunmatik fiyat/derinlik incelemesi (touch-scrub).
          // Aynı kümülatif derinlik noktalarından okur — yeni veri hattı YOK.
          const scrubEl = canvasRef.current;
          const scrub = scrubRef.current;
          if (!scrub.active) {
            if (scrubEl && scrubEl.dataset.scrubActive === "true") {
              scrubEl.dataset.scrubActive = "false";
              scrubEl.dataset.scrubPrice = "";
              scrubEl.dataset.scrubCum = "";
              scrubEl.dataset.scrubSide = "";
              scrubTelemetryRef.current = "";
            }
          } else {
            const sx = Math.max(12, Math.min(w - 12, scrub.x));
            const onBid = sx < midX;
            const pts = onBid ? bidPoints : askPoints;
            const step = onBid ? stepBid : stepAsk;
            const idxRaw = onBid
              ? Math.round((midX - 6 - sx) / Math.max(0.0001, step))
              : Math.round((sx - midX - 6) / Math.max(0.0001, step));
            const point = pts[Math.max(0, Math.min(pts.length - 1, idxRaw))];
            if (point) {
              const curveY = h - padBottom - (point.cum / maxCum) * chartH;
              ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
              ctx.lineWidth = 1;
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(sx, 8);
              ctx.lineTo(sx, h - padBottom);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.arc(sx, curveY, 3.5, 0, Math.PI * 2);
              ctx.fillStyle = onBid ? "#6ee7b7" : "#fca5a5";
              ctx.fill();

              const label = `${onBid ? "BID" : "ASK"} $${point.price.toFixed(dec)} · ${point.qty.toFixed(3)} · KÜM ${point.cum.toFixed(2)}`;
              ctx.font = "bold 9px ui-monospace, SFMono-Regular, monospace";
              const tw = ctx.measureText(label).width + 10;
              const bx = Math.max(6, Math.min(w - tw - 6, sx - tw / 2));
              ctx.fillStyle = "rgba(9, 9, 11, 0.92)";
              ctx.fillRect(bx, 10, tw, 15);
              ctx.strokeStyle = "rgba(251, 191, 36, 0.6)";
              ctx.strokeRect(bx, 10, tw, 15);
              ctx.fillStyle = "#fde68a";
              ctx.textAlign = "left";
              ctx.fillText(label, bx + 5, 21);

              const sig = `${point.price.toFixed(dec)}|${point.cum.toFixed(3)}|${onBid ? "bid" : "ask"}`;
              if (scrubEl && scrubTelemetryRef.current !== sig) {
                scrubTelemetryRef.current = sig;
                scrubEl.dataset.scrubActive = "true";
                scrubEl.dataset.scrubPrice = point.price.toFixed(dec);
                scrubEl.dataset.scrubCum = point.cum.toFixed(3);
                scrubEl.dataset.scrubSide = onBid ? "bid" : "ask";
              }
            }
          }
        } else {
          // 3D Isometric Column View (opt-in)
          const levels = Math.min(10, book.bids.length, book.asks.length);
          const maxQty = Math.max(
            ...book.bids.slice(0, levels).map((b) => b.qty),
            ...book.asks.slice(0, levels).map((a) => a.qty),
            0.0001
          );
          const slotW = (midX - 22) / Math.max(1, levels);
          const halfW = Math.max(5, Math.min(12, slotW * 0.4));
          const isoD = Math.max(3, halfW * 0.45);

          for (let i = levels - 1; i >= 0; i--) {
            const bid = book.bids[i];
            const bx = midX - 12 - i * slotW - halfW;
            const isSpoofBid = sameLevelPrice(bid.price, book.spoofPrice);
            drawIsoPillar(
              ctx,
              bx,
              h - padBottom - i * 3,
              halfW,
              isoD,
              Math.max(8, (bid.qty / maxQty) * (chartH * 0.78)),
              isSpoofBid ? "#fde047" : "#6ee7b7",
              isSpoofBid ? "#eab308" : "#10b981",
              isSpoofBid ? "#a16207" : "#047857",
              isSpoofBid
            );

            const ask = book.asks[i];
            const ax = midX + 12 + i * slotW + halfW;
            const isSpoofAsk = sameLevelPrice(ask.price, book.spoofPrice);
            drawIsoPillar(
              ctx,
              ax,
              h - padBottom - i * 3,
              halfW,
              isoD,
              Math.max(8, (ask.qty / maxQty) * (chartH * 0.78)),
              isSpoofAsk ? "#fde047" : "#fca5a5",
              isSpoofAsk ? "#eab308" : "#ef4444",
              isSpoofAsk ? "#a16207" : "#991b1b",
              isSpoofAsk
            );
          }
        }

        // TODO-VIS-020: gerçek OBI eşik geçişinde baskın tarafa neon enerji süpürmesi.
        // Aynı gerçek derinlik verisi, aynı canvas döngüsü — ek timer/rAF YOK.
        const sweep = sweepRef.current;
        if (sweep) {
          const progress = sweepProgress01(sweep.startedMs, Date.now());
          const mode = resolveBattleRoomEffectMode(quality, reducedMotionRef.current);
          if (progress >= 1) {
            sweepRef.current = null;
            const el = canvasRef.current;
            if (el) el.dataset.obiSweep = "none";
          } else {
            const isBid = sweep.side === "bid";
            const edgeX = isBid ? 10 : w - 10;
            const innerX = isBid ? midX - 6 : midX + 6;
            const span = innerX - edgeX;
            const neon = isBid ? "16, 185, 129" : "244, 63, 94";
            if (mode === "static") {
              // prefers-reduced-motion / low power: animasyonsuz sabit neon kenar
              ctx.strokeStyle = `rgba(${neon}, 0.85)`;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(edgeX, 8);
              ctx.lineTo(edgeX, h - padBottom);
              ctx.stroke();
            } else {
              const bandW = Math.max(18, Math.abs(span) * 0.16);
              const travel = Math.max(0, Math.abs(span) - bandW);
              const bx0 = isBid
                ? edgeX + progress * travel
                : edgeX - progress * travel - bandW;
              const grad = ctx.createLinearGradient(bx0, 0, bx0 + bandW, 0);
              grad.addColorStop(0, `rgba(${neon}, 0)`);
              grad.addColorStop(0.55, `rgba(${neon}, ${(0.16 + 0.34 * sweep.intensity01).toFixed(3)})`);
              grad.addColorStop(1, `rgba(${neon}, 0)`);
              ctx.fillStyle = grad;
              ctx.fillRect(bx0, 8, bandW, h - padBottom - 8);

              const leadX = isBid ? bx0 + bandW : bx0;
              ctx.strokeStyle = `rgba(${neon}, ${(0.9 - progress * 0.6).toFixed(3)})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(leadX, 8);
              ctx.lineTo(leadX, h - padBottom);
              ctx.stroke();
            }
          }
        }

        // Center Spread Divider
        ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(midX, 8);
        ctx.lineTo(midX, h - padBottom);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = "bold 10px ui-monospace, SFMono-Regular, monospace";
        ctx.fillStyle = "#6ee7b7";
        ctx.textAlign = "left";
        ctx.fillText(`BID $${book.bids[0].price.toFixed(dec)}`, 10, h - 6);
        ctx.fillStyle = "#94a3b8";
        ctx.textAlign = "center";
        ctx.fillText("SPREAD", midX, h - 6);
        ctx.fillStyle = "#fca5a5";
        ctx.textAlign = "right";
        ctx.fillText(`ASK $${book.asks[0].price.toFixed(dec)}`, w - 10, h - 6);
      } else {
        ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
        ctx.fillStyle = "#64748b";
        ctx.textAlign = "center";
        ctx.fillText("Canlı Binance depth20@100ms verisi bekleniyor...", midX, h / 2);
      }

      ctx.restore();
    });
  }, [lifecycle]);

  // TODO-VIS-020: dokunmatik tarama tutamaçları. `touch-action: pan-y` sayesinde dikey sayfa
  // kaydırması bozulmaz ve doküman yatay taşma (overflowX) üretmez.
  const handleScrubStart = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    scrubRef.current = { active: true, x: ev.clientX - rect.left };
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch {
      /* pointer capture desteklenmiyorsa tarama yine çalışır */
    }
  };

  const handleScrubMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scrubRef.current.active) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    scrubRef.current = { active: true, x: ev.clientX - rect.left };
  };

  const handleScrubEnd = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    scrubRef.current = { active: false, x: scrubRef.current.x };
    try {
      if (ev.currentTarget.hasPointerCapture(ev.pointerId)) {
        ev.currentTarget.releasePointerCapture(ev.pointerId);
      }
    } catch {
      /* yoksay */
    }
  };

  const obiPct = Math.round(meta.obi * 100);
  const bidRatioPct = Math.max(5, Math.min(95, Math.round(((meta.obi + 1) / 2) * 100)));
  const activeAlert = meta.spoofAlert ?? meta.wallAlert;
  const symbolSimPositions = openPositions.filter((p) => p.symbol === symbol);
  const dec = symbol === "SOLUSDT" ? 3 : 2;

  return (
    <section className="flex h-full flex-col justify-between rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-zinc-100 uppercase">
                <Layers className="h-4 w-4 text-emerald-400" />
                Order Flow Intelligence ({symbol.replace("USDT", "")})
              </h3>
              <DataProvenanceBadge
                kind="real_market"
                sourceLabel={depthConnected ? "Depth20 100ms" : "Worker OBI"}
                disconnected={!depthConnected && obiHistory.length === 0}
              />
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Kümülatif derinlik, OBI geçmişi ve büyük duvar yaşam döngüsü.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticShort();
              setViewMode((m) => (m === "2d" ? "3d" : "2d"));
            }}
            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-[10px] font-bold text-zinc-300 hover:text-white"
          >
            <Box className="h-3.5 w-3.5 text-emerald-400" />
            {viewMode === "2d" ? "Derinlik Eğrisi" : "3D Sütunlar"}
          </button>
        </div>

        {/* Live OBI Imbalance Bar */}
        <div className="mt-2.5 space-y-1 font-mono text-[11px] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="font-bold text-emerald-400">BID %{bidRatioPct}</span>
            <span className="font-bold text-zinc-200">
              OBI {obiPct >= 0 ? "+" : ""}
              {obiPct}% {meta.spreadBps > 0 ? `· ${meta.spreadBps.toFixed(2)} bps` : ""}
            </span>
            <span className="font-bold text-rose-400">ASK %{100 - bidRatioPct}</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-900">
            <div
              className="h-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${bidRatioPct}%` }}
            />
            <div
              className="h-full bg-rose-500 transition-all duration-200"
              style={{ width: `${100 - bidRatioPct}%` }}
            />
          </div>
        </div>

        {/* Depth Canvas + TODO-VIS-020 touch-scrub ipucu */}
        <div className="mt-2.5 overflow-hidden rounded-lg border border-zinc-800/90">
          <canvas
            ref={canvasRef}
            data-testid="orderbook-depth-canvas"
            className="block h-[175px] w-full cursor-crosshair"
            style={{ touchAction: "pan-y" }}
            onPointerDown={handleScrubStart}
            onPointerMove={handleScrubMove}
            onPointerUp={handleScrubEnd}
            onPointerCancel={handleScrubEnd}
            onPointerLeave={handleScrubEnd}
            aria-label="Gerçek Binance kümülatif emir defteri derinliği (parmağını sürükleyerek fiyat/derinlik incele)"
          />
        </div>

        {/* TODO-VIS-020: touch-scrub ipucu — yeni veri hattı yok, mevcut derinlik okunuyor */}
        <p
          data-testid="depth-scrub-hint"
          className="mt-1.5 flex items-center gap-1 font-mono text-[9px] text-zinc-500"
        >
          <Hand className="h-3 w-3 shrink-0 text-emerald-500/80" />
          Parmağını grafik üzerinde sürükle → gerçek fiyat / kümülatif derinlik oku.
        </p>

        {/* Rolling OBI Imbalance History Sparkline */}
        <div className="mt-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-zinc-400">
            <span>OBI GEÇMİŞİ (Son {obiHistory.length} örnek)</span>
            <span className={obiPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {obiPct >= 0 ? "Alıcı Baskın" : "Satıcı Baskın"}
            </span>
          </div>
          <svg viewBox="0 0 240 36" className="h-9 w-full">
            <line x1="0" y1="18" x2="240" y2="18" stroke="#27272a" strokeDasharray="3 3" />
            {obiHistory.length >= 2 && (
              <polyline
                fill="none"
                stroke={obiPct >= 0 ? "#10b981" : "#f43f5e"}
                strokeWidth="1.6"
                points={obiHistory
                  .map((v, idx) => {
                    const x = (idx / Math.max(1, obiHistory.length - 1)) * 240;
                    const y = 18 - Math.max(-1, Math.min(1, v)) * 15;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ")}
              />
            )}
          </svg>
        </div>

        {/* Wall Lifecycle & Spoofing Timeline */}
        <div className="mt-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2 font-mono text-[10px]">
          <div className="flex items-center gap-1.5 text-zinc-300">
            {activeAlert ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            ) : (
              <Radar className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            )}
            <span className={activeAlert ? "font-bold text-amber-200" : "text-zinc-400"}>
              {activeAlert ?? "Büyük duvar taraması aktif — Emir defteri dengeli."}
            </span>
          </div>

          {wallEvents.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-zinc-800/80 pt-1.5">
              {wallEvents.slice(0, 3).map((we) => (
                <button
                  key={we.id}
                  type="button"
                  onClick={() => onFocusTimestamp?.(Math.floor(we.tsMs / 1000))}
                  className="flex w-full cursor-pointer items-center justify-between rounded px-1.5 py-0.5 text-left transition hover:bg-zinc-900"
                >
                  <span
                    className={
                      we.side === "BID" ? "text-emerald-300" : "text-rose-300"
                    }
                  >
                    {we.side} {we.action} @ ${we.price.toFixed(dec)}
                  </span>
                  <span className="text-zinc-500">
                    %{we.sharePct} · {new Date(we.tsMs).toLocaleTimeString("tr-TR")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Separation: Active Simulation Orders on This Symbol */}
      {symbolSimPositions.length > 0 && (
        <div className="mt-2.5 rounded-lg border border-amber-500/25 bg-amber-950/15 px-2.5 py-1.5 font-mono text-[10px] text-amber-200/90">
          <span className="font-bold text-amber-300">SİMÜLASYON EMİRLERİ (Ayrı Katman):</span>{" "}
          {symbolSimPositions
            .map((p) => `${p.nickname.split(" ")[0]} ${p.side} @ $${p.entryPrice.toFixed(dec)}`)
            .join(" · ")}
        </div>
      )}
    </section>
  );
};

export const OrderbookDepthVisualizer = React.memo(OrderbookDepthVisualizerInner);
