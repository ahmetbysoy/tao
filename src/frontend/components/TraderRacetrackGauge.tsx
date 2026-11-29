import React, { useEffect, useMemo, useState } from "react";
import { m } from "framer-motion";
import { Flag, Gauge, Trophy, Wind } from "lucide-react";
import { TraderRow } from "../utils/supabase";
import { getTraderAvatarSrc, isTraderInFearVisualState } from "../utils/avatars";
import { DataProvenanceBadge } from "./DataProvenanceBadge";

interface TraderRacetrackGaugeProps {
  traders: TraderRow[];
  openPnlByTrader: Record<string, number>;
  lockedMarginByTrader: Record<string, number>;
}

const LANE_COLORS: Record<
  string,
  { bar: string; glow: string; text: string; slipstream: string }
> = {
  selo: {
    bar: "from-rose-600 via-orange-500 to-amber-400",
    glow: "rgba(251,113,133,0.55)",
    text: "text-rose-300",
    slipstream: "rgba(251,113,133,0.45)",
  },
  mehmet: {
    bar: "from-amber-600 via-yellow-400 to-amber-200",
    glow: "rgba(251,191,36,0.55)",
    text: "text-amber-300",
    slipstream: "rgba(251,191,36,0.5)",
  },
  nuri: {
    bar: "from-cyan-600 via-sky-400 to-cyan-200",
    glow: "rgba(34,211,238,0.55)",
    text: "text-cyan-300",
    slipstream: "rgba(34,211,238,0.45)",
  },
  kemal: {
    bar: "from-emerald-600 via-teal-400 to-emerald-200",
    glow: "rgba(52,211,153,0.55)",
    text: "text-emerald-300",
    slipstream: "rgba(52,211,153,0.45)",
  },
  sevil: {
    bar: "from-violet-600 via-fuchsia-500 to-pink-300",
    glow: "rgba(192,132,252,0.55)",
    text: "text-violet-300",
    slipstream: "rgba(192,132,252,0.45)",
  },
};

export const START_EQUITY = 1000;
const MILESTONE_LADDER = [1600, 2500, 5000, 10000, 25000, 50000, 100000] as const;

export interface AdaptiveRacetrackScale {
  scaleMax: number;
  nextMilestone: number;
  leaderEquity: number;
  startLinePct: number | null;
}

/**
 * TODO-VIS-009: Adaptive racetrack ceiling so the leader ALWAYS races within 65%-88%
 * (targeting ~76%-81%) of track width for any positive equity distribution — eliminating
 * the ~85% right-side dead space when traders are below $1,600.
 */
