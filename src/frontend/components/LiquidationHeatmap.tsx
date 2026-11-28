import React, { useMemo } from "react";
import { AlertTriangle, Flame, Skull } from "lucide-react";
import { OpenPosition } from "./LivePnL";
import { ReplaySymbol } from "../utils/candleReplay";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { CharacterAvatar } from "./CharacterAvatar";

interface LiquidationHeatmapProps {
  symbol: ReplaySymbol;
  openPositions: OpenPosition[];
  livePrices: Record<string, number>;
}

const DECIMALS: Record<ReplaySymbol, number> = {
  BTCUSDT: 2,
  ETHUSDT: 2,
  SOLUSDT: 3,
};

/**
 * FAZ 2.2 (Separated Simulation Layer): Simulation Trader Isolated Liquidation Walls.
 * Explicitly labeled SİMÜLASYON and synchronized to the master terminal symbol so it is never
 * confused with the real Binance Market Liquidation Density Map.
 */
export const LiquidationHeatmap: React.FC<LiquidationHeatmapProps> = ({
  symbol,
  openPositions,
  livePrices,
}) => {
  const decimals = DECIMALS[symbol] ?? 2;
  const markPrice = livePrices[symbol] ?? 0;

  const walls = useMemo(() => {
    const filtered = openPositions.filter((p) => p.symbol === symbol);
    return filtered
      .map((p) => {
        const refPx = markPrice > 0 ? markPrice : p.entryPrice;
        const distPct =
          refPx > 0 ? (Math.abs(refPx - p.liquidationPrice) / refPx) * 100 : 100;
        const heat = Math.max(0.08, Math.min(1, 1 - distPct / 12));
        const critical = distPct <= 2.5;
        return {
          ...p,
          distPct,
          heat,
          critical,
        };
      })
      .sort((a, b) => a.distPct - b.distPct);
  }, [openPositions, symbol, markPrice]);

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-amber-300 uppercase">
              <Flame className="h-4 w-4 text-amber-400" />
              Simülasyon Trader Likidasyon Duvarları ({symbol.replace("USDT", "")})
            </h3>
            <DataProvenanceBadge
              kind="simulation"
              sourceLabel="TAO İzole Teminat"
            />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            5 sanal trader&apos;ın aktif {symbol} pozisyonlarındaki izole likidasyon eşikleri ve canlı fiyata mesafesi.
          </p>
        </div>

        <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] font-bold tabular-nums text-zinc-200">
          Mark: {markPrice > 0 ? `$${markPrice.toFixed(decimals)}` : "—"}
        </span>
      </div>

      <div className="mt-3 space-y-2">
        {walls.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-7 text-center text-xs text-zinc-500">
            <Skull className="mb-1.5 h-4 w-4 text-zinc-600" />
            <span>{symbol} paritesinde açık simülasyon trader pozisyonu bulunmuyor.</span>
          </div>
        ) : (
          walls.map((w) => {
            const barWidthPct = Math.round(w.heat * 100);
            return (
              <div
                key={w.positionId}
                className={`rounded-lg border p-2.5 font-mono text-xs tabular-nums transition ${
                  w.critical
                    ? "border-red-500/75 bg-red-950/35"
                    : "border-zinc-800/90 bg-zinc-950/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CharacterAvatar
                      traderId={w.traderId}
                      alt={w.nickname}
                      fear={w.critical}
                      sizeClass="h-6 w-6"
                      roundedClass="rounded-full"
                    />
                    <span className="font-bold text-white">{w.nickname}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                        w.side === "LONG"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {w.side} {w.leverage}x
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {w.critical && (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                    )}
                    <span
                      className={`font-black ${
                        w.critical
                          ? "text-red-300"
                          : w.distPct <= 5
                          ? "text-amber-300"
                          : "text-zinc-300"
                      }`}
                    >
                      %{w.distPct.toFixed(2)} uzak
                    </span>
                  </div>
                </div>

                {/* Risk Proximity Heat Bar */}
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-900">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        w.critical
                          ? "bg-red-500"
                          : w.distPct <= 5
                          ? "bg-amber-500"
                          : "bg-emerald-500/80"
                      }`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-red-300">
                    Liq ${w.liquidationPrice.toFixed(decimals)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
