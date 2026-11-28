import React from "react";
import { Activity, Cpu, Database, WifiOff } from "lucide-react";

export type DataProvenanceKind = "real_market" | "simulation" | "computed";

interface DataProvenanceBadgeProps {
  kind: DataProvenanceKind;
  sourceLabel?: string;
  freshnessLabel?: string;
  disconnected?: boolean;
}

const KIND_STYLE: Record<
  DataProvenanceKind,
  { label: string; classes: string; icon: React.ReactNode }
> = {
  real_market: {
    label: "GERÇEK PİYASA",
    classes: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    icon: <Activity className="h-3 w-3" />,
  },
  simulation: {
    label: "SİMÜLASYON",
    classes: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    icon: <Database className="h-3 w-3" />,
  },
  computed: {
    label: "QUANT ANALİTİK",
    classes: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
    icon: <Cpu className="h-3 w-3" />,
  },
};

/**
 * FAZ 6 & FAZ 7: Unified institutional provenance & data freshness pill.
 * Explicitly distinguishes Real Exchange Market Data vs TAO Simulation State vs Computed Metrics.
 */
export const DataProvenanceBadge: React.FC<DataProvenanceBadgeProps> = ({
  kind,
  sourceLabel,
  freshnessLabel,
  disconnected = false,
}) => {
  if (disconnected) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-red-500/45 bg-red-950/50 px-2 py-0.5 font-mono text-[10px] font-bold text-red-300">
        <WifiOff className="h-3 w-3" />
        BAĞLANTI KOPUK
      </span>
    );
  }

  const cfg = KIND_STYLE[kind];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tracking-tight ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
      {sourceLabel && <span className="opacity-75">· {sourceLabel}</span>}
      {freshnessLabel && (
        <span className="border-l border-current/30 pl-1.5 opacity-85">
          {freshnessLabel}
        </span>
      )}
    </span>
  );
};
