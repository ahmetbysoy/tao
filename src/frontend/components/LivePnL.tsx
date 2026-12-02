import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  Activity,
  Crosshair,
  Flame,
  ShieldAlert,
  WifiOff,
  XCircle,
  Zap,
} from "lucide-react";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { playKillSwitchSnap, playTapeClick } from "../utils/sfx";
import {
  cardEnter,
  cardEnterTransition,
  edgeFlashAnimation,
  MAX_STAGGER_ITEMS,
  tactileTap,
} from "../utils/motion";
import { CharacterAvatar } from "./CharacterAvatar";
import { GameTooltip } from "./GameTooltip";
import { SceneStateCard } from "./SceneStateCard";
import { TraderExpression } from "../utils/avatars";
import { TICK_RING_CAPACITY, TickHistoryRing } from "../utils/tickHistoryRing";

export interface OpenPosition {
  positionId: string;
  traderId: string;
  nickname: string;
  symbol: string;
  side: "LONG" | "SHORT";
  entryPrice: number;
  qty: number;
  leverage: number;
  isolatedMargin: number;
  liquidationPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  reasonEntry: string;
}

interface LivePnLProps {
  positions: OpenPosition[];
  livePrices: Record<string, number>;
  binanceConnected: boolean;
  priceHistory?: TickHistoryRing | null;
  onForceClose: (pos: OpenPosition) => void;
}

const HOLD_DURATION_MS = 900;
const SPARK_W = 320;
const SPARK_H = 38;
const SPARK_PAD_X = 4;
const SPARK_PAD_Y = 5;

interface PositionSparklineProps {
  symbol: string;
  entryPrice: number;
  side: "LONG" | "SHORT";
  decimals: number;
  binanceConnected: boolean;
  priceHistory?: TickHistoryRing | null;
}

