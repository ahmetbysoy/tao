import React from "react";
import type { NavTab } from "./BottomNav";
import { ROOM_THEMES } from "../utils/roomThemes";

export type SkeletonVariant = NavTab | "generic";

export interface TerminalSkeletonProps {
  label?: string;
  heightClass?: string;
  variant?: SkeletonVariant;
}

const DEFAULT_HEIGHT_BY_VARIANT: Record<SkeletonVariant, string> = {
  market: "min-h-[340px]",
  traders: "min-h-[340px]",
  fitil: "min-h-[300px]",
  debts: "min-h-[300px]",
  replay: "min-h-[320px]",
  generic: "min-h-[220px]",
};

// Deterministic candlestick geometry for ODA 01 market skeleton (zero Math.random)
const MARKET_CANDLES: ReadonlyArray<{ top: number; height: number; wickTop: number; wickH: number; bull: boolean }> = [
  { top: 44, height: 34, wickTop: 32, wickH: 56, bull: true },
  { top: 36, height: 28, wickTop: 24, wickH: 48, bull: true },
  { top: 48, height: 38, wickTop: 38, wickH: 58, bull: false },
  { top: 60, height: 30, wickTop: 48, wickH: 52, bull: false },
  { top: 46, height: 42, wickTop: 34, wickH: 64, bull: true },
  { top: 28, height: 36, wickTop: 18, wickH: 58, bull: true },
  { top: 34, height: 26, wickTop: 22, wickH: 48, bull: false },
  { top: 42, height: 34, wickTop: 30, wickH: 56, bull: true },
  { top: 22, height: 40, wickTop: 12, wickH: 60, bull: true },
  { top: 30, height: 32, wickTop: 20, wickH: 52, bull: false },
  { top: 38, height: 36, wickTop: 26, wickH: 58, bull: true },
  { top: 24, height: 30, wickTop: 14, wickH: 50, bull: true },
];

// Deterministic seat positions around the 2.5D oval felt table for ODA 02 traders skeleton
const TRADER_SEATS: ReadonlyArray<{ left: string; top: string }> = [
  { left: "14%", top: "24%" },
  { left: "86%", top: "24%" },
  { left: "12%", top: "74%" },
  { left: "50%", top: "86%" },
  { left: "88%", top: "74%" },
];

// Deterministic depth bar widths for ODA 01 side radar
const DEPTH_BARS = [82, 66, 91, 54, 72, 48] as const;

// Deterministic replay waveform heights for ODA 05 VHS monitor
const REPLAY_BARS = [32, 48, 40, 62, 54, 76, 44, 68, 86, 52, 64, 46, 58, 72, 38, 50] as const;

const SPROCKET_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * TODO-VIS-013: 5-Room Architectural Skeleton Fallback for React.lazy panels.
 * Reflects each room's real geometry with CLS=0 stable heights and GPU-only `.tao-shimmer`
 * (no idle pulse utility, deterministic geometry, static under prefers-reduced-motion).
 */
