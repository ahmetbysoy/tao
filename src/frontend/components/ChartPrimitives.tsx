import React from "react";
import { Loader2 } from "lucide-react";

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
 * FAZ A4 + FAZ 6: Branded Loading, Empty & Disconnected State Panel using bespoke artwork.
 */
export const ChartStatePanel: React.FC<{
  variant: "loading" | "empty" | "disconnected";
  title: string;
  description?: string;
  heightClass?: string;
  action?: React.ReactNode;
}> = ({ variant, title, description, heightClass = "min-h-[120px]", action }) => (
  <div
    className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center font-mono ${heightClass} ${
      variant === "disconnected"
        ? "border-amber-500/45 bg-amber-950/20 text-amber-200"
        : "border-zinc-800 bg-zinc-950/75 text-zinc-400"
    }`}
  >
    {variant === "loading" && <Loader2 className="h-5 w-5 animate-spin text-sky-400" />}
    {variant === "disconnected" && (
      <img
        src="/ui/offline-lantern.webp"
        alt="Bağlantı Koptu"
        className="h-14 w-14 rounded-xl border border-amber-500/35 object-cover shadow-md"
      />
    )}
    {variant === "empty" && (
      <img
        src="/ui/empty-tea-glass.webp"
        alt="Veri Bekleniyor"
        className="h-14 w-14 rounded-xl border border-zinc-700/60 object-cover opacity-90 shadow-md"
      />
    )}
    <div className="text-[11px] font-bold">{title}</div>
    {description && <p className="max-w-md text-[10px] text-zinc-400">{description}</p>}
    {action && <div className="mt-1">{action}</div>}
  </div>
);
