import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Compass, RefreshCw } from "lucide-react";
import { MarketFundingRow } from "../utils/supabase";
import { HistoricalCandle, ReplaySymbol } from "../utils/candleReplay";
import { formatCompactUsd } from "../utils/liquidation";
import {
  classifyOiPriceDivergence,
  computeAlignedPriceOiCorrelation,
  computePearsonCorrelation,
} from "../utils/quantAnalytics";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { fetchViaMarketProxy } from "../utils/marketProxy";
import { ChartLegend, ChartStatePanel, UnifiedChartTooltip } from "./ChartPrimitives";

interface FundingOIMatrixProps {
  symbol: ReplaySymbol;
  fundingSnapshots: MarketFundingRow[];
  livePrices: Record<string, number>;
  candles?: HistoricalCandle[];
  crosshairTimeSec?: number | null;
}

interface LiveOiEntry {
  symbol: ReplaySymbol;
  oiUsd: number;
  deltaPct: number;
  source: "okx_swap" | "binance_fapi";
}

interface FundingHistPoint {
  tsMs: number;
  rate: number;
}

interface OiHistPoint {
  tsMs: number;
  oiUsd: number;
  volUsd: number;
}

const SYMBOLS: Array<{
  symbol: ReplaySymbol;
  ccy: "BTC" | "ETH" | "SOL";
  okxInst: string;
  label: string;
  color: string;
}> = [
  { symbol: "BTCUSDT", ccy: "BTC", okxInst: "BTC-USDT-SWAP", label: "BTC", color: "#f59e0b" },
  { symbol: "ETHUSDT", ccy: "ETH", okxInst: "ETH-USDT-SWAP", label: "ETH", color: "#38bdf8" },
  { symbol: "SOLUSDT", ccy: "SOL", okxInst: "SOL-USDT-SWAP", label: "SOL", color: "#a78bfa" },
];

/**
 * FAZ 2.4: Funding & Open Interest Historical Analytics (Synchronized to master symbol).
 * - Fetches REAL historical funding rates (OKX -> Binance fallback)
 * - Fetches REAL Open Interest history & live OI across BTC/ETH/SOL
 * - Computes Price/OI correlation, abnormal OI spikes, Funding/OI divergence, and 3-symbol comparison
 */
