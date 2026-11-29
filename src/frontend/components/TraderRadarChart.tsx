import React, { useEffect, useMemo, useState } from "react";
import { m } from "framer-motion";
import { Radar } from "lucide-react";
import { TraderRow } from "../utils/supabase";
import { hapticShort } from "../utils/haptics";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { CharacterAvatar } from "./CharacterAvatar";

interface TraderRadarChartProps {
  traders: TraderRow[];
  openPnlByTrader: Record<string, number>;
}

const AXES = [
  { key: "profitFactor", label: "Kâr Faktörü" },
  { key: "winRate", label: "İsabet" },
  { key: "discipline", label: "Disiplin" },
  { key: "leverageControl", label: "Kaldıraç Kontrolü" },
  { key: "survival", label: "Hayatta Kalma" },
] as const;

const TRADER_COLORS: Record<string, string> = {
  selo: "#fb7185",
  mehmet: "#fbbf24",
  nuri: "#22d3ee",
  kemal: "#34d399",
  sevil: "#c084fc",
};

// TODO-VIS-009: Generous horizontal viewBox padding & dedicated non-clamped label geometry
// guarantees 0 px² overlap between all 5 axis labels, the outer pentagon, and the SVG bounds
// (even when focused trader score suffixes like "(100)" are displayed).
const VIEW_W = 500;
const VIEW_H = 320;
const CX = 250;
const CY = 166;
const MAX_R = 92;
const LABEL_OFFSET_PX = 20;

function axisAngle(axisIdx: number): number {
  return -Math.PI / 2 + (axisIdx * Math.PI * 2) / AXES.length;
}

function pointOnRadar(axisIdx: number, score0to100: number): { x: number; y: number } {
  const angle = axisAngle(axisIdx);
  const r = (Math.max(8, Math.min(100, score0to100)) / 100) * MAX_R;
  return {
    x: CX + Math.cos(angle) * r,
    y: CY + Math.sin(angle) * r,
  };
}

