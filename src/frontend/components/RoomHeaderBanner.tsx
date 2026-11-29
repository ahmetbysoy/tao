import React from "react";
import { Activity, Flame, History, ScrollText, Users } from "lucide-react";
import type { NavTab } from "./BottomNav";
import { ROOM_THEMES } from "../utils/roomThemes";

export interface RoomMetricChip {
  label: string;
  value: string;
  tone?: "default" | "positive" | "danger" | "gold";
}

interface RoomHeaderBannerProps {
  room: NavTab;
  metrics?: RoomMetricChip[];
}

const ROOM_ICONS: Record<NavTab, React.ComponentType<{ className?: string }>> = {
  market: Activity,
  traders: Users,
  fitil: Flame,
  debts: ScrollText,
  replay: History,
};

/**
 * TODO-001: Compact architectural room nameplate that anchors each of the 5 rooms
 * with its own material border, code, subtitle, and live telemetry badges.
 */
const RoomHeaderBannerInner: React.FC<RoomHeaderBannerProps> = ({
  room,
  metrics = [],
}) => {
  const theme = ROOM_THEMES[room];
  const Icon = ROOM_ICONS[room];

  return (
    <div
      className={`relative overflow-hidden rounded-xl border px-2.5 py-1.5 backdrop-blur-md sm:px-4 sm:py-2 ${theme.bannerShellClass}`}
    >
      {/* Top hairline room light bar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${theme.headerBeamClass}`}
      />

      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border sm:h-8 sm:w-8 ${theme.badgeClass}`}
          >
            <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-black tracking-widest uppercase ${theme.badgeClass}`}
              >
                {theme.code}
              </span>
              <h2 className="font-display truncate text-xs font-black tracking-wider text-white uppercase sm:text-sm">
                {theme.title}
              </h2>
              <span className="hidden font-mono text-[9px] font-semibold tracking-widest text-zinc-500 uppercase md:inline">
                // {theme.materialTag}
              </span>
            </div>
            <p className="mt-0.5 hidden truncate text-[11px] text-zinc-400 sm:block">
              {theme.subtitle}
            </p>
          </div>
        </div>

        {metrics.length > 0 && (
          <div className="flex flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5">
            {metrics.map((m) => (
              <div
                key={m.label}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap tabular-nums sm:rounded-lg sm:px-2 sm:py-1 ${
                  m.tone === "positive"
                    ? "border-emerald-500/35 bg-emerald-950/35 text-emerald-200"
                    : m.tone === "danger"
                    ? "border-red-500/40 bg-red-950/40 text-red-200"
                    : m.tone === "gold"
                    ? "border-amber-500/40 bg-amber-950/35 text-amber-200"
                    : "border-zinc-800/90 bg-black/50 text-zinc-300"
                }`}
              >
                <span className="text-zinc-400">{m.label}:</span>
                <span className="font-black">{m.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const RoomHeaderBanner = React.memo(RoomHeaderBannerInner);
