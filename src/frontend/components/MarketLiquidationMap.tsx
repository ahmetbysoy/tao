import React, { useMemo, useState } from "react";
import { Flame, Layers, Target } from "lucide-react";
import { formatCompactUsd, LiveLiquidationItem } from "../utils/liquidation";
import { ReplaySymbol } from "../utils/candleReplay";
import { bucketMarketLiquidations } from "../utils/quantAnalytics";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { ChartLegend, ChartStatePanel, UnifiedChartTooltip } from "./ChartPrimitives";
import { hapticShort } from "../utils/haptics";

interface MarketLiquidationMapProps {
  symbol: ReplaySymbol;
  items: LiveLiquidationItem[];
  livePrices: Record<string, number>;
  binanceConnected: boolean;
  onFocusTimestamp?: (timeSec: number) => void;
}

type TimeWindowKey = "60" | "300" | "all";

/**
 * FAZ 2.2: REAL Market Liquidation Density Map (strictly separated from Simulation Trader Walls).
 * Aggregates real Binance Futures !forceOrder@arr liquidations into exact price buckets,
 * distinguishing LONG vs SHORT liquidation intensity relative to live mark price.
 */
const MarketLiquidationMapInner: React.FC<MarketLiquidationMapProps> = ({
  symbol,
  items,
  livePrices,
  binanceConnected,
  onFocusTimestamp,
}) => {
  const [scope, setScope] = useState<"symbol" | "ALL">("symbol");
  const [windowKey, setWindowKey] = useState<TimeWindowKey>("all");
  const [hoverSliceIdx, setHoverSliceIdx] = useState<number | null>(null);

  const nowMs = Date.now();
  const markPrice = livePrices[symbol] ?? 0;
  const decimals = symbol === "SOLUSDT" ? 3 : 2;

  const { buckets, totalLongUsd, totalShortUsd, matchedCount, clusterTimeline } = useMemo(() => {
    const cutoff =
      windowKey === "all" ? 0 : nowMs - Number(windowKey) * 1000;
    const timeFiltered = items.filter((it) => it.timestampMs >= cutoff);
    const scoped =
      scope === "ALL"
        ? timeFiltered
        : timeFiltered.filter((it) => it.symbol === symbol);

    const longSum = scoped
      .filter((i) => i.liquidatedSide === "LONG")
      .reduce((s, i) => s + i.notionalUsdt, 0);
    const shortSum = scoped
      .filter((i) => i.liquidatedSide === "SHORT")
      .reduce((s, i) => s + i.notionalUsdt, 0);

    const bucketed =
      scope === "symbol"
        ? bucketMarketLiquidations({
            items: scoped,
            symbol,
            referencePrice: markPrice,
            bucketPct: 0.002,
            maxBuckets: 10,
          })
        : [];

    // FAZ 2.2: Chronological Liquidation Cluster Evolution (8 time slices)
    const sliceCount = 8;
    const timeline: Array<{
      startMs: number;
      endMs: number;
      longUsd: number;
      shortUsd: number;
      count: number;
      peakPrice: number;
    }> = [];
    if (scoped.length > 0) {
      let minTs = scoped[0].timestampMs;
      let maxTs = scoped[0].timestampMs;
      for (const it of scoped) {
        if (it.timestampMs < minTs) minTs = it.timestampMs;
        if (it.timestampMs > maxTs) maxTs = it.timestampMs;
      }
      const span = Math.max(8_000, maxTs - minTs);
      const step = span / sliceCount;
      for (let i = 0; i < sliceCount; i++) {
        timeline.push({
          startMs: minTs + i * step,
          endMs: minTs + (i + 1) * step,
          longUsd: 0,
          shortUsd: 0,
          count: 0,
          peakPrice: 0,
        });
      }
      const maxPerSlice = new Array<number>(sliceCount).fill(0);
      for (const it of scoped) {
        const idx = Math.min(
          sliceCount - 1,
          Math.max(0, Math.floor((it.timestampMs - minTs) / step))
        );
        if (it.liquidatedSide === "LONG") timeline[idx].longUsd += it.notionalUsdt;
        else timeline[idx].shortUsd += it.notionalUsdt;
        timeline[idx].count += 1;
        if (it.notionalUsdt >= maxPerSlice[idx]) {
          maxPerSlice[idx] = it.notionalUsdt;
          timeline[idx].peakPrice = it.price;
        }
      }
    }

    return {
      buckets: bucketed,
      totalLongUsd: longSum,
      totalShortUsd: shortSum,
      matchedCount: scoped.length,
      clusterTimeline: timeline,
    };
  }, [items, symbol, scope, windowKey, markPrice, nowMs]);

  const topAllSymbols = useMemo(() => {
    if (scope !== "ALL") return [];
    const bySym = new Map<
      string,
      { symbol: string; longUsd: number; shortUsd: number; count: number; latestTs: number }
    >();
    const cutoff =
      windowKey === "all" ? 0 : nowMs - Number(windowKey) * 1000;
    items
      .filter((it) => it.timestampMs >= cutoff)
      .forEach((it) => {
        const cur = bySym.get(it.symbol) ?? {
          symbol: it.symbol,
          longUsd: 0,
          shortUsd: 0,
          count: 0,
          latestTs: 0,
        };
        if (it.liquidatedSide === "LONG") cur.longUsd += it.notionalUsdt;
        else cur.shortUsd += it.notionalUsdt;
        cur.count += 1;
        cur.latestTs = Math.max(cur.latestTs, it.timestampMs);
        bySym.set(it.symbol, cur);
      });
    return Array.from(bySym.values())
      .sort((a, b) => b.longUsd + b.shortUsd - (a.longUsd + a.shortUsd))
      .slice(0, 8);
  }, [items, scope, windowKey, nowMs]);

  const totalUsd = totalLongUsd + totalShortUsd;
  const longSharePct = totalUsd > 0 ? Math.round((totalLongUsd / totalUsd) * 100) : 50;

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-zinc-100 uppercase">
              <Flame className="h-4 w-4 text-sky-400" />
              Piyasa Likidasyon Yoğunluk Haritası
            </h3>
            <DataProvenanceBadge
              kind="real_market"
              sourceLabel="Binance !forceOrder"
              disconnected={!binanceConnected}
            />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Gerçek borsa likidasyon kümeleri (simülasyon pozisyonlarından tamamen ayrı). Kümeye tıkla → grafik zamana odaklansın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setScope("symbol");
              }}
              className={`min-h-[30px] cursor-pointer rounded px-2 font-bold ${
                scope === "symbol"
                  ? "bg-sky-500/20 text-sky-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {symbol.replace("USDT", "")} Seviyeleri
            </button>
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setScope("ALL");
              }}
              className={`min-h-[30px] cursor-pointer rounded px-2 font-bold ${
                scope === "ALL"
                  ? "bg-sky-500/20 text-sky-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Tüm Piyasa
            </button>
          </div>

          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 font-mono text-[10px]">
            {(
              [
                ["60", "1dk"],
                ["300", "5dk"],
                ["all", "Oturum"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setWindowKey(k)}
                className={`min-h-[30px] cursor-pointer rounded px-1.5 font-bold ${
                  windowKey === k
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* LONG vs SHORT Real Liquidation Split Bar */}
      <div className="mt-3 space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-bold text-rose-400">
            LONG Patlayan: {formatCompactUsd(totalLongUsd)} (%{longSharePct})
          </span>
          <span className="text-zinc-400">{matchedCount} olay</span>
          <span className="font-bold text-emerald-400">
            SHORT Patlayan: {formatCompactUsd(totalShortUsd)} (%{100 - longSharePct})
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full bg-rose-500 transition-all duration-300"
            style={{ width: `${longSharePct}%` }}
          />
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${100 - longSharePct}%` }}
          />
        </div>
      </div>

      {/* Price-Level Density Bars (Symbol Mode) OR Market Top Symbols (ALL Mode) */}
      <div className="mt-3 space-y-1.5">
        {scope === "symbol" ? (
          buckets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-7 text-center text-xs text-zinc-500">
              <Layers className="mb-1.5 h-4 w-4 text-zinc-600" />
              <span>
                {symbol} için bu pencerede henüz gerçek $10K+ Binance likidasyon kümesi oluşmadı.
              </span>
              <span className="mt-1 text-[10px] text-zinc-600">
                Sahte ısı haritası üretilmez; &ldquo;Tüm Piyasa&rdquo; görünümüne geçebilirsiniz.
              </span>
            </div>
          ) : (
            buckets.map((b) => {
              const isAboveMark = markPrice > 0 && b.priceLevel >= markPrice;
              const distPct =
                markPrice > 0
                  ? ((b.priceLevel - markPrice) / markPrice) * 100
                  : 0;
              const longW =
                b.totalUsdt > 0
                  ? (b.longLiqUsdt / b.totalUsdt) * b.intensity01 * 100
                  : 0;
              const shortW =
                b.totalUsdt > 0
                  ? (b.shortLiqUsdt / b.totalUsdt) * b.intensity01 * 100
                  : 0;

              return (
                <button
                  key={b.priceLevel}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    onFocusTimestamp?.(Math.floor(b.latestTimestampMs / 1000));
                  }}
                  className="group flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-1.5 text-left font-mono text-[11px] tabular-nums transition hover:border-sky-500/50"
                >
                  <div className="w-24 shrink-0">
                    <div className="font-bold text-zinc-100">
                      ${b.priceLevel.toFixed(decimals)}
                    </div>
                    <div
                      className={`text-[9px] ${
                        isAboveMark ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {distPct >= 0 ? "+" : ""}
                      {distPct.toFixed(2)}%
                    </div>
                  </div>

                  <div className="flex h-4 flex-1 overflow-hidden rounded bg-zinc-900">
                    {longW > 0 && (
                      <div
                        className="h-full bg-rose-500/85"
                        style={{ width: `${Math.max(4, longW)}%` }}
                      />
                    )}
                    {shortW > 0 && (
                      <div
                        className="h-full bg-emerald-500/85"
                        style={{ width: `${Math.max(4, shortW)}%` }}
                      />
                    )}
                  </div>

                  <div className="w-20 shrink-0 text-right">
                    <div className="font-bold text-white">
                      {formatCompactUsd(b.totalUsdt)}
                    </div>
                    <div className="text-[9px] text-zinc-500">
                      {b.eventCount} olay
                    </div>
                  </div>
                </button>
              );
            })
          )
        ) : topAllSymbols.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/60 p-6 text-center text-xs text-zinc-500">
            Canlı Binance Futures !forceOrder@arr likidasyon akışı bekleniyor...
          </div>
        ) : (
          topAllSymbols.map((row) => {
            const total = row.longUsd + row.shortUsd;
            const maxRow =
              (topAllSymbols[0]?.longUsd ?? 0) + (topAllSymbols[0]?.shortUsd ?? 1);
            const pct = Math.max(8, (total / Math.max(1, maxRow)) * 100);
            const longFrac = total > 0 ? (row.longUsd / total) * pct : 0;
            const shortFrac = total > 0 ? (row.shortUsd / total) * pct : 0;
            return (
              <div
                key={row.symbol}
                className="flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-1.5 font-mono text-[11px] tabular-nums"
              >
                <span className="w-20 shrink-0 font-bold text-zinc-100">
                  {row.symbol.replace("USDT", "")}
                </span>
                <div className="flex h-3.5 flex-1 overflow-hidden rounded bg-zinc-900">
                  <div
                    className="h-full bg-rose-500/85"
                    style={{ width: `${longFrac}%` }}
                  />
                  <div
                    className="h-full bg-emerald-500/85"
                    style={{ width: `${shortFrac}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right font-bold text-white">
                  {formatCompactUsd(total)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* FAZ 2.2: Chronological Liquidation Cluster Evolution Strip */}
      <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold text-zinc-300 uppercase">
            Zaman İçinde Likidasyon Kümesi Evrimi
          </span>
          <ChartLegend
            items={[
              { label: "Long Liq", color: "#f43f5e" },
              { label: "Short Liq", color: "#10b981" },
            ]}
          />
        </div>
        {clusterTimeline.length === 0 ? (
          <ChartStatePanel
            variant={binanceConnected ? "empty" : "disconnected"}
            heightClass="min-h-[64px]"
            title={
              binanceConnected
                ? "Zaman evrimi için canlı likidasyon kümeleri birikiyor"
                : "Binance !forceOrder@arr akışı kopuk"
            }
          />
        ) : (
          <div className="relative">
            {hoverSliceIdx !== null && clusterTimeline[hoverSliceIdx] && (
              <div className="mb-2">
                <UnifiedChartTooltip
                  title={`${new Date(clusterTimeline[hoverSliceIdx].startMs).toLocaleTimeString("tr-TR")} – ${new Date(clusterTimeline[hoverSliceIdx].endMs).toLocaleTimeString("tr-TR")}`}
                  provenance="GERÇEK PİYASA"
                  rows={[
                    {
                      label: "Long Likidasyon",
                      value: formatCompactUsd(clusterTimeline[hoverSliceIdx].longUsd),
                      color: "#fb7185",
                    },
                    {
                      label: "Short Likidasyon",
                      value: formatCompactUsd(clusterTimeline[hoverSliceIdx].shortUsd),
                      color: "#34d399",
                    },
                    {
                      label: "Olay / Zirve Fiyat",
                      value: `${clusterTimeline[hoverSliceIdx].count} olay · $${clusterTimeline[hoverSliceIdx].peakPrice.toFixed(decimals)}`,
                    },
                  ]}
                />
              </div>
            )}
            <div
              className="grid h-14 grid-cols-8 items-end gap-1"
              onMouseLeave={() => setHoverSliceIdx(null)}
            >
              {(() => {
                const maxTot = Math.max(
                  1,
                  ...clusterTimeline.map((s) => s.longUsd + s.shortUsd)
                );
                return clusterTimeline.map((s, idx) => {
                  const tot = s.longUsd + s.shortUsd;
                  const hPct = tot > 0 ? Math.max(12, (tot / maxTot) * 100) : 4;
                  const longPct = tot > 0 ? (s.longUsd / tot) * 100 : 50;
                  return (
                    <button
                      key={s.startMs}
                      type="button"
                      onMouseEnter={() => setHoverSliceIdx(idx)}
                      onClick={() => {
                        hapticShort();
                        onFocusTimestamp?.(Math.floor(s.endMs / 1000));
                      }}
                      className="flex h-full cursor-pointer flex-col items-center justify-end gap-0.5 rounded bg-zinc-900/50 p-0.5 transition hover:bg-zinc-800/70"
                    >
                      <div
                        className="flex w-full flex-col justify-end overflow-hidden rounded-sm"
                        style={{ height: `${hPct}%` }}
                      >
                        {s.shortUsd > 0 && (
                          <div
                            className="w-full bg-emerald-500/85"
                            style={{ height: `${100 - longPct}%` }}
                          />
                        )}
                        {s.longUsd > 0 && (
                          <div
                            className="w-full bg-rose-500/85"
                            style={{ height: `${longPct}%` }}
                          />
                        )}
                      </div>
                      <span className="font-mono text-[8px] text-zinc-500 tabular-nums">
                        {new Date(s.endMs).toLocaleTimeString("tr-TR", {
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>

      {markPrice > 0 && scope === "symbol" && (
        <div className="mt-2.5 flex items-center justify-between border-t border-zinc-800/80 pt-2 font-mono text-[10px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Target className="h-3 w-3 text-sky-400" />
            Canlı Mark Fiyatı: <strong className="text-white">${markPrice.toFixed(decimals)}</strong>
          </span>
          <span>Kümeye tıkla → Grafiği odakla</span>
        </div>
      )}
    </section>
  );
};

export const MarketLiquidationMap = React.memo(MarketLiquidationMapInner);
