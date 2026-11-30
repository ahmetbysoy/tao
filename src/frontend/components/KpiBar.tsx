import React, { useEffect, useRef, useState } from "react";
import { m } from "framer-motion";
import { Coins, Flame, Skull, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { edgeFlashAnimation } from "../utils/motion";
import { AnimatedNumber } from "./AnimatedNumber";
import { DataProvenanceBadge } from "./DataProvenanceBadge";

interface KpiBarProps {
  tefeciProfit: number;
  totalOwed: number;
  overdueCount: number;
  liveUnrealizedPnl: number;
  openPositionCount: number;
  totalLiquidations: number;
  totalCollected: number;
}

interface KpiMetricCardProps {
  metricKey: string;
  value: number;
  positiveDirection?: "up" | "down" | "tension";
  className: string;
  children: React.ReactNode;
}

const KpiMetricCard: React.FC<KpiMetricCardProps> = ({
  metricKey,
  value,
  positiveDirection = "up",
  className,
  children,
}) => {
  const prevRef = useRef<number>(value);
  const [flash, setFlash] = useState<{ seq: number; tone: "emerald" | "rose" | "amber" }>({
    seq: 0,
    tone: "emerald",
  });

  useEffect(() => {
    const diff = value - prevRef.current;
    if (Math.abs(diff) < 1e-6) return;
    prevRef.current = value;

    let tone: "emerald" | "rose" | "amber";
    if (positiveDirection === "tension") {
      tone = diff > 0 ? "rose" : "emerald";
    } else if (positiveDirection === "down") {
      tone = diff < 0 ? "emerald" : "amber";
    } else {
      tone = diff > 0 ? "emerald" : "rose";
    }
    setFlash((prev) => ({ seq: prev.seq + 1, tone }));
  }, [value, positiveDirection]);

  const flashGradient =
    flash.tone === "emerald"
      ? "from-transparent via-emerald-400 to-transparent"
      : flash.tone === "amber"
      ? "from-transparent via-amber-400 to-transparent"
      : "from-transparent via-rose-500 to-transparent";

  return (
    <div
      data-testid={`kpi-card-${metricKey}`}
      className={`relative overflow-hidden rounded-xl border p-4 transition-colors ${className}`}
    >
      {flash.seq > 0 && (
        <m.span
          key={flash.seq}
          aria-hidden="true"
          data-testid={`kpi-edge-flash-${metricKey}`}
          data-flash-tone={flash.tone}
          initial={edgeFlashAnimation.initial}
          animate={edgeFlashAnimation.animate}
          transition={edgeFlashAnimation.transition}
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center bg-gradient-to-r ${flashGradient}`}
        />
      )}
      {children}
    </div>
  );
};

const KpiBarInner: React.FC<KpiBarProps> = ({
  tefeciProfit,
  totalOwed,
  overdueCount,
  liveUnrealizedPnl,
  openPositionCount,
  totalLiquidations,
  totalCollected,
}) => {
  const pnlPos = liveUnrealizedPnl >= 0;

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
          Mahalle Ekonomisi &amp; Canlı Portföy Özeti
        </span>
        <DataProvenanceBadge kind="simulation" sourceLabel="Canlı Binance Fiyatıyla" />
      </div>
      <div className="grid gap-3 tabular-nums sm:grid-cols-2 xl:grid-cols-4">
        {/* Tefeci Profit */}
        <KpiMetricCard
          metricKey="profit"
          value={tefeciProfit}
          positiveDirection="up"
          className="border-amber-500/35 bg-gradient-to-br from-zinc-950 via-zinc-950 to-amber-950/25"
        >
          <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-amber-400/90 uppercase">
            <span>Tefeci Kârı &amp; Faiz</span>
            <Coins className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-black text-amber-300 sm:text-3xl">
            <AnimatedNumber value={tefeciProfit} prefix="$" decimals={2} showSign />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Tahsil Edilen Nakit</span>
            <span className="font-mono font-semibold text-emerald-400">
              <AnimatedNumber value={totalCollected} prefix="$" decimals={2} />
            </span>
          </div>
        </KpiMetricCard>

        {/* Total Active Debts */}
        <KpiMetricCard
          metricKey="owed"
          value={totalOwed}
          positiveDirection="down"
          className="border-rose-500/35 bg-gradient-to-br from-zinc-950 via-zinc-950 to-rose-950/25"
        >
          <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-rose-400/90 uppercase">
            <span>Aktif Toplam Alacak</span>
            <Wallet className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-black text-white sm:text-3xl">
            <AnimatedNumber value={totalOwed} prefix="$" decimals={2} />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Geciken Senet</span>
            <span
              className={`font-mono font-bold ${
                overdueCount > 0 ? "text-red-400" : "text-zinc-500"
              }`}
            >
              {overdueCount > 0 ? `${overdueCount} KRİTİK GECİKME!` : "0 gecikme"}
            </span>
          </div>
        </KpiMetricCard>

        {/* Live Millisecond Unrealized PnL */}
        <KpiMetricCard
          metricKey="pnl"
          value={liveUnrealizedPnl}
          positiveDirection="up"
          className={
            openPositionCount === 0
              ? "border-zinc-800 bg-zinc-950/90"
              : pnlPos
              ? "border-emerald-500/45 bg-gradient-to-br from-zinc-950 to-emerald-950/25"
              : "border-red-500/50 bg-gradient-to-br from-zinc-950 to-red-950/30"
          }
        >
          <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            <span>Mahalle Canlı PnL</span>
            {pnlPos ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-black sm:text-3xl ${
              openPositionCount === 0
                ? "text-zinc-500"
                : pnlPos
                ? "text-emerald-400"
                : "text-red-500"
            }`}
          >
            <AnimatedNumber value={liveUnrealizedPnl} prefix="$" decimals={2} showSign />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Milisaniye Binance Hesabı</span>
            <span className="font-mono font-semibold text-zinc-300">
              {openPositionCount} açık pozisyon
            </span>
          </div>
        </KpiMetricCard>

        {/* Liquidations & Heat */}
        <KpiMetricCard
          metricKey="liquidations"
          value={totalLiquidations}
          positiveDirection="tension"
          className="border-zinc-800 bg-zinc-950/90"
        >
          <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            <span>Likidasyon &amp; Kan Skoru</span>
            <Skull className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-black text-red-400 sm:text-3xl">
              <AnimatedNumber value={totalLiquidations} decimals={0} />
            </span>
            <span className="text-xs font-semibold text-zinc-500 uppercase">
              patlayan hesap
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3 w-3 text-orange-400" />
              Açık Masa
            </span>
            <span className="font-mono font-semibold text-amber-300">
              {openPositionCount} aktif işlem
            </span>
          </div>
        </KpiMetricCard>
      </div>
    </section>
  );
};

export const KpiBar = React.memo(KpiBarInner);