export const TerminalSkeleton: React.FC<TerminalSkeletonProps> = ({
  label = "TEFECİ MODÜLÜ YÜKLENİYOR...",
  heightClass,
  variant = "generic",
}) => {
  const roomTheme = variant === "generic" ? null : ROOM_THEMES[variant];
  const accentHex = roomTheme?.accentHex ?? "#f59e0b";
  const resolvedHeight = heightClass ?? DEFAULT_HEIGHT_BY_VARIANT[variant];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="terminal-skeleton"
      data-skeleton-variant={variant}
      style={
        {
          "--skeleton-accent": accentHex,
          borderColor: `${accentHex}38`,
        } as React.CSSProperties
      }
      className={`relative overflow-hidden rounded-2xl border bg-[#07090f]/92 p-4 shadow-xl ${resolvedHeight}`}
    >
      {/* Top room-colored hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: `linear-gradient(90deg, transparent, ${accentHex}aa, transparent)`,
        }}
      />

      {/* Compact Neo-Noir Header Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: accentHex, boxShadow: `0 0 8px ${accentHex}` }}
          />
          {roomTheme && (
            <span
              className="shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider uppercase"
              style={{
                borderColor: `${accentHex}55`,
                backgroundColor: `${accentHex}18`,
                color: accentHex,
              }}
            >
              {roomTheme.code}
            </span>
          )}
          <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-zinc-200 uppercase">
            {label}
          </span>
        </div>
        <div className="tao-shimmer h-3 w-20 rounded-full" />
      </div>

      {/* Room-Specific Architectural Geometry */}
      {variant === "market" && (
        <div data-testid="skeleton-layout-market" className="space-y-3">
          {/* Symbol & interval strip */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <div className="tao-shimmer h-7 w-20 rounded-lg" />
              <div className="tao-shimmer h-7 w-20 rounded-lg" />
              <div className="tao-shimmer h-7 w-20 rounded-lg" />
            </div>
            <div className="hidden gap-1 sm:flex">
              <div className="tao-shimmer h-7 w-9 rounded-lg" />
              <div className="tao-shimmer h-7 w-9 rounded-lg" />
              <div className="tao-shimmer h-7 w-9 rounded-lg" />
            </div>
          </div>

          {/* 8/4 Candlestick + Side Radar Grid */}
          <div className="grid gap-3 lg:grid-cols-12">
            <div className="relative h-52 overflow-hidden rounded-xl border border-sky-500/15 bg-zinc-950/85 p-3 lg:col-span-8">
              <div className="flex h-full items-end justify-between gap-1.5 px-2">
                {MARKET_CANDLES.map((c, idx) => (
                  <div key={idx} className="relative h-full flex-1">
                    <div
                      className="absolute left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-zinc-700/60"
                      style={{ top: `${c.wickTop}%`, height: `${c.wickH}%` }}
                    />
                    <div
                      className="absolute inset-x-0.5"
                      style={{ top: `${c.top}%`, height: `${c.height}%` }}
                    >
                      <div
                        className="tao-shimmer h-full w-full rounded-sm border"
                        style={{
                          borderColor: c.bull
                            ? "rgba(16, 185, 129, 0.35)"
                            : "rgba(244, 63, 94, 0.35)",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex h-52 flex-col justify-between rounded-xl border border-sky-500/15 bg-zinc-950/85 p-3 lg:col-span-4">
              <div className="tao-shimmer h-4 w-2/3 rounded" />
              <div className="space-y-2">
                {DEPTH_BARS.map((w, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="tao-shimmer h-3 w-12 rounded" />
                    <div
                      className="tao-shimmer h-3 rounded"
                      style={{ width: `${w}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="tao-shimmer h-5 w-full rounded-lg" />
            </div>
          </div>
        </div>
      )}

      {variant === "traders" && (
        <div data-testid="skeleton-layout-traders" className="space-y-3">
          {/* 2.5D Kahvehane Oval Felt Table Stage */}
          <div className="relative mx-auto flex h-56 w-full items-center justify-center overflow-hidden rounded-xl border border-amber-500/20 bg-[#120b06]/85">
            {/* Brass overhead lantern cone */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 h-32 w-48 rounded-b-full opacity-25"
              style={{
                background: "radial-gradient(circle at 50% 0%, #f59e0b, transparent 72%)",
              }}
            />
            {/* Oval green felt table */}
            <div className="tao-shimmer relative h-32 w-3/5 max-w-[340px] rounded-full border-2 border-amber-500/35 bg-emerald-950/35">
              <div className="absolute inset-3 rounded-full border border-emerald-500/20" />
            </div>
            {/* 5 Character seat rings */}
            {TRADER_SEATS.map((seat, idx) => (
              <div
                key={idx}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: seat.left, top: seat.top }}
              >
                <div
                  data-testid="skeleton-trader-seat"
                  className="tao-shimmer h-10 w-10 rounded-full border border-amber-400/40"
                />
              </div>
            ))}
          </div>
          {/* Bottom stat strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="tao-shimmer h-10 rounded-xl" />
            <div className="tao-shimmer h-10 rounded-xl" />
            <div className="tao-shimmer h-10 rounded-xl" />
          </div>
        </div>
      )}

      {variant === "fitil" && (
        <div data-testid="skeleton-layout-fitil" className="space-y-3">
          {/* Compact Mahalle Kupası ribbon */}
          <div className="tao-shimmer h-10 w-full rounded-xl border border-amber-500/20" />
          {/* Live Spark Fuse Channel */}
          <div className="rounded-xl border border-rose-500/25 bg-zinc-950/90 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="tao-shimmer h-4 w-32 rounded" />
              <div className="tao-shimmer h-6 w-16 rounded-full" />
            </div>
            <div className="relative h-10 w-full overflow-hidden rounded-lg border border-rose-500/20 bg-zinc-900/70 p-2">
              <div className="tao-shimmer h-full w-3/4 rounded-full" />
            </div>
          </div>
          {/* Dual Arcade UP/DOWN Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <div className="tao-shimmer h-12 rounded-xl border border-emerald-500/25" />
            <div className="tao-shimmer h-12 rounded-xl border border-rose-500/25" />
          </div>
          {/* Portrait consistency rows */}
          <div className="grid grid-cols-3 gap-2">
            <div className="tao-shimmer h-8 rounded-lg" />
            <div className="tao-shimmer h-8 rounded-lg" />
            <div className="tao-shimmer h-8 rounded-lg" />
          </div>
        </div>
      )}

      {variant === "debts" && (
        <div data-testid="skeleton-layout-debts" className="space-y-3">
          {/* 3-Drawer Vault Tabs */}
          <div className="grid grid-cols-3 gap-2">
            <div className="tao-shimmer h-9 rounded-xl border border-red-500/30" />
            <div className="tao-shimmer h-9 rounded-xl" />
            <div className="tao-shimmer h-9 rounded-xl" />
          </div>
          {/* Wanted / Senet Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((card) => (
              <div
                key={card}
                className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-zinc-950/85 p-3"
              >
                <div className="tao-shimmer h-12 w-12 shrink-0 rounded-full border border-red-500/30" />
                <div className="flex-1 space-y-2">
                  <div className="tao-shimmer h-3.5 w-2/3 rounded" />
                  <div className="tao-shimmer h-2.5 w-full rounded" />
                  <div className="tao-shimmer h-2 w-4/5 rounded" />
                </div>
              </div>
            ))}
          </div>
          {/* Paginated Ledger Rows */}
          <div className="space-y-2">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/75 px-3 py-2">
                <div className="tao-shimmer h-6 w-6 shrink-0 rounded-full" />
                <div className="tao-shimmer h-3 w-1/4 rounded" />
                <div className="tao-shimmer h-3 flex-1 rounded" />
                <div className="tao-shimmer h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "replay" && (
        <div data-testid="skeleton-layout-replay" className="space-y-3">
          {/* Top VHS Sprocket Strip */}
          <div className="flex items-center justify-between gap-1.5 rounded-lg border border-cyan-500/20 bg-zinc-950/90 px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              {SPROCKET_SLOTS.map((slot) => (
                <span key={slot} className="h-2 w-3 rounded-[2px] bg-cyan-500/25" />
              ))}
            </div>
            <div className="tao-shimmer h-4 w-24 rounded" />
          </div>
          {/* Full-width Forensic Candle Monitor */}
          <div className="relative flex h-44 items-end justify-between gap-1.5 overflow-hidden rounded-xl border border-cyan-500/20 bg-[#050c16]/90 px-4 py-3">
            {/* Red forensics event cursor line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[56%] w-[2px] bg-rose-500/45"
            />
            {REPLAY_BARS.map((h, idx) => (
              <div
                key={idx}
                className="tao-shimmer flex-1 rounded-t-sm"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          {/* VHS Transport Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <div className="tao-shimmer h-8 w-16 rounded-lg" />
              <div className="tao-shimmer h-8 w-16 rounded-lg" />
              <div className="tao-shimmer h-8 w-16 rounded-lg" />
            </div>
            <div className="tao-shimmer h-3 flex-1 rounded-full" />
          </div>
        </div>
      )}

      {variant === "generic" && (
        <div data-testid="skeleton-layout-generic" className="flex flex-col gap-3 pt-2">
          <div className="tao-shimmer h-20 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <div className="tao-shimmer h-10 rounded-lg" />
            <div className="tao-shimmer h-10 rounded-lg" />
          </div>
          <div className="tao-shimmer h-3 w-2/3 rounded" />
        </div>
      )}
    </div>
  );
};