const FundingOIMatrixInner: React.FC<FundingOIMatrixProps> = ({
  symbol,
  fundingSnapshots,
  livePrices,
  candles = [],
  crosshairTimeSec = null,
}) => {
  const [oiMap, setOiMap] = useState<Record<string, LiveOiEntry>>({});
  const [fundingHistory, setFundingHistory] = useState<FundingHistPoint[]>([]);
  const [oiHistory, setOiHistory] = useState<OiHistPoint[]>([]);
  const [oiStatus, setOiStatus] = useState<"loading" | "live" | "unavailable">("loading");
  const [fetching, setFetching] = useState(false);
  const [hoverCorrIdx, setHoverCorrIdx] = useState<number | null>(null);

  const activeCfg = SYMBOLS.find((s) => s.symbol === symbol) ?? SYMBOLS[0];

  const fetchAllRealAnalytics = async (targetSymbol: ReplaySymbol) => {
    setFetching(true);
    const cfg = SYMBOLS.find((s) => s.symbol === targetSymbol) ?? SYMBOLS[0];
    try {
      // 1. Live OI for all 3 core symbols (via CORS-free Supabase Edge market proxy)
      const nextOi: Record<string, LiveOiEntry> = {};
      try {
        const okxResp = await fetchViaMarketProxy({ kind: "oi_live" });
        if (okxResp && okxResp.ok) {
          const json = await okxResp.json();
          const rows: Array<{ instId: string; oiUsd?: string }> = Array.isArray(json?.data)
            ? json.data
            : [];
          const byInst = new Map(rows.map((r) => [r.instId, r]));
          SYMBOLS.forEach((s) => {
            const hit = byInst.get(s.okxInst);
            const oiUsd = parseFloat(hit?.oiUsd ?? "0");
            if (oiUsd > 0) {
              nextOi[s.symbol] = {
                symbol: s.symbol,
                oiUsd,
                deltaPct: 0,
                source: "okx_swap",
              };
            }
          });
        }
      } catch {
        // Continue to fallback
      }

      if (Object.keys(nextOi).length > 0) {
        setOiMap((prev) => {
          const merged: Record<string, LiveOiEntry> = { ...prev };
          Object.entries(nextOi).forEach(([sym, entry]) => {
            const oldUsd = prev[sym]?.oiUsd ?? entry.oiUsd;
            const deltaPct = oldUsd > 0 ? ((entry.oiUsd - oldUsd) / oldUsd) * 100 : 0;
            merged[sym] = { ...entry, deltaPct };
          });
          return merged;
        });
        setOiStatus("live");
      } else {
        setOiStatus("unavailable");
      }

      // 2. Real Historical Funding Rate (via CORS-free Supabase Edge market proxy)
      let fHist: FundingHistPoint[] = [];
      try {
        const frResp = await fetchViaMarketProxy({
          kind: "funding_hist",
          instId: cfg.okxInst,
          limit: 20,
        });
        if (frResp && frResp.ok) {
          const frJson = await frResp.json();
          const list = Array.isArray(frJson?.data) ? frJson.data : [];
          fHist = list
            .map((r: { fundingTime?: string; fundingRate?: string }) => ({
              tsMs: Number(r.fundingTime ?? 0),
              rate: parseFloat(r.fundingRate ?? "0"),
            }))
            .filter((p: FundingHistPoint) => p.tsMs > 0 && Number.isFinite(p.rate))
            .sort((a: FundingHistPoint, b: FundingHistPoint) => a.tsMs - b.tsMs);
        }
      } catch {
        // Try Binance fallback
      }

      if (fHist.length === 0) {
        try {
          const bResp = await fetch(
            `https://fapi.binance.com/fapi/v1/fundingRate?symbol=${targetSymbol}&limit=20`
          );
          if (bResp.ok) {
            const bList = await bResp.json();
            if (Array.isArray(bList)) {
              fHist = bList
                .map((r: { fundingTime?: number; fundingRate?: string }) => ({
                  tsMs: Number(r.fundingTime ?? 0),
                  rate: parseFloat(r.fundingRate ?? "0"),
                }))
                .filter((p: FundingHistPoint) => p.tsMs > 0 && Number.isFinite(p.rate))
                .sort((a: FundingHistPoint, b: FundingHistPoint) => a.tsMs - b.tsMs);
            }
          }
        } catch {
          // Graceful empty
        }
      }
      setFundingHistory(fHist);

      // 3. Real Historical Open Interest & Volume (via CORS-free Supabase Edge market proxy)
      let oHist: OiHistPoint[] = [];
      try {
        const oiHistResp = await fetchViaMarketProxy({
          kind: "oi_hist",
          ccy: cfg.ccy,
          period: "5m",
        });
        if (oiHistResp && oiHistResp.ok) {
          const oiJson = await oiHistResp.json();
          const rows = Array.isArray(oiJson?.data) ? oiJson.data : [];
          oHist = rows
            .slice(0, 24)
            .map((r: [string, string, string]) => ({
              tsMs: Number(r[0]),
              oiUsd: parseFloat(r[1]),
              volUsd: parseFloat(r[2]),
            }))
            .filter((p: OiHistPoint) => p.tsMs > 0 && p.oiUsd > 0)
            .sort((a: OiHistPoint, b: OiHistPoint) => a.tsMs - b.tsMs);
        }
      } catch {
        // Graceful empty
      }
      setOiHistory(oHist);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchAllRealAnalytics(symbol);
    const id = window.setInterval(() => fetchAllRealAnalytics(symbol), 45_000);
    return () => window.clearInterval(id);
  }, [symbol]);

  const comparativeRows = useMemo(() => {
    return SYMBOLS.map((cfg) => {
      const fRow = fundingSnapshots.find((f) => f.symbol === cfg.symbol);
      const oi = oiMap[cfg.symbol];
      const fundingRate = Number(fRow?.funding_rate ?? 0);
      const fundingBps = fundingRate * 10_000;
      const annualizedPct = fundingRate * 3 * 365 * 100;
      const obi = Number(fRow?.imbalance ?? 0);
      const longBiasPct = Math.max(
        10,
        Math.min(90, Math.round(50 + fundingBps * 8 + obi * 15))
      );

      let regime = "Dengeli";
      if (fundingBps >= 1.2) regime = "Long Kalabalığı";
      else if (fundingBps <= -0.8) regime = "Short Sıkışması";
      else if (Math.abs(obi) >= 0.25) regime = obi > 0 ? "Alım Baskısı" : "Satım Baskısı";

      return {
        ...cfg,
        fundingRate,
        fundingBps,
        annualizedPct,
        oiUsd: oi?.oiUsd ?? 0,
        oiDeltaPct: oi?.deltaPct ?? 0,
        price: livePrices[cfg.symbol] ?? 0,
        longBiasPct,
        regime,
      };
    });
  }, [fundingSnapshots, oiMap, livePrices]);

  // Compute TRUE Price vs OI Pearson correlation (aligned to loaded OHLCV candles) + Divergence Regime
  const {
    corrValue,
    corrLabel,
    oiChangePct,
    abnormalOiSpike,
    divergence,
  } = useMemo(() => {
    const activeFund = fundingSnapshots.find((f) => f.symbol === symbol);
    const activeFundingBps = Number(activeFund?.funding_rate ?? 0) * 10_000;

    if (oiHistory.length < 4) {
      return {
        corrValue: 0,
        corrLabel: "Price/OI r",
        oiChangePct: 0,
        abnormalOiSpike: false,
        divergence: classifyOiPriceDivergence({
          priceDeltaPct: 0,
          oiDeltaPct: 0,
          fundingBps: activeFundingBps,
        }),
      };
    }

    const ois = oiHistory.map((p) => p.oiUsd);
    const vols = oiHistory.map((p) => p.volUsd);
    const first = ois[0];
    const last = ois[ois.length - 1];
    const chg = first > 0 ? ((last - first) / first) * 100 : 0;

    let maxStep = 0;
    for (let i = 1; i < ois.length; i++) {
      if (ois[i - 1] > 0) {
        maxStep = Math.max(maxStep, Math.abs((ois[i] - ois[i - 1]) / ois[i - 1]) * 100);
      }
    }

    const aligned = computeAlignedPriceOiCorrelation(candles, oiHistory);
    const hasPriceAlign = aligned.alignedCount >= 4;
    const corr = hasPriceAlign
      ? aligned.r
      : computePearsonCorrelation(ois, vols);
    const div = classifyOiPriceDivergence({
      priceDeltaPct: aligned.priceDeltaPct,
      oiDeltaPct: chg,
      fundingBps: activeFundingBps,
    });

    return {
      corrValue: corr,
      corrLabel: hasPriceAlign ? "Fiyat/OI r" : "OI/Hacim r",
      oiChangePct: Number(chg.toFixed(2)),
      abnormalOiSpike: maxStep >= 1.8 || Math.abs(chg) >= 3.0,
      divergence: div,
    };
  }, [oiHistory, candles, fundingSnapshots, symbol]);

  const maxAbsFunding = Math.max(
    0.0001,
    ...fundingHistory.map((f) => Math.abs(f.rate))
  );
  const oiMin = oiHistory.length > 0 ? Math.min(...oiHistory.map((o) => o.oiUsd)) : 0;
  const oiMax = oiHistory.length > 0 ? Math.max(...oiHistory.map((o) => o.oiUsd)) : 1;
  const oiSpan = Math.max(1, oiMax - oiMin);

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-zinc-100 uppercase">
              <Compass className="h-4 w-4 text-sky-400" />
              Funding &amp; Open Interest Analitiği ({activeCfg.label})
            </h3>
            <DataProvenanceBadge
              kind="real_market"
              sourceLabel={oiStatus === "live" ? "OKX / Binance Swap" : "Funding Senk"}
              disconnected={oiStatus === "unavailable" && fundingHistory.length === 0}
            />
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                divergence.tone === "emerald"
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  : divergence.tone === "rose"
                  ? "border-rose-500/40 bg-rose-950/40 text-rose-300"
                  : divergence.tone === "amber"
                  ? "border-amber-500/40 bg-amber-950/40 text-amber-300"
                  : divergence.tone === "sky"
                  ? "border-sky-500/40 bg-sky-950/40 text-sky-300"
                  : "border-zinc-700 bg-zinc-900 text-zinc-300"
              }`}
            >
              {divergence.label}
            </span>
            {abnormalOiSpike && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-950/50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                ANORMAL OI HAREKETİ
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Tarihsel funding oranları, gerçek Open Interest eğilimi, OI/Hacim korelasyonu ve 3 parite baskı karşılaştırması.
          </p>
        </div>

        <button
          type="button"
          disabled={fetching}
          onClick={() => fetchAllRealAnalytics(symbol)}
          aria-label="Funding ve OI geçmişini yenile"
          className="inline-flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Dual Historical Charts: Funding Rate History + Open Interest History */}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {/* 1. Historical Funding Rate Bar Chart */}
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-zinc-300">
              TARİHSEL FUNDING ORANI (Son {fundingHistory.length} dönem)
            </span>
            <span className="text-zinc-500">8s Oran (%)</span>
          </div>

          {fundingHistory.length === 0 ? (
            <div className="flex h-[115px] items-center justify-center text-xs text-zinc-500">
              Gerçek tarihsel funding verisi bekleniyor...
            </div>
          ) : (
            <svg viewBox="0 0 280 110" className="h-[115px] w-full">
              <line x1="0" y1="55" x2="280" y2="55" stroke="#27272a" strokeDasharray="3 3" />
              {fundingHistory.map((pt, idx) => {
                const slot = 280 / fundingHistory.length;
                const barW = Math.max(4, slot - 3);
                const x = idx * slot + 1.5;
                const normH = (Math.abs(pt.rate) / maxAbsFunding) * 44;
                const y = pt.rate >= 0 ? 55 - normH : 55;
                return (
                  <g key={pt.tsMs}>
                    <title>
                      {new Date(pt.tsMs).toLocaleString("tr-TR")}: {(pt.rate * 100).toFixed(4)}%
                    </title>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={Math.max(2, normH)}
                      rx={1.5}
                      fill={pt.rate >= 0 ? "#fb7185" : "#34d399"}
                      fillOpacity={0.85}
                    />
                  </g>
                );
              })}
              <text x="4" y="12" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                +{(maxAbsFunding * 100).toFixed(3)}% (Long Öder)
              </text>
              <text x="4" y="106" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                -{(maxAbsFunding * 100).toFixed(3)}% (Short Öder)
              </text>
            </svg>
          )}
        </div>

        {/* 2. Historical Open Interest Line + Correlation Readout */}
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums">
            <span className="font-bold text-zinc-300">
              OPEN INTEREST EĞİLİMİ (5dk)
            </span>
            <span className="text-sky-300">
              {corrLabel}={corrValue.toFixed(2)} · Δ{oiChangePct >= 0 ? "+" : ""}
              {oiChangePct}%
            </span>
          </div>

          {oiHistory.length < 2 ? (
            <div className="flex h-[115px] items-center justify-center text-xs text-zinc-500">
              Gerçek Open Interest geçmişi yükleniyor...
            </div>
          ) : (
            <svg viewBox="0 0 280 110" className="h-[115px] w-full">
              <defs>
                <linearGradient id="oiAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {(() => {
                const pts = oiHistory.map((p, i) => {
                  const x = 6 + (i / Math.max(1, oiHistory.length - 1)) * 268;
                  const y = 96 - ((p.oiUsd - oiMin) / oiSpan) * 76;
                  return { x, y, ...p };
                });
                const line = pts
                  .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(" ");
                const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} 98 L ${pts[0].x.toFixed(1)} 98 Z`;
                return (
                  <>
                    <path d={area} fill="url(#oiAreaGrad)" />
                    <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2" />
                    <text x="6" y="14" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                      Max {formatCompactUsd(oiMax)}
                    </text>
                    <text x="274" y="14" textAnchor="end" fill="#e2e8f0" fontSize="8" fontFamily="monospace">
                      Son {formatCompactUsd(oiHistory[oiHistory.length - 1].oiUsd)}
                    </text>
                  </>
                );
              })()}
            </svg>
          )}
        </div>
      </div>

      {/* FAZ 2.4 + FAZ 7: Price vs Open Interest Correlation & Divergence Overlay Chart (Crosshair-Synced) */}
      <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold text-zinc-300 uppercase">
            Fiyat / Open Interest Korelasyon &amp; Ayrışma Grafiği (Normalize Δ%)
          </span>
          <ChartLegend
            items={[
              { label: "Fiyat Δ%", color: "#f59e0b" },
              { label: "Open Interest Δ%", color: "#38bdf8" },
              { label: `${corrLabel}`, color: "#a78bfa", value: corrValue.toFixed(2) },
            ]}
          />
        </div>

        {(() => {
          if (oiHistory.length < 3 || candles.length < 3) {
            return (
              <ChartStatePanel
                variant={oiStatus === "loading" ? "loading" : "empty"}
                heightClass="min-h-[96px]"
                title="Fiyat / Open Interest hizalama serisi hazırlanıyor"
                description="Gerçek mumlar ve 5dk Open Interest serisi hizalandığında normalleştirilmiş korelasyon eğrisi görünür."
              />
            );
          }

          const baseOi = oiHistory[0].oiUsd || 1;
          const aligned = oiHistory.map((pt) => {
            let best = candles[0];
            let bestDiff = Math.abs(candles[0].ts - pt.tsMs);
            for (let i = 1; i < candles.length; i++) {
              const diff = Math.abs(candles[i].ts - pt.tsMs);
              if (diff < bestDiff) {
                best = candles[i];
                bestDiff = diff;
              }
            }
            return {
              tsMs: pt.tsMs,
              oiUsd: pt.oiUsd,
              price: best.close,
            };
          });
          const basePrice = aligned[0]?.price || 1;
          const series = aligned.map((a) => ({
            tsMs: a.tsMs,
            pricePct: ((a.price - basePrice) / basePrice) * 100,
            oiPct: ((a.oiUsd - baseOi) / baseOi) * 100,
            price: a.price,
            oiUsd: a.oiUsd,
          }));
          const maxAbs = Math.max(
            0.15,
            ...series.flatMap((s) => [Math.abs(s.pricePct), Math.abs(s.oiPct)])
          );
          const toX = (i: number) => 8 + (i / Math.max(1, series.length - 1)) * 644;
          const toY = (pct: number) => 55 - (pct / maxAbs) * 44;

          const priceLine = series
            .map((s, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(s.pricePct).toFixed(1)}`)
            .join(" ");
          const oiLine = series
            .map((s, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(s.oiPct).toFixed(1)}`)
            .join(" ");

          // Synchronized index from chart crosshair OR local mouse hover
          let syncedIdx: number | null = hoverCorrIdx;
          if (syncedIdx === null && crosshairTimeSec !== null) {
            const targetMs = crosshairTimeSec * 1000;
            let bIdx = 0;
            let bDiff = Math.abs(series[0].tsMs - targetMs);
            for (let i = 1; i < series.length; i++) {
              const d = Math.abs(series[i].tsMs - targetMs);
              if (d < bDiff) {
                bDiff = d;
                bIdx = i;
              }
            }
            if (bDiff <= 20 * 60_000) syncedIdx = bIdx;
          }

          const activePt = syncedIdx !== null ? series[syncedIdx] : null;
          return (
            <div className="space-y-1.5">
              {activePt && (
                <UnifiedChartTooltip
                  title={`${new Date(activePt.tsMs).toLocaleTimeString("tr-TR")} · ${activeCfg.label}`}
                  provenance="GERÇEK PİYASA"
                  rows={[
                    {
                      label: "Fiyat Değişimi",
                      value: `${activePt.pricePct >= 0 ? "+" : ""}${activePt.pricePct.toFixed(2)}% ($${activePt.price.toFixed(symbol === "SOLUSDT" ? 3 : 2)})`,
                      color: "#fbbf24",
                    },
                    {
                      label: "Open Interest Değişimi",
                      value: `${activePt.oiPct >= 0 ? "+" : ""}${activePt.oiPct.toFixed(2)}% (${formatCompactUsd(activePt.oiUsd)})`,
                      color: "#38bdf8",
                    },
                    {
                      label: "Rejim / Ayrışma",
                      value: divergence.label,
                      color: "#c084fc",
                    },
                  ]}
                />
              )}
              <svg
                viewBox="0 0 660 110"
                className="h-[108px] w-full select-none"
                onMouseLeave={() => setHoverCorrIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverCorrIdx(Math.round(frac * (series.length - 1)));
                }}
              >
                <line x1="8" y1="55" x2="652" y2="55" stroke="#27272a" strokeDasharray="3 4" />
                <path d={priceLine} fill="none" stroke="#f59e0b" strokeWidth="2" />
                <path d={oiLine} fill="none" stroke="#38bdf8" strokeWidth="2" />
                {syncedIdx !== null && (
                  <>
                    <line
                      x1={toX(syncedIdx)}
                      y1="8"
                      x2={toX(syncedIdx)}
                      y2="102"
                      stroke="#94a3b8"
                      strokeDasharray="2 3"
                    />
                    <circle
                      cx={toX(syncedIdx)}
                      cy={toY(series[syncedIdx].pricePct)}
                      r="3.5"
                      fill="#f59e0b"
                    />
                    <circle
                      cx={toX(syncedIdx)}
                      cy={toY(series[syncedIdx].oiPct)}
                      r="3.5"
                      fill="#38bdf8"
                    />
                  </>
                )}
                <text x="10" y="14" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                  +{maxAbs.toFixed(2)}%
                </text>
                <text x="10" y="104" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                  -{maxAbs.toFixed(2)}%
                </text>
              </svg>
            </div>
          );
        })()}
      </div>

      {/* 3-Symbol Comparative Long/Short Pressure Matrix */}
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {comparativeRows.map((row) => {
          const isSelected = row.symbol === symbol;
          return (
            <div
              key={row.symbol}
              className={`rounded-lg border p-2.5 font-mono text-[11px] tabular-nums ${
                isSelected
                  ? "border-sky-500/50 bg-sky-950/15"
                  : "border-zinc-800/80 bg-zinc-950/75"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-black" style={{ color: row.color }}>
                  {row.label}
                </span>
                <span className="text-[10px] text-zinc-400">{row.regime}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px]">
                <span className={row.fundingBps >= 0 ? "text-rose-300" : "text-emerald-300"}>
                  Funding {row.fundingBps >= 0 ? "+" : ""}
                  {row.fundingBps.toFixed(2)} bps
                </span>
                <span className="text-zinc-200">
                  OI {row.oiUsd > 0 ? formatCompactUsd(row.oiUsd) : "—"}
                </span>
              </div>
              {/* Long vs Short Pressure Bar */}
              <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${row.longBiasPct}%` }}
                />
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${100 - row.longBiasPct}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[9px] text-zinc-500">
                <span>Long Baskısı %{row.longBiasPct}</span>
                <span>Yıllık {row.annualizedPct >= 0 ? "+" : ""}{row.annualizedPct.toFixed(1)}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const FundingOIMatrix = React.memo(FundingOIMatrixInner);
