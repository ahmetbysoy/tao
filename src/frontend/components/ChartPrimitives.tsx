import React from "react";
import { AlertTriangle, Loader2, WifiOff } from "lucide-react";

export interface ChartTooltipRow {
  label: string;
  value: string;
  color?: string;
}

interface UnifiedChartTooltipProps {
  title: string;
  subtitle?: string;
  rows: ChartTooltipRow[];
  provenance?: "GERÇEK PİYASA" | "SİMÜLASYON" | "QUANT ANALİTİK";
  className?: string;
}

/**
 * FAZ 6: Unified Institutional Tooltip System shared across SVG & Canvas charts.
 * Enforces consistent tabular numerals, semantic colors, and provenance labels.
 */
export const UnifiedChartTooltip: React.FC<UnifiedChartTooltipProps> = ({
  title,
  subtitle,
  rows,
  provenance,
  className = "",
}) => (
  <div
    className={`rounded-lg border border-zinc-700/90 bg-zinc-950/95 px-2.5 py-2 font-mono text-[10px] shadow-xl backdrop-blur-sm tabular-nums ${className}`}
  >
    <div className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-1">
      <span className="font-bold text-zinc-100">{title}</span>
      {provenance && (
        <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[8px] font-bold tracking-wider text-zinc-400 uppercase">
          {provenance}
        </span>
      )}
    </div>
    {subtitle && <div className="mt-0.5 text-[9px] text-zinc-500">{subtitle}</div>}
    <div className="mt-1.5 space-y-1">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4">
          <span className="text-zinc-400">{r.label}</span>
          <span
            className="font-bold text-zinc-100"
            style={r.color ? { color: r.color } : undefined}
          >
            {r.value}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export interface ChartLegendItem {
  label: string;
  color: string;
  dashed?: boolean;
  value?: string;
}

/**
 * FAZ 6: Standardized Chart Legend strip across all terminal panels.
 */
export const ChartLegend: React.FC<{
  items: ChartLegendItem[];
  className?: string;
}> = ({ items, className = "" }) => (
  <div
    className={`flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-400 tabular-nums ${className}`}
  >
    {items.map((item) => (
      <span key={item.label} className="inline-flex items-center gap-1.5">
        {item.dashed ? (
          <span
            className="inline-block w-3 border-t-2 border-dashed"
            style={{ borderColor: item.color }}
          />
        ) : (
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: item.color }}
          />
        )}
        <span className="text-zinc-300">{item.label}</span>
        {item.value && <strong className="text-zinc-100">{item.value}</strong>}
      </span>
    ))}
  </div>
);

/**
 * FAZ 6: Standardized Loading, Empty, and Disconnected states for every chart panel.
 */
export const ChartStatePanel: React.FC<{
  variant: "loading" | "empty" | "disconnected";
  title: string;
  description?: string;
  heightClass?: string;
  action?: React.ReactNode;
}> = ({ variant, title, description, heightClass = "min-h-[120px]", action }) => (
  <div
    className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center font-mono ${heightClass} ${
      variant === "disconnected"
        ? "border-amber-500/40 bg-amber-950/15 text-amber-200"
        : "border-zinc-800 bg-zinc-950/70 text-zinc-400"
    }`}
  >
    {variant === "loading" && <Loader2 className="h-4 w-4 animate-spin text-sky-400" />}
    {variant === "disconnected" && <WifiOff className="h-4 w-4 text-amber-400" />}
    {variant === "empty" && <AlertTriangle className="h-4 w-4 text-zinc-500" />}
    <div className="text-[11px] font-bold">{title}</div>
    {description && <p className="max-w-md text-[10px] text-zinc-500">{description}</p>}
    {action && <div className="mt-1">{action}</div>}
  </div>
);
