import React, { useEffect, useRef, useState } from "react";
import { Box, Layers, Radar, ShieldAlert } from "lucide-react";
import { MarketFundingRow } from "../utils/supabase";
import { ReplaySymbol } from "../utils/candleReplay";
import { OpenPosition } from "./LivePnL";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { hapticShort } from "../utils/haptics";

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

interface WallLifecycleEvent {
  id: number;
  tsMs: number;
  symbol: string;
  side: "BID" | "ASK";
  action: "OLUŞTU" | "BÜYÜDÜ" | "ÇEKİLDİ / SPOOF";
  price: number;
  sharePct: number;
}

interface DepthSnapshot {
  bids: DepthLevel[];
  asks: DepthLevel[];
  obi: number;
  wallAlert: string | null;
  spoofAlert: string | null;
  spoofSide: "bid" | "ask" | null;
  spoofIndex: number;
  maxBidQty: number;
  maxAskQty: number;
  tsMs: number;
}

const DEPTH_WSS =
  "wss://fstream.binance.com/public/stream?streams=btcusdt@depth20@100ms/ethusdt@depth20@100ms/solusdt@depth20@100ms";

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
export const OrderbookDepthVisualizer: React.FC<OrderbookDepthVisualizerProps> = ({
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
  const booksRef = useRef<Record<string, DepthSnapshot>>({});
  const wallEventIdRef = useRef<number>(0);
  const symbolRef = useRef<ReplaySymbol>(symbol);
  symbolRef.current = symbol;
  const viewModeRef = useRef<"2d" | "3d">(viewMode);
  viewModeRef.current = viewMode;

  // Reset OBI rolling tape cleanly when switching master symbol
  useEffect(() => {
    setObiHistory([]);
    const snap = fundingSnapshots.find((s) => s.symbol === symbol);
    if (snap && !booksRef.current[symbol]) {
      setMeta((prev) => ({ ...prev, obi: snap.imbalance }));
    }
  }, [symbol, fundingSnapshots]);

  // Connect live Binance depth20@100ms WebSocket
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let lastUiSync = 0;

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(DEPTH_WSS);
      ws.onopen = () => setDepthConnected(true);
      ws.onclose = () => {
        setDepthConnected(false);
        if (!closed) retryTimer = window.setTimeout(connect, 3000);
      };
      ws.onerror = () => setDepthConnected(false);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const stream: string = msg.stream ?? "";
          const d = msg.data;
          if (!d || !Array.isArray(d.b) || !Array.isArray(d.a)) return;
          const sym = stream.split("@")[0]?.toUpperCase();
          if (!sym) return;

          const bids: DepthLevel[] = d.b
            .slice(0, 14)
            .map((r: [string, string]) => ({
              price: parseFloat(r[0]),
              qty: parseFloat(r[1]),
            }))
            .filter((x: DepthLevel) => x.price > 0 && x.qty > 0);
          const asks: DepthLevel[] = d.a
            .slice(0, 14)
            .map((r: [string, string]) => ({
              price: parseFloat(r[0]),
              qty: parseFloat(r[1]),
            }))
            .filter((x: DepthLevel) => x.price > 0 && x.qty > 0);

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
          const bidShare = bidVol > 0 ? (maxBid.qty / bidVol) * 100 : 0;
          const askShare = askVol > 0 ? (maxAsk.qty / askVol) * 100 : 0;

          let wallAlert: string | null = null;
          if (bidShare >= 26) {
            wallAlert = `ALIM DUVARI @ $${maxBid.price.toFixed(dec)} (%${Math.round(bidShare)} derinlik)`;
          } else if (askShare >= 26) {
            wallAlert = `SATIM DUVARI @ $${maxAsk.price.toFixed(dec)} (%${Math.round(askShare)} derinlik)`;
          }

          const now = Date.now();
          const prev = booksRef.current[sym];
          let spoofAlert: string | null = prev?.spoofAlert ?? null;
          let spoofSide: "bid" | "ask" | null = prev?.spoofSide ?? null;
          let spoofIndex = prev?.spoofIndex ?? -1;

          if (prev && now - prev.tsMs <= 1000) {
            const bidJump =
              prev.maxBidQty > 0 ? (maxBid.qty - prev.maxBidQty) / prev.maxBidQty : 0;
            const askJump =
              prev.maxAskQty > 0 ? (maxAsk.qty - prev.maxAskQty) / prev.maxAskQty : 0;

            if (Math.abs(bidJump) >= 0.45 && bidShare >= 22) {
              const action: WallLifecycleEvent["action"] =
                bidJump > 0.75 ? "OLUŞTU" : bidJump > 0 ? "BÜYÜDÜ" : "ÇEKİLDİ / SPOOF";
              spoofAlert = `BID DUVARI ${action} @ $${maxBid.price.toFixed(dec)}`;
              spoofSide = "bid";
              spoofIndex = maxBidIdx;
              if (sym === symbolRef.current) {
                wallEventIdRef.current += 1;
                const evt: WallLifecycleEvent = {
                  id: wallEventIdRef.current,
                  tsMs: now,
                  symbol: sym,
                  side: "BID",
                  action,
                  price: maxBid.price,
                  sharePct: Math.round(bidShare),
                };
                setWallEvents((list) => [evt, ...list].slice(0, 6));
              }
            } else if (Math.abs(askJump) >= 0.45 && askShare >= 22) {
              const action: WallLifecycleEvent["action"] =
                askJump > 0.75 ? "OLUŞTU" : askJump > 0 ? "BÜYÜDÜ" : "ÇEKİLDİ / SPOOF";
              spoofAlert = `ASK DUVARI ${action} @ $${maxAsk.price.toFixed(dec)}`;
              spoofSide = "ask";
              spoofIndex = maxAskIdx;
              if (sym === symbolRef.current) {
                wallEventIdRef.current += 1;
                const evt: WallLifecycleEvent = {
                  id: wallEventIdRef.current,
                  tsMs: now,
                  symbol: sym,
                  side: "ASK",
                  action,
                  price: maxAsk.price,
                  sharePct: Math.round(askShare),
                };
                setWallEvents((list) => [evt, ...list].slice(0, 6));
              }
            }
          }

          booksRef.current[sym] = {
            bids,
            asks,
            obi,
            wallAlert,
            spoofAlert,
            spoofSide,
            spoofIndex,
            maxBidQty: maxBid.qty,
            maxAskQty: maxAsk.qty,
            tsMs: now,
          };

          if (sym === symbolRef.current && now - lastUiSync >= 350) {
            lastUiSync = now;
            const bestBid = bids[0]?.price ?? 0;
            const bestAsk = asks[0]?.price ?? 0;
            const spreadBps =
              bestBid > 0 && bestAsk > bestBid
                ? ((bestAsk - bestBid) / bestBid) * 10000
                : 0;
            setMeta({ obi, wallAlert, spoofAlert, spreadBps, bestBid, bestAsk });
            setObiHistory((hist) => [...hist.slice(-59), obi]);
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
  }, []);

  // Clean Canvas Renderer: Readable 2D Cumulative Depth Curve (Default) OR 3D Isometric Columns
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(175, Math.round(rect.height));

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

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
            const isWall = book.spoofSide === "bid" && book.spoofIndex === idx;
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
            const isWall = book.spoofSide === "ask" && book.spoofIndex === idx;
            ctx.fillStyle = isWall ? "#facc15" : "rgba(248, 113, 113, 0.55)";
            ctx.fillRect(x, h - padBottom - barH, Math.max(2, stepAsk * 0.45), barH);
          });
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
            const isSpoofBid = book.spoofSide === "bid" && book.spoofIndex === i;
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
            const isSpoofAsk = book.spoofSide === "ask" && book.spoofIndex === i;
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
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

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

        {/* Depth Canvas */}
        <div className="mt-2.5 overflow-hidden rounded-lg border border-zinc-800/90">
          <canvas
            ref={canvasRef}
            className="block h-[175px] w-full"
            aria-label="Gerçek Binance kümülatif emir defteri derinliği"
          />
        </div>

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