const PositionSparkline = React.memo<PositionSparklineProps>(
  ({ symbol, entryPrice, side, decimals, binanceConnected, priceHistory }) => {
    const [revision, setRevision] = useState<number>(() =>
      priceHistory ? priceHistory.getRevision() : 0
    );

    useEffect(() => {
      if (!priceHistory) return;
      const unsub = priceHistory.subscribe(() => {
        setRevision(priceHistory.getRevision());
      });
      const onVis = () => {
        if (!document.hidden) priceHistory.flushIfDirty();
      };
      document.addEventListener("visibilitychange", onVis);
      return () => {
        unsub();
        document.removeEventListener("visibilitychange", onVis);
      };
    }, [priceHistory]);

    const ticks =
      binanceConnected && priceHistory ? priceHistory.getTicks(symbol) : [];
    const tickCount = ticks.length;

    if (tickCount === 0) {
      return (
        <div
          data-testid="position-sparkline"
          data-symbol={symbol}
          data-tick-count={0}
          data-revision={revision}
          className="mt-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/90 px-2.5 py-2"
        >
          <div className="flex items-center justify-between font-mono text-[9px] text-zinc-500">
            <span className="uppercase tracking-wider">Son {TICK_RING_CAPACITY} Tik · {symbol}</span>
            <span>0/{TICK_RING_CAPACITY}</span>
          </div>
          <div
            data-testid="sparkline-empty"
            className="mt-1 flex h-[30px] items-center justify-center rounded border border-dashed border-zinc-800/90 font-mono text-[10px] text-zinc-500"
          >
            {binanceConnected
              ? "Gerçek Binance fiyat geçmişi bekleniyor..."
              : "Binance akışı bekleniyor..."}
          </div>
        </div>
      );
    }

    let minVal = entryPrice;
    let maxVal = entryPrice;
    for (let i = 0; i < tickCount; i++) {
      const v = ticks[i];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    const span = maxVal - minVal;
    const usableH = SPARK_H - SPARK_PAD_Y * 2;
    const mapY = (price: number): number =>
      span <= 1e-12
        ? SPARK_H / 2
        : SPARK_PAD_Y + ((maxVal - price) / span) * usableH;

    const entryY = mapY(entryPrice);
    const lastTick = ticks[tickCount - 1];
    const inProfit = side === "LONG" ? lastTick >= entryPrice : lastTick <= entryPrice;
    const stroke = inProfit ? "#34d399" : "#f43f5e";
    const areaFill = inProfit ? "rgba(16, 185, 129, 0.14)" : "rgba(244, 63, 94, 0.14)";

    let polylinePoints = "";
    let polygonPoints = "";
    let headX = SPARK_W / 2;
    let headY = mapY(lastTick);

    if (tickCount >= 2) {
      const usableW = SPARK_W - SPARK_PAD_X * 2;
      const pts: string[] = new Array(tickCount);
      for (let i = 0; i < tickCount; i++) {
        const x = SPARK_PAD_X + (i / (tickCount - 1)) * usableW;
        const y = mapY(ticks[i]);
        pts[i] = `${x.toFixed(1)},${y.toFixed(1)}`;
        if (i === tickCount - 1) {
          headX = x;
          headY = y;
        }
      }
      polylinePoints = pts.join(" ");
      polygonPoints = `${SPARK_PAD_X.toFixed(1)},${entryY.toFixed(1)} ${polylinePoints} ${(
        SPARK_W - SPARK_PAD_X
      ).toFixed(1)},${entryY.toFixed(1)}`;
    }

    return (
      <div
        data-testid="position-sparkline"
        data-symbol={symbol}
        data-tick-count={tickCount}
        data-revision={revision}
        data-first-tick={ticks[0]}
        data-last-tick={lastTick}
        className="mt-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/90 px-2.5 py-1.5"
      >
        <div className="mb-1 flex items-center justify-between font-mono text-[9px] tabular-nums text-zinc-400">
          <span className="uppercase tracking-wider">
            Son {TICK_RING_CAPACITY} Tik · {symbol}
          </span>
          <span>
            {tickCount}/{TICK_RING_CAPACITY} · Giriş ${entryPrice.toFixed(decimals)}
          </span>
        </div>
        <svg
          viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
          preserveAspectRatio="none"
          className="block h-[38px] w-full overflow-visible"
          role="img"
          aria-label={`${symbol} son ${tickCount} gerçek fiyat tiki`}
        >
          <line
            data-testid="sparkline-entry-line"
            x1={SPARK_PAD_X}
            x2={SPARK_W - SPARK_PAD_X}
            y1={entryY.toFixed(1)}
            y2={entryY.toFixed(1)}
            stroke="rgba(251, 191, 36, 0.78)"
            strokeWidth="1"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
          {tickCount >= 2 && (
            <>
              <polygon points={polygonPoints} fill={areaFill} />
              <polyline
                data-testid="sparkline-line"
                data-tick-count={tickCount}
                fill="none"
                stroke={stroke}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                points={polylinePoints}
              />
            </>
          )}
          <circle
            data-testid="sparkline-head"
            cx={headX.toFixed(1)}
            cy={headY.toFixed(1)}
            r="2.4"
            fill={stroke}
          />
        </svg>
      </div>
    );
  }
);
PositionSparkline.displayName = "PositionSparkline";

const HoldToForceCloseButton: React.FC<{ onConfirm: () => void }> = ({ onConfirm }) => {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const startRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const activeRef = useRef<boolean>(false);
  const firedRef = useRef<boolean>(false);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const stopHold = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) stopHold();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", stopHold);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", stopHold);
      stopHold();
    };
  }, [stopHold]);

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    if (typeof document !== "undefined" && document.hidden) return;
    if (activeRef.current) return;

    activeRef.current = true;
    firedRef.current = false;
    startRef.current = performance.now();
    setHolding(true);
    setProgress(0);
    hapticShort();
    playTapeClick("step");

    const tick = (now: number) => {
      rafRef.current = 0;
      if (!activeRef.current || (typeof document !== "undefined" && document.hidden)) {
        stopHold();
        return;
      }
      const pct = Math.min(100, ((now - startRef.current) / HOLD_DURATION_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (activeRef.current && !firedRef.current) {
          firedRef.current = true;
          activeRef.current = false;
          hapticMedium();
          playKillSwitchSnap();
          onConfirmRef.current();
        }
        stopHold();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!activeRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (
      e.clientX < rect.left - 8 ||
      e.clientX > rect.right + 8 ||
      e.clientY < rect.top - 8 ||
      e.clientY > rect.bottom + 8
    ) {
      stopHold();
    }
  };

  const hatchSlidePct = holding ? Math.min(104, 78 + progress * 0.26) : 0;

  return (
    <GameTooltip
      accent="rose"
      align="end"
      content="Mekanik Kill-Switch: Zorla kapatmak için 900ms basılı tut"
    >
      <button
        type="button"
        data-testid="kill-switch-btn"
        data-holding={holding ? "true" : "false"}
        data-progress={Math.round(progress)}
        onPointerDown={startHold}
        onPointerMove={handlePointerMove}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onContextMenu={(e) => e.preventDefault()}
        /* WCAG 2.5.3 label-content-name-mismatch: erişilebilir ad, butonun GÖRÜNEN
           tüm metnini içermek zorunda. Görünen metin iki parçalı:
             - sol yarı: "ZORLA KAPAT" / basılı tutarken "KAPAT %n"
             - emniyet kapağı: "BASILI TUT"
           Bu yüzden ad dinamik kurulur; sabit metin audit'te 18 düğümde ihlal veriyordu. */
        /* Not: Ad, görünen metinlerin BİRLEŞİK halini bitişik içermeli. axe görünen
           metni "ZORLA KAPAT BASILI TUT" olarak normalize eder; araya tire koymak
           kuralı yine düşürüyordu. */
        aria-label={`${
          holding ? `KAPAT ${Math.round(progress)}%` : "ZORLA KAPAT"
        } BASILI TUT — 900 ms basılı tut (mekanik kill-switch)`}
        className="relative inline-flex min-h-[46px] min-w-[142px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-red-500/75 bg-zinc-950 px-3 text-[11px] font-black tracking-wider uppercase shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)] select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        {/* Armed chamber crimson charge bar (GPU scaleX) */}
        <span
          aria-hidden="true"
          data-testid="kill-switch-fill"
          className="pointer-events-none absolute inset-0 origin-left bg-gradient-to-r from-red-700 via-red-600 to-rose-500"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
        <span className="relative z-10 inline-flex items-center gap-1.5 font-mono text-[11px] font-black text-rose-100">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          {holding ? `KAPAT ${Math.round(progress)}%` : "ZORLA KAPAT"}
        </span>

        {/* Mechanical yellow-black hazard-striped sliding safety cover */}
        <span
          data-testid="kill-switch-cover"
          data-cover-open={holding ? "true" : "false"}
          className="hazard-tape-banner pointer-events-none absolute inset-0 z-20 flex items-center justify-center border border-amber-400/60 px-2 shadow-md transition-transform duration-150 ease-out"
          style={{ transform: `translate3d(${hatchSlidePct}%, 0, 0)` }}
        >
          <span className="hazard-tape-capsule inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-black tracking-wider uppercase">
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-400" />
            {/* WCAG 2.5.3: axe görünür metni alt düğümlerden BOŞLUKSUZ birleştirir
                ("ZORLA KAPATBASILI TUT"). Baştaki boşluk, erişilebilir addaki
                "ZORLA KAPAT BASILI TUT" ile eşleşmeyi sağlar (görsel etkisi yok). */}
            {" BASILI TUT"}
          </span>
        </span>
      </button>
    </GameTooltip>
  );
};

interface PositionCardProps {
  pos: OpenPosition;
  idx: number;
  livePx: number | undefined;
  binanceConnected: boolean;
  priceHistory?: TickHistoryRing | null;
  onForceClose: (pos: OpenPosition) => void;
}

const PositionCard: React.FC<PositionCardProps> = ({
  pos,
  idx,
  livePx,
  binanceConnected,
  priceHistory,
  onForceClose,
}) => {
  const current = livePx ?? pos.entryPrice;
  const rawPnl =
    pos.side === "LONG"
      ? (current - pos.entryPrice) * pos.qty
      : (pos.entryPrice - current) * pos.qty;
  const roiPct = pos.isolatedMargin > 0 ? (rawPnl / pos.isolatedMargin) * 100 : 0;
  const isProfit = rawPnl >= 0;

  const distEntryToLiq = Math.abs(pos.entryPrice - pos.liquidationPrice);
  const adverseMove =
    pos.side === "LONG"
      ? Math.max(0, pos.entryPrice - current)
      : Math.max(0, current - pos.entryPrice);
  const liqDangerPct =
    distEntryToLiq > 0
      ? Math.min(100, Math.round((adverseMove / distEntryToLiq) * 100))
      : 0;
  const distToLiqPct =
    current > 0 ? (Math.abs(current - pos.liquidationPrice) / current) * 100 : 0;
  const liqBarScale = Math.max(0.04, Math.min(1, liqDangerPct / 100));
  const isCriticalDanger = liqDangerPct >= 65;
  const decimals = pos.symbol === "SOLUSDT" ? 3 : 2;
  const expression: TraderExpression = isCriticalDanger
    ? "fear"
    : roiPct >= 20
    ? "profit"
    : roiPct <= -20
    ? "tilt"
    : "idle";

  // Event-based one-shot crimson edge highlight when crossing into critical danger (no idle pulse)
  const wasCriticalRef = useRef<boolean>(false);
  const [dangerFlashKey, setDangerFlashKey] = useState<number>(0);

  useEffect(() => {
    if (isCriticalDanger && !wasCriticalRef.current) {
      wasCriticalRef.current = true;
      setDangerFlashKey((k) => k + 1);
    } else if (!isCriticalDanger && wasCriticalRef.current) {
      wasCriticalRef.current = false;
    }
  }, [isCriticalDanger]);

  return (
    <m.div
      data-testid="live-pnl-card"
      data-symbol={pos.symbol}
      data-position-id={pos.positionId}
      data-danger-tier={isCriticalDanger ? "critical" : liqDangerPct >= 30 ? "warn" : "safe"}
      initial={idx < MAX_STAGGER_ITEMS ? cardEnter.initial : false}
      animate={cardEnter.animate}
      exit={{ opacity: 0, x: 24, scale: 0.98 }}
      transition={cardEnterTransition(idx)}
      className={`relative overflow-hidden rounded-xl border p-3.5 transition-colors sm:p-4 ${
        isCriticalDanger
          ? "border-red-500/90 bg-gradient-to-br from-red-950/55 via-zinc-950/95 to-zinc-950 shadow-[0_0_20px_rgba(220,38,38,0.22)]"
          : isProfit
          ? "border-emerald-500/55 bg-gradient-to-br from-emerald-950/35 via-zinc-950/95 to-zinc-950"
          : "border-red-600/70 bg-gradient-to-br from-red-950/40 via-zinc-950/95 to-zinc-950"
      }`}
    >
      {dangerFlashKey > 0 && (
        <m.span
          key={dangerFlashKey}
          aria-hidden="true"
          data-testid="liq-critical-flash"
          {...edgeFlashAnimation}
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center bg-gradient-to-r from-transparent via-red-400 to-transparent"
        />
      )}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <CharacterAvatar
            traderId={pos.traderId}
            alt={pos.nickname}
            expression={expression}
            fear={isCriticalDanger}
            sizeClass="h-11 w-11"
            roundedClass="rounded-xl"
            showExpressionBadge
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display text-sm font-bold text-white sm:text-base">
                {pos.nickname}
              </span>
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-zinc-200">
                {pos.symbol}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${
                  pos.side === "LONG"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-red-500/20 text-red-300"
                }`}
              >
                {pos.side} {pos.leverage}x
              </span>
            </div>
            {pos.reasonEntry && (
              <div className="mt-1 flex items-center gap-1 text-[11px] text-zinc-400">
                <Flame className="h-3 w-3 shrink-0 text-amber-400" />
                <span className="truncate">{pos.reasonEntry}</span>
              </div>
            )}
          </div>
        </div>

        <HoldToForceCloseButton onConfirm={() => onForceClose(pos)} />
      </div>

      {/* Big PnL Readout */}
      <div className="mt-3 flex items-baseline justify-between gap-2 font-mono tabular-nums">
        <div
          className={`text-2xl font-black sm:text-3xl ${
            !livePx ? "text-zinc-500" : isProfit ? "text-emerald-400" : "text-red-500"
          }`}
        >
          {livePx ? (
            <>
              {isProfit ? "+" : ""}
              {rawPnl.toFixed(2)} <span className="text-sm font-bold opacity-80">USDT</span>
            </>
          ) : (
            <span className="text-base">BAĞLANTI BEKLENİYOR</span>
          )}
        </div>
        <div
          className={`rounded-md px-2 py-0.5 text-xs font-black sm:text-sm ${
            isProfit ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/20 text-red-300"
          }`}
        >
          {isProfit ? "+" : ""}
          {roiPct.toFixed(1)}% ROI
        </div>
      </div>

      {/* Real 20-Tick Binance SVG Sparkline (<= 5 Hz throttled) */}
      <PositionSparkline
        symbol={pos.symbol}
        entryPrice={pos.entryPrice}
        side={pos.side}
        decimals={decimals}
        binanceConnected={binanceConnected}
        priceHistory={priceHistory}
      />

      {/* Liquidation Proximity Danger Bar (GPU transform: scaleX) */}
      <div className="mt-3 space-y-1">
        <div className="flex items-center justify-between font-mono text-[10px]">
          <span className="inline-flex items-center gap-1 text-zinc-400">
            <Crosshair className="h-3 w-3 text-red-400" />
            Likidasyon Riski
            {isCriticalDanger && (
              <span
                data-testid="liq-critical-badge"
                className="rounded border border-red-500/60 bg-red-600/25 px-1.5 py-0.2 text-[9px] font-black text-red-200 uppercase"
              >
                KRİTİK
              </span>
            )}
          </span>
          <span
            className={`font-bold tabular-nums ${
              isCriticalDanger
                ? "text-red-400"
                : liqDangerPct >= 30
                ? "text-amber-400"
                : "text-emerald-400"
            }`}
          >
            Mesafe %{distToLiqPct.toFixed(2)} ({liqDangerPct}%)
          </span>
        </div>
        <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-zinc-800/90 bg-zinc-900">
          <div
            data-testid="liq-danger-bar"
            data-danger-pct={liqDangerPct}
            data-dist-to-liq-pct={distToLiqPct.toFixed(2)}
            data-danger-tier={
              isCriticalDanger ? "critical" : liqDangerPct >= 30 ? "warn" : "safe"
            }
            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${
              isCriticalDanger
                ? "bg-gradient-to-r from-amber-500 via-orange-500 to-red-600"
                : liqDangerPct >= 30
                ? "bg-gradient-to-r from-emerald-500 via-amber-400 to-orange-500"
                : "bg-gradient-to-r from-emerald-600 to-emerald-400"
            }`}
            style={{ transform: `scaleX(${liqBarScale})` }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[30%] w-px bg-zinc-950/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[65%] w-px bg-zinc-950/65"
          />
        </div>
      </div>

      {/* Telemetry grid */}
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-800/80 pt-2.5 font-mono text-[11px] tabular-nums sm:grid-cols-4">
        <div>
          <div className="text-[9px] text-zinc-500 uppercase">Giriş</div>
          <div className="text-zinc-200">${pos.entryPrice.toFixed(decimals)}</div>
        </div>
        <div>
          <div className="text-[9px] text-zinc-500 uppercase">Anlık</div>
          <div className="font-bold text-white">
            {livePx ? `$${livePx.toFixed(decimals)}` : "KOPUK"}
          </div>
        </div>
        <div>
          <div className="text-[9px] text-zinc-500 uppercase">Teminat</div>
          <div className="text-amber-300">${pos.isolatedMargin.toFixed(0)}</div>
        </div>
        <div>
          <div className="text-[9px] text-zinc-500 uppercase">Likidasyon</div>
          <div className="font-bold text-red-400">
            ${pos.liquidationPrice.toFixed(decimals)}
          </div>
        </div>
      </div>
    </m.div>
  );
};

export const LivePnL: React.FC<LivePnLProps> = ({
  positions,
  livePrices,
  binanceConnected,
  priceHistory,
  onForceClose,
}) => {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-amber-400 uppercase">
          <Activity className="h-4 w-4 text-emerald-400" />
          Canlı Açık Pozisyonlar (Milisaniye PnL)
        </h2>
        <span className="font-mono text-[11px] text-zinc-500">
          KILL-SWITCH için kapağa 900ms basılı tut
        </span>
      </div>

      {!binanceConnected && positions.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/45 bg-red-950/35 px-3 py-2 font-mono text-[11px] text-red-200">
          <WifiOff className="h-4 w-4 shrink-0 text-red-400" />
          Binance bağlantısı koptu — canlı PnL akışı duraklatıldı, yeniden bağlanılıyor.
        </div>
      )}

      {positions.length === 0 ? (
        <SceneStateCard
          variant={binanceConnected ? "empty" : "offline"}
          title={
            binanceConnected
              ? "Masa sessiz — 5 mahalle trader'ı canlı Binance tahtasını süzüyor..."
              : "Binance bağlantısı bekleniyor — canlı pozisyon akışı beklemede"
          }
          description="Algoritmalar gerçek emir defteri dengesi, funding sapması veya likidasyon fitili bekliyor."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {positions.map((pos, idx) => (
              <PositionCard
                key={pos.positionId}
                pos={pos}
                idx={idx}
                livePx={binanceConnected ? livePrices[pos.symbol] : undefined}
                binanceConnected={binanceConnected}
                priceHistory={priceHistory}
                onForceClose={onForceClose}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
};