function labelLayoutForAxis(axisIdx: number): {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
} {
  const angle = axisAngle(axisIdx);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const tipX = CX + cos * MAX_R;
  const tipY = CY + sin * MAX_R;

  if (Math.abs(cos) < 0.25) {
    // Top axis ("Kâr Faktörü"): centered cleanly above the top vertex
    return {
      x: CX,
      y: tipY - LABEL_OFFSET_PX,
      anchor: "middle",
    };
  }

  const isRight = cos > 0;
  const isLower = sin > 0.35;
  return {
    x: tipX + (isRight ? LABEL_OFFSET_PX : -LABEL_OFFSET_PX),
    y: isLower ? tipY + 18 : tipY + 4,
    anchor: isRight ? "start" : "end",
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
 * Faz 4 + TODO-VIS-009: Live 5-Axis Risk & Performance Spider/Radar Chart.
 * - Zero-collision label geometry across all viewports (angle-aware textAnchor + 20px vertex clearance)
 * - Soft luminous fill glow + 260ms polygon morph when switching focused trader
 */
const TraderRadarChartInner: React.FC<TraderRadarChartProps> = ({
  traders,
  openPnlByTrader,
}) => {
  const [focusedId, setFocusedId] = useState<string | "all">("all");
  const reducedMotion = usePrefersReducedMotion();

  const profiles = useMemo(() => {
    return traders.map((t) => {
      const wins = Number(t.win_count ?? 0);
      const losses = Number(t.loss_count ?? 0);
      const total = wins + losses;
      const winRate = total > 0 ? (wins / total) * 100 : 50;
      const maxLev = Number(t.max_leverage ?? 10);
      const levRisk = Math.min(100, (maxLev / 75) * 100);
      const leverageControl = Math.max(10, Math.min(100, 100 - levRisk * 0.85));
      const totalPnl = Number(t.realized_pnl ?? 0) + (openPnlByTrader[t.id] ?? 0);
      const profitFactorScore = Math.max(8, Math.min(100, 50 + totalPnl / 12));
      const liqs = Number(t.liquidation_count ?? 0);
      const survivalScore = Math.max(10, Math.min(100, 100 - liqs * 24));
      const disciplineScore = Math.max(
        10,
        Math.min(
          100,
          100 - levRisk * 0.55 - liqs * 14 + (t.fear_trades_remaining > 0 ? -10 : 5)
        )
      );

      const values = [
        profitFactorScore,
        winRate,
        disciplineScore,
        leverageControl,
        survivalScore,
      ];
      const points = values
        .map((v, i) => {
          const pt = pointOnRadar(i, v);
          return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        })
        .join(" ");

      return {
        id: t.id,
        nickname: t.nickname,
        color: TRADER_COLORS[t.id] ?? "#a1a1aa",
        values,
        points,
        raw: {
          leverage: maxLev,
          winRate: Math.round(winRate),
          totalPnl,
          discipline: Math.round(disciplineScore),
          survival: Math.round(survivalScore),
        },
      };
    });
  }, [traders, openPnlByTrader]);

  const focusedProfile = useMemo(
    () => (focusedId === "all" ? null : profiles.find((p) => p.id === focusedId) ?? null),
    [focusedId, profiles]
  );

  return (
    <section
      data-testid="trader-radar-chart"
      className="rounded-2xl border border-violet-500/35 bg-gradient-to-br from-[#100918] via-zinc-950 to-zinc-950 p-3.5 shadow-xl sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-violet-300 uppercase sm:text-base">
              <Radar className="h-4 w-4 text-violet-400" />
              Canlı Risk &amp; Performans Radar Grafiği
            </h3>
            <DataProvenanceBadge kind="computed" sourceLabel="5 Eksen Profil" />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            5 trader&apos;ın Kâr Faktörü, İsabet, Disiplin, Kaldıraç Kontrolü ve Hayatta Kalma beşgen karşılaştırması.
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            data-testid="radar-filter-all"
            onClick={() => {
              hapticShort();
              setFocusedId("all");
            }}
            className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 font-mono text-[10px] font-black uppercase transition ${
              focusedId === "all"
                ? "border-violet-400 bg-violet-500/20 text-violet-200"
                : "border-zinc-800 bg-zinc-900 text-zinc-400"
            }`}
          >
            Tümü
          </button>
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`radar-filter-${p.id}`}
              onClick={() => {
                hapticShort();
                setFocusedId(p.id);
              }}
              className={`min-h-[36px] cursor-pointer rounded-lg border px-2 font-mono text-[10px] font-bold transition ${
                focusedId === p.id
                  ? "border-white/70 bg-zinc-800 text-white"
                  : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span
                className="mr-1 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: p.color }}
              />
              {p.nickname.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid items-center gap-4 md:grid-cols-12">
        {/* 5-Axis Spider SVG with Wide Horizontal Padding & Angle-Aware Non-Colliding Labels */}
        <div className="flex justify-center md:col-span-6">
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="h-auto w-full max-w-[480px] select-none"
            role="img"
            aria-label="5 trader canlı performans radar grafiği"
          >
            <defs>
              <filter id="tao-radar-focus-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Concentric pentagons */}
            {[25, 50, 75, 100].map((lvl) => {
              const pts = AXES.map((_, i) => {
                const p = pointOnRadar(i, lvl);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              }).join(" ");
              return (
                <polygon
                  key={lvl}
                  data-testid={lvl === 100 ? "radar-outer-pentagon" : undefined}
                  points={pts}
                  fill={lvl === 100 ? "rgba(139, 92, 246, 0.03)" : "none"}
                  stroke={lvl === 100 ? "#3f3f46" : "#27272a"}
                  strokeWidth={lvl === 100 ? 1.2 : 1}
                  strokeDasharray={lvl === 100 ? undefined : "3 3"}
                />
              );
            })}

            {/* Axis spokes & cleanly offset non-overlapping labels */}
            {AXES.map((ax, i) => {
              const tip = pointOnRadar(i, 100);
              const lbl = labelLayoutForAxis(i);
              const focusedScore = focusedProfile
                ? Math.round(focusedProfile.values[i])
                : null;
              return (
                <g key={ax.key}>
                  <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="#27272a" />
                  <circle cx={tip.x} cy={tip.y} r={2} fill="#52525b" />
                  <text
                    data-testid="radar-axis-label"
                    data-axis-key={ax.key}
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor={lbl.anchor}
                    fill="#d4d4d8"
                    fontSize="10.5"
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {focusedScore !== null ? `${ax.label} (${focusedScore})` : ax.label}
                  </text>
                </g>
              );
            })}

            {/* Base Trader Radar Polygons */}
            {profiles.map((p) => {
              const isFocused = focusedId === p.id;
              const isDimmed = focusedId !== "all" && !isFocused;
              if (isFocused) return null; // Rendered by dedicated smooth-morphing focused layer
              return (
                <polygon
                  key={p.id}
                  data-testid="radar-trader-polygon"
                  data-trader-id={p.id}
                  data-focused="false"
                  points={p.points}
                  fill={p.color}
                  fillOpacity={isDimmed ? 0.035 : 0.14}
                  stroke={p.color}
                  strokeOpacity={isDimmed ? 0.18 : 0.9}
                  strokeWidth={1.6}
                />
              );
            })}

            {/* Focused Trader Polygon with 260ms Smooth Morph + Luminous Fill Glow */}
            {focusedProfile && (
              <g>
                <m.polygon
                  data-testid="radar-focused-polygon"
                  data-trader-id={focusedProfile.id}
                  initial={false}
                  animate={{
                    points: focusedProfile.points,
                    fill: focusedProfile.color,
                    stroke: focusedProfile.color,
                  }}
                  transition={
                    reducedMotion
                      ? { duration: 0.06 }
                      : { duration: 0.26, ease: "easeOut" }
                  }
                  fillOpacity={0.34}
                  strokeOpacity={1}
                  strokeWidth={2.5}
                  filter="url(#tao-radar-focus-glow)"
                />
                {focusedProfile.values.map((v, idx) => {
                  const pt = pointOnRadar(idx, v);
                  return (
                    <m.circle
                      key={`dot-${idx}`}
                      initial={false}
                      animate={{ cx: pt.x, cy: pt.y, fill: focusedProfile.color }}
                      transition={
                        reducedMotion
                          ? { duration: 0.06 }
                          : { duration: 0.26, ease: "easeOut" }
                      }
                      r={3.5}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        </div>

        {/* Live Metric Comparison Strips */}
        <div className="space-y-2 md:col-span-6">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                hapticShort();
                setFocusedId((prev) => (prev === p.id ? "all" : p.id));
              }}
              className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left font-mono text-xs transition ${
                focusedId === p.id
                  ? "border-violet-400/70 bg-violet-950/35 shadow-[0_0_16px_rgba(139,92,246,0.18)]"
                  : "border-zinc-800/90 bg-black/55 hover:bg-zinc-900/70"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CharacterAvatar
                  traderId={p.id}
                  alt={p.nickname}
                  sizeClass="h-8 w-8"
                  roundedClass="rounded-full"
                />
                <div>
                  <div className="font-black text-white">{p.nickname}</div>
                  <div className="text-[10px] text-zinc-400">
                    {p.raw.leverage}x · İsabet %{p.raw.winRate} · Disiplin {p.raw.discipline}
                  </div>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div
                  className={`font-black ${
                    p.raw.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {p.raw.totalPnl >= 0 ? "+" : ""}${p.raw.totalPnl.toFixed(1)}
                </div>
                <div className="text-[10px] text-zinc-500">Sağlık %{p.raw.survival}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export const TraderRadarChart = React.memo(TraderRadarChartInner);
