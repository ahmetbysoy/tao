import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Flame, Radio, Skull, Vibrate, Volume2, VolumeX, Waves } from "lucide-react";
import {
  formatCompactUsd,
  LiveLiquidationItem,
} from "../utils/liquidation";
import {
  barScaleTransition,
  listItemEnter,
  listItemTransition,
  MAX_STAGGER_ITEMS,
  tactileTapSubtle,
} from "../utils/motion";
import { GameTooltip } from "./GameTooltip";

interface LiquidationShowProps {
  items: LiveLiquidationItem[];
  cumulativeUsdt: number;
  eventCount: number;
  impactCount: number;
  whaleCount: number;
  binanceConnected: boolean;
  shakeOn: boolean;
  sfxOn: boolean;
  onToggleShake: () => void;
  onToggleSfx: () => void;
}

export const LiquidationShow: React.FC<LiquidationShowProps> = ({
  items,
  cumulativeUsdt,
  eventCount,
  impactCount,
  whaleCount,
  binanceConnected,
  shakeOn,
  sfxOn,
  onToggleShake,
  onToggleSfx,
}) => {
  // Smoothly animated growing cumulative counter
  const [displayTotal, setDisplayTotal] = useState(cumulativeUsdt);
  const currentValRef = useRef(cumulativeUsdt);

  useEffect(() => {
    const start = currentValRef.current;
    const target = cumulativeUsdt;
    if (start === target) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || (typeof document !== "undefined" && document.hidden)) {
      currentValRef.current = target;
      setDisplayTotal(target);
      return;
    }

    const startTime = performance.now();
    const duration = 420;
    let rafId = 0;

    const snapFinal = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      currentValRef.current = target;
      setDisplayTotal(target);
    };

    const step = (now: number) => {
      rafId = 0;
      if (typeof document !== "undefined" && document.hidden) {
        snapFinal();
        return;
      }
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = start + (target - start) * eased;
      currentValRef.current = val;
      setDisplayTotal(val);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    const onVis = () => {
      if (document.hidden) snapFinal();
    };
    document.addEventListener("visibilitychange", onVis);
    rafId = requestAnimationFrame(step);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      cancelAnimationFrame(rafId);
    };
  }, [cumulativeUsdt]);

  return (
    <section className="rounded-xl border border-red-900/50 bg-gradient-to-br from-[#12070a] via-zinc-950 to-zinc-950 p-3.5 shadow-xl sm:p-4">
      {/* Header & Cumulative Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-1.5 text-xs font-black tracking-wider text-red-400 uppercase sm:text-sm">
              <Skull className="h-4 w-4 shrink-0 text-red-500" />
              Gerçek Likidasyon Şovu
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                binanceConnected
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-red-600/25 text-red-300"
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {binanceConnected ? "!forceOrder@arr CANLI" : "BAĞLANTI KOPUK"}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
            $10K+ olay ({eventCount}) · $100K+ darbe ({impactCount}) · $1M+ balina ({whaleCount})
          </p>
        </div>

        {/* Growing Counter + Quick Motion/Sound Controls */}
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-red-500/35 bg-red-950/40 px-3 py-1.5 text-right">
            <div className="font-mono text-[9px] tracking-wider text-red-300/80 uppercase">
              Oturumda Yanan
            </div>
            <div className="font-mono text-base font-black text-red-400 sm:text-lg">
              ${Math.round(displayTotal).toLocaleString("en-US")}
            </div>
          </div>

          <GameTooltip
            align="end"
            accent="amber"
            content={shakeOn ? "Ekran sarsıntısını kapat" : "Ekran sarsıntısını aç"}
          >
            <m.button
              type="button"
              {...tactileTapSubtle}
              onClick={onToggleShake}
              aria-label={shakeOn ? "Ekran sarsıntısını kapat" : "Ekran sarsıntısını aç"}
              aria-pressed={shakeOn}
              className={`tao-btn-ghost min-h-[44px] min-w-[44px] rounded-xl ${
                shakeOn
                  ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                  : "text-zinc-500"
              }`}
            >
              <Waves className="h-4 w-4" />
            </m.button>
          </GameTooltip>

          <GameTooltip
            align="end"
            accent="emerald"
            content={sfxOn ? "Sesi kapat" : "Sesi aç"}
          >
            <m.button
              type="button"
              {...tactileTapSubtle}
              onClick={onToggleSfx}
              aria-label={sfxOn ? "Sesi kapat" : "Sesi aç"}
              aria-pressed={sfxOn}
              className={`tao-btn-ghost min-h-[44px] min-w-[44px] rounded-xl ${
                sfxOn
                  ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                  : "text-zinc-500"
              }`}
            >
              {sfxOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </m.button>
          </GameTooltip>
        </div>
      </div>

      {/* TODO-012: Live Long vs Short Burn Dominance Meter from real !forceOrder@arr items (GPU scaleX) */}
      {items.length > 0 && (() => {
        const longUsd = items
          .filter((i) => i.liquidatedSide === "LONG")
          .reduce((acc, i) => acc + i.notionalUsdt, 0);
        const shortUsd = items
          .filter((i) => i.liquidatedSide === "SHORT")
          .reduce((acc, i) => acc + i.notionalUsdt, 0);
        const totalSlice = Math.max(1, longUsd + shortUsd);
        const longPct = Math.round((longUsd / totalSlice) * 100);
        const shortPct = 100 - longPct;
        return (
          <div className="mt-2.5 rounded-lg border border-zinc-800/80 bg-black/55 px-3 py-2 font-mono text-[10px]">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-bold text-rose-400">
                LONG YANAN %{longPct} ({formatCompactUsd(longUsd)})
              </span>
              <span className="text-[9px] text-zinc-500 uppercase">Canlı Darbe Dengesi</span>
              <span className="font-bold text-emerald-400">
                ({formatCompactUsd(shortUsd)}) %{shortPct} SHORT YANAN
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-emerald-500 to-teal-400">
              <m.div
                initial={false}
                animate={{ scaleX: longPct / 100 }}
                transition={barScaleTransition}
                style={{ originX: 0 }}
                className="h-full w-full bg-gradient-to-r from-red-600 to-rose-400"
              />
            </div>
          </div>
        );
      })()}

      {/* Live Ribbon of Real Binance forceOrder Events */}
      <div className="mt-3 overflow-x-auto pb-1">
        {items.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-800/90 bg-black/40 px-3 py-2.5 font-mono text-[11px] text-zinc-500">
            <Vibrate className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
            {binanceConnected
              ? "Tüm Binance Futures piyasasında $10K+ gerçek forceOrder bekleniyor..."
              : "Binance WebSocket bağlantısı bekleniyor — sahte olay üretilmez."}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <AnimatePresence initial={false}>
            {items.slice(0, 18).map((ev, idx) => {
              const isWhale = ev.tier === "whale";
              const isImpact = ev.tier === "impact";
              const isMajor =
                ev.symbol === "BTCUSDT" ||
                ev.symbol === "ETHUSDT" ||
                ev.symbol === "SOLUSDT";

              return (
                <m.div
                  key={ev.id}
                  initial={idx < MAX_STAGGER_ITEMS ? listItemEnter.initial : false}
                  animate={listItemEnter.animate}
                  exit={listItemEnter.exit}
                  transition={listItemTransition(idx)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-2 font-mono text-xs transition-colors ${
                    isWhale
                      ? "border-red-500 bg-red-600/25 text-white shadow-[0_0_20px_rgba(239,68,68,0.45)]"
                      : isImpact
                      ? "border-orange-500/70 bg-orange-950/50 text-orange-100"
                      : isMajor
                      ? "border-red-800/60 bg-red-950/30 text-zinc-200"
                      : "border-zinc-800 bg-zinc-900/80 text-zinc-300"
                  }`}
                >
                  {isWhale ? (
                    <Skull className="h-3.5 w-3.5 shrink-0 text-red-400" />
                  ) : isImpact ? (
                    <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                  ) : null}

                  <span className="font-black text-white">
                    {ev.symbol.replace("USDT", "")}
                  </span>

                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                      ev.liquidatedSide === "LONG"
                        ? "bg-red-500/25 text-red-300"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {ev.liquidatedSide}
                  </span>

                  <span
                    className={`font-black ${
                      isWhale
                        ? "text-red-300"
                        : isImpact
                        ? "text-amber-300"
                        : "text-zinc-200"
                    }`}
                  >
                    {formatCompactUsd(ev.notionalUsdt)}
                  </span>

                  <span className="text-[10px] text-zinc-500">
                    {new Date(ev.timestampMs).toLocaleTimeString("tr-TR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </m.div>
              );
            })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  );
};