export function computeAdaptiveRacetrackScale(
  equities: number[]
): AdaptiveRacetrackScale {
  const safe = equities.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const leaderEquity = safe.length > 0 ? Math.max(...safe) : 0;

  let scaleMax: number;
  if (leaderEquity <= 0) {
    scaleMax = 400;
  } else {
    const rawCeiling = leaderEquity * 1.25;
    const step =
      rawCeiling < 100
        ? 5
        : rawCeiling < 300
        ? 10
        : rawCeiling < 1000
        ? 25
        : rawCeiling < 3000
        ? 50
        : rawCeiling < 10000
        ? 100
        : 500;
    scaleMax = Math.max(step, Math.ceil(rawCeiling / step) * step);

    // Guarantee leaderPct stays cleanly inside [68%, 84%] even on tiny step rounding edge cases
    const ratio = leaderEquity / scaleMax;
    if (ratio < 0.68 || ratio > 0.84) {
      scaleMax = Math.ceil(leaderEquity * 1.25);
    }
  }

  const nextMilestone =
    MILESTONE_LADDER.find((mVal) => mVal > scaleMax) ??
    Math.ceil((scaleMax * 1.35) / 5000) * 5000;

  const startLinePct =
    START_EQUITY <= scaleMax ? (START_EQUITY / scaleMax) * 100 : null;

  return {
    scaleMax,
    nextMilestone,
    leaderEquity,
    startLinePct,
  };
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
 * Visual Revolution V2 + TODO-VIS-009: Adaptif Canlı Trader Yarış Pisti (Racetrack Equity Gauge).
 * - Dynamic scale window (leader positioned at ~75%-82% of lane width across all equity ranges)
 * - Right-edge checkered milestone indicator ("Sonraki Hedef: $1,600+")
 * - Subtle kahvehane wood/neon racing stripes, podium rank medals & warm leader slipstream trail
 * - Spring Framer Motion transitions respecting prefers-reduced-motion
 */
const TraderRacetrackGaugeInner: React.FC<TraderRacetrackGaugeProps> = ({
  traders,
  openPnlByTrader,
  lockedMarginByTrader,
}) => {
  const reducedMotion = usePrefersReducedMotion();

  const racers = useMemo(() => {
    const computed = traders.map((t) => {
      const openPnl = Number(openPnlByTrader[t.id] ?? 0);
      const locked = Number(lockedMarginByTrader[t.id] ?? 0);
      const totalEquity = Math.max(0, Number(t.balance ?? 0) + locked + openPnl);
      const roiPct = ((totalEquity - START_EQUITY) / START_EQUITY) * 100;
      const isFear = isTraderInFearVisualState(t);
      return {
        trader: t,
        totalEquity,
        openPnl,
        roiPct,
        isFear,
      };
    });

    computed.sort((a, b) => b.totalEquity - a.totalEquity);
    const scale = computeAdaptiveRacetrackScale(computed.map((r) => r.totalEquity));

    return {
      rows: computed.map((r, idx) => {
        const rawPct = scale.scaleMax > 0 ? (r.totalEquity / scale.scaleMax) * 100 : 0;
        const progressPct =
          r.totalEquity > 0 ? Math.max(6, Math.min(92, rawPct)) : 4;
        return {
          ...r,
          rank: idx + 1,
          progressPct,
          gapFromLeader: r.totalEquity - scale.leaderEquity,
        };
      }),
      ...scale,
    };
  }, [traders, openPnlByTrader, lockedMarginByTrader]);

  const springTransition = reducedMotion
    ? { duration: 0.08 }
    : { type: "spring" as const, stiffness: 220, damping: 26, mass: 0.85 };

  return (
    <section
      data-testid="trader-racetrack-gauge"
      data-scale-max={racers.scaleMax}
      data-next-milestone={racers.nextMilestone}
      className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#120d16] via-[#0c0a10] to-zinc-950 p-3.5 shadow-xl sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-amber-300 uppercase sm:text-base">
              <Flag className="h-4 w-4 text-amber-400" />
              Canlı Trader Yarış Pisti · Racetrack Equity Gauge
            </h3>
            <DataProvenanceBadge kind="simulation" sourceLabel="Adaptif Ölçek" />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            5 trader&apos;ın canlı toplam özkaynak (Bakiye + Teminat + Açık PnL) ve liderlik farkı yarışı.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
          <span className="rounded-md border border-amber-500/35 bg-amber-950/35 px-2 py-1 text-amber-200">
            Pist Penceresi: $0 – ${Math.round(racers.scaleMax).toLocaleString("en-US")}
          </span>
          <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-300">
            $1,000 Start
          </span>
          <span
            data-testid="racetrack-milestone-flag"
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-emerald-400/55 bg-emerald-950/35 px-2 py-1 font-bold text-emerald-300"
          >
            <Flag className="h-3 w-3" />
            Sonraki Hedef: ${racers.nextMilestone.toLocaleString("en-US")}
          </span>
        </div>
      </div>

      {/* Adaptive Racetrack Lanes */}
      <div className="relative mt-3.5 space-y-2.5 rounded-xl border border-amber-900/35 bg-[#09070c]/95 p-3 shadow-inner">
        {racers.rows.map((r) => {
          const lane = LANE_COLORS[r.trader.id] ?? LANE_COLORS.selo;
          const avatarSrc = getTraderAvatarSrc(r.trader.id, r.isFear);
          const isLeader = r.rank === 1 && r.totalEquity > 0;
          const showInlineGap = r.rank > 1 && r.progressPct <= 68;

          return (
            <m.div
              key={r.trader.id}
              layout={!reducedMotion}
              transition={springTransition}
              data-testid="racetrack-lane"
              data-trader-id={r.trader.id}
              data-rank={r.rank}
              data-progress-pct={r.progressPct.toFixed(1)}
              className="relative z-10 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex h-5 min-w-[24px] shrink-0 items-center justify-center rounded-md px-1 text-[10px] font-black shadow-sm ${
                      r.rank === 1
                        ? "border border-amber-300/80 bg-gradient-to-b from-amber-300 to-amber-500 text-black"
                        : r.rank === 2
                        ? "border border-zinc-200/70 bg-gradient-to-b from-zinc-200 to-zinc-400 text-black"
                        : r.rank === 3
                        ? "border border-amber-600/80 bg-gradient-to-b from-amber-600 to-amber-800 text-amber-100"
                        : "bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {r.rank === 1 ? <Trophy className="h-3 w-3" /> : `#${r.rank}`}
                  </span>
                  <span className={`truncate font-black ${lane.text}`}>
                    {r.trader.nickname}
                  </span>
                  <span className="hidden items-center gap-0.5 text-[10px] text-zinc-500 sm:inline-flex">
                    <Gauge className="h-3 w-3" />
                    {r.trader.max_leverage}x
                  </span>
                  {r.isFear && (
                    <span className="rounded bg-yellow-400/20 px-1 py-0.5 text-[9px] font-black text-yellow-300">
                      KORKU
                    </span>
                  )}
                  {isLeader && (
                    <span className="hidden items-center gap-0.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black text-amber-200 sm:inline-flex">
                      <Wind className="h-2.5 w-2.5" />
                      LİDER
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {r.rank > 1 && !showInlineGap && (
                    <span className="hidden text-[10px] font-bold text-zinc-400 sm:inline">
                      {r.gapFromLeader.toFixed(0)}$
                    </span>
                  )}
                  <span
                    className={`hidden text-[10px] font-bold sm:inline ${
                      r.openPnl > 0
                        ? "text-emerald-400"
                        : r.openPnl < 0
                        ? "text-red-400"
                        : "text-zinc-500"
                    }`}
                  >
                    {r.openPnl !== 0
                      ? `Açık ${r.openPnl > 0 ? "+" : ""}$${r.openPnl.toFixed(1)}`
                      : "Beklemede"}
                  </span>
                  <span className="font-black text-white">
                    ${r.totalEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </span>
                  <span
                    className={`w-14 text-right text-[10px] font-bold ${
                      r.roiPct >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {r.roiPct >= 0 ? "+" : ""}
                    {r.roiPct.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Track Bar + Subtle Wood/Neon Lane Grain + Moving Avatar Pod */}
              <div
                className={`relative h-8 w-full overflow-hidden rounded-full border ${
                  isLeader
                    ? "border-amber-400/50 bg-[#171110]"
                    : "border-zinc-800/90 bg-[#120f14]"
                }`}
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(90deg, rgba(245,158,11,0.045) 0px, rgba(245,158,11,0.045) 1px, transparent 1px, transparent 48px), linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 48%, rgba(0,0,0,0.35) 100%)",
                }}
              >
                {/* Center fine racing lane dash */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 border-t border-dashed border-amber-200/10"
                />

                {/* Right-edge Checkered Next Milestone Flag Strip */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-3 border-l border-dashed border-emerald-400/50 opacity-65"
                  style={{
                    backgroundImage:
                      "repeating-conic-gradient(rgba(16,185,129,0.28) 0% 25%, transparent 0% 50%)",
                    backgroundSize: "6px 6px",
                  }}
                />

                {/* Accurate In-Range $1,000 Start Line Marker */}
                {racers.startLinePct !== null && (
                  <div
                    aria-hidden="true"
                    title="$1,000 Başlangıç Çizgisi"
                    className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-amber-300/60"
                    style={{ left: `${racers.startLinePct}%` }}
                  />
                )}

                {/* Adaptive Progress Bar */}
                <m.div
                  data-testid="racetrack-bar"
                  className={`relative h-full rounded-full bg-gradient-to-r ${lane.bar} opacity-95`}
                  initial={false}
                  animate={{ width: `${r.progressPct}%` }}
                  transition={springTransition}
                  style={{
                    boxShadow: isLeader
                      ? `0 0 18px ${lane.glow}`
                      : `0 0 8px ${lane.glow}`,
                  }}
                />

                {/* Warm Wind Slipstream Trail Ahead of Leader */}
                {isLeader && (
                  <m.div
                    data-testid="racetrack-leader-slipstream"
                    aria-hidden="true"
                    initial={false}
                    animate={{ left: `${Math.min(94, r.progressPct)}%` }}
                    transition={springTransition}
                    className="pointer-events-none absolute top-1/2 z-10 flex -translate-y-1/2 items-center gap-1 pl-4"
                  >
                    <span
                      className="h-[2px] w-7 rounded-full"
                      style={{
                        background:
                          "linear-gradient(90deg, rgba(251,191,36,0.75), rgba(251,191,36,0))",
                      }}
                    />
                    <span
                      className="h-[1.5px] w-4 rounded-full"
                      style={{
                        background:
                          "linear-gradient(90deg, rgba(254,240,138,0.6), rgba(254,240,138,0))",
                      }}
                    />
                  </m.div>
                )}

                {/* Avatar Pod Riding the Tip */}
                <m.div
                  className="absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
                  initial={false}
                  animate={{ left: `max(18px, calc(${r.progressPct}% - 2px))` }}
                  transition={springTransition}
                >
                  <img
                    src={avatarSrc}
                    alt={r.trader.nickname}
                    className={`h-7 w-7 rounded-full border-2 object-cover shadow-lg ${
                      r.isFear
                        ? "border-yellow-400"
                        : isLeader
                        ? "border-amber-300 ring-2 ring-amber-400/50"
                        : "border-white"
                    }`}
                  />
                </m.div>

                {/* Gap Readout (safely rendered only when well clear of avatar pod) */}
                {showInlineGap && (
                  <span className="pointer-events-none absolute top-1/2 right-4 z-10 -translate-y-1/2 font-mono text-[9.5px] font-bold text-zinc-400">
                    {r.gapFromLeader.toFixed(0)}$ geride
                  </span>
                )}
              </div>
            </m.div>
          );
        })}

        {/* Adaptive Scale Ruler Footer */}
        <div
          data-testid="racetrack-scale-ruler"
          className="flex items-center justify-between border-t border-zinc-800/80 pt-2 font-mono text-[9.5px] text-zinc-400 tabular-nums"
        >
          <span>$0</span>
          <span>${Math.round(racers.scaleMax * 0.25).toLocaleString("en-US")}</span>
          <span>${Math.round(racers.scaleMax * 0.5).toLocaleString("en-US")}</span>
          <span>${Math.round(racers.scaleMax * 0.75).toLocaleString("en-US")}</span>
          <span className="font-bold text-emerald-300">
            ${Math.round(racers.scaleMax).toLocaleString("en-US")} → Hedef $
            {racers.nextMilestone.toLocaleString("en-US")}
          </span>
        </div>
      </div>
    </section>
  );
};

export const TraderRacetrackGauge = React.memo(TraderRacetrackGaugeInner);
