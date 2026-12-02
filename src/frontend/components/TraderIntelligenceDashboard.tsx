import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Crown,
  Gauge,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { PositionRow, TraderRow } from "../utils/supabase";
import {
  analyzeTradeDecisions,
  computeTraderIntelligence,
} from "../utils/quantAnalytics";
import { isTraderInFearVisualState } from "../utils/avatars";
import { TraderVoiceId } from "../utils/tts";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { ReplaySymbol } from "../utils/candleReplay";
import { hapticShort } from "../utils/haptics";
import { CharacterAvatar } from "./CharacterAvatar";

interface TraderIntelligenceDashboardProps {
  traders: TraderRow[];
  positions: PositionRow[];
  livePrices: Record<string, number>;
  onInspectTrade?: (symbol: ReplaySymbol, timeSec: number) => void;
}

type IntelSubTab = "performance" | "risk" | "trades";

const TRADER_COLORS: Record<string, string> = {
  selo: "#fb7185",
  mehmet: "#fbbf24",
  nuri: "#38bdf8",
  kemal: "#34d399",
  sevil: "#a78bfa",
};

function formatDuration(sec: number): string {
  if (sec <= 0) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}dk ${s}s`;
}

const PODIUM_STYLES = [
  "border-amber-400/65 bg-gradient-to-b from-amber-950/45 to-zinc-950 text-amber-200",
  "border-zinc-400/50 bg-gradient-to-b from-zinc-800/45 to-zinc-950 text-zinc-200",
  "border-orange-500/50 bg-gradient-to-b from-orange-950/40 to-zinc-950 text-orange-200",
];

const TraderIntelligenceDashboardInner: React.FC<TraderIntelligenceDashboardProps> = ({
  traders,
  positions,
  livePrices,
  onInspectTrade,
}) => {
  const [subTab, setSubTab] = useState<IntelSubTab>("performance");
  const [selectedTraderId, setSelectedTraderId] = useState<string>("ALL");

  const metrics = useMemo(
    () =>
      computeTraderIntelligence({ traders, positions, livePrices }).sort(
        (a, b) => b.totalEquity - a.totalEquity
      ),
    [traders, positions, livePrices]
  );

  const visibleMetrics = useMemo(
    () =>
      selectedTraderId === "ALL"
        ? metrics
        : metrics.filter((m) => m.traderId === selectedTraderId),
    [metrics, selectedTraderId]
  );

  const traderById = useMemo(
    () => new Map(traders.map((t) => [t.id, t])),
    [traders]
  );

  const closedTrades = useMemo(
    () =>
      positions
        .filter(
          (p) =>
            p.status !== "open" &&
            (selectedTraderId === "ALL" || p.trader_id === selectedTraderId)
        )
        .sort((a, b) => Number(b.closed_at_ms ?? 0) - Number(a.closed_at_ms ?? 0))
        .slice(0, 30),
    [positions, selectedTraderId]
  );

  const decisionMatrix = useMemo(
    () =>
      analyzeTradeDecisions(
        selectedTraderId === "ALL"
          ? positions
          : positions.filter((p) => p.trader_id === selectedTraderId)
      ),
    [positions, selectedTraderId]
  );

  const portfolioRisk = useMemo(() => {
    if (metrics.length === 0) return 0;
    return Math.round(
      metrics.reduce((s, m) => s + m.riskScore, 0) / metrics.length
    );
  }, [metrics]);

  const pnlHistogram = useMemo(() => {
    const bins = [
      { label: "<-$100", min: -Infinity, max: -100, count: 0, tone: "loss" },
      { label: "-$100..-25", min: -100, max: -25, count: 0, tone: "loss" },
      { label: "-$25..0", min: -25, max: 0, count: 0, tone: "loss" },
      { label: "0..+$25", min: 0, max: 25, count: 0, tone: "win" },
      { label: "+$25..100", min: 25, max: 100, count: 0, tone: "win" },
      { label: ">+$100", min: 100, max: Infinity, count: 0, tone: "win" },
    ];
    closedTrades.forEach((t) => {
      const pnl = Number(t.pnl ?? 0);
      const bin = bins.find((b) => pnl >= b.min && pnl < b.max) ?? bins[bins.length - 1];
      bin.count += 1;
    });
    const maxCount = Math.max(1, ...bins.map((b) => b.count));
    return { bins, maxCount };
  }, [closedTrades]);

  const curveBounds = useMemo(() => {
    const allEq = metrics.flatMap((m) => m.equityCurve.map((pt) => pt.equity));
    const minEq = Math.min(800, ...(allEq.length ? allEq : [800]));
    const maxEq = Math.max(1200, ...(allEq.length ? allEq : [1200]));
    return { minEq, maxEq, span: Math.max(100, maxEq - minEq) };
  }, [metrics]);

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11]/95 p-3.5 shadow-xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-zinc-800/80 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-zinc-100 uppercase sm:text-base">
              <BarChart3 className="h-4 w-4 text-sky-400" />
              Trader Intelligence Workbench
            </h2>
            <DataProvenanceBadge kind="simulation" sourceLabel="5 Bot" />
            <DataProvenanceBadge kind="computed" sourceLabel="Drawdown & Risk" />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Karşılaştırmalı performans, Max Drawdown, Risk/Getiri, stres senaryoları ve işlem dağılımı.
          </p>
        </div>

        <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 font-mono text-[11px]">
          {(
            [
              ["performance", "Performans"],
              ["risk", "Risk Analitiği"],
              ["trades", "İşlem Analizi"],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                hapticShort();
                setSubTab(id);
              }}
              className={`min-h-[34px] cursor-pointer rounded-md px-2.5 font-bold transition ${
                subTab === id
                  ? "bg-sky-500/20 text-sky-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Trader Scope Filter Bar */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
        <span className="text-zinc-500 uppercase">Filtre:</span>
        <button
          type="button"
          onClick={() => {
            hapticShort();
            setSelectedTraderId("ALL");
          }}
          className={`min-h-[28px] cursor-pointer rounded-md border px-2 font-bold transition ${
            selectedTraderId === "ALL"
              ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
              : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Tüm 5 Bot
        </button>
        {metrics.map((m) => {
          const active = selectedTraderId === m.traderId;
          return (
            <button
              key={m.traderId}
              type="button"
              onClick={() => {
                hapticShort();
                setSelectedTraderId(active ? "ALL" : m.traderId);
              }}
              className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2 font-bold transition ${
                active
                  ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                  : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: TRADER_COLORS[m.traderId] ?? "#94a3b8" }}
              />
              {m.nickname.split(" ")[0]}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 3.1: COMPARATIVE PERFORMANCE & TOP-3 MAHALLE PODIUM */}
      {subTab === "performance" && (
        <div className="mt-3 space-y-4">
          {/* FAZ B2: Top-3 Mahalle Podium Strip */}
          {metrics.length >= 3 && (
            <div className="grid gap-2.5 sm:grid-cols-3">
              {metrics.slice(0, 3).map((m, idx) => {
                const trObj = traderById.get(m.traderId as TraderVoiceId);
                return (
                  <div
                    key={m.traderId}
                    className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 ${PODIUM_STYLES[idx]}`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CharacterAvatar
                        traderId={m.traderId}
                        alt={m.nickname}
                        fear={isTraderInFearVisualState(trObj)}
                        sizeClass="h-11 w-11"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 font-mono text-[10px] font-black uppercase">
                          {idx === 0 && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                          #{idx + 1} MAHALLE LİDERİ
                        </div>
                        <div className="truncate font-display text-sm font-black text-white">
                          {m.nickname}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400">
                          Win %{m.winRatePct.toFixed(0)} · PF {m.profitFactor.toFixed(2)}x
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-black text-white">
                        ${m.totalEquity.toFixed(0)}
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          m.roiPct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {m.roiPct >= 0 ? "+" : ""}
                        {m.roiPct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Comparative Equity Curves SVG */}
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <span className="inline-flex items-center gap-1 font-bold text-zinc-300">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                KARŞILAŞTIRMALI ÖZKAYNAK EĞRİLERİ (Başlangıç = $1,000)
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {metrics.map((m) => (
                  <span key={m.traderId} className="inline-flex items-center gap-1 text-zinc-300">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: TRADER_COLORS[m.traderId] ?? "#94a3b8" }}
                    />
                    {m.nickname.split(" ")[0]}
                  </span>
                ))}
              </div>
            </div>

            <svg viewBox="0 0 680 155" className="h-[155px] w-full">
              {(() => {
                const baseY =
                  140 - ((1000 - curveBounds.minEq) / curveBounds.span) * 124;
                return (
                  <>
                    <line
                      x1="36"
                      y1={baseY}
                      x2="670"
                      y2={baseY}
                      stroke="#334155"
                      strokeDasharray="4 4"
                    />
                    <text
                      x="4"
                      y={baseY + 3}
                      fill="#64748b"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      $1k
                    </text>
                  </>
                );
              })()}

              {metrics.map((m) => {
                const pts = m.equityCurve;
                if (pts.length === 0) return null;
                const d = pts
                  .map((pt, idx) => {
                    const x = 38 + (idx / Math.max(1, pts.length - 1)) * 628;
                    const y =
                      140 -
                      ((pt.equity - curveBounds.minEq) / curveBounds.span) * 124;
                    return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(" ");
                const dimmed =
                  selectedTraderId !== "ALL" && selectedTraderId !== m.traderId;
                return (
                  <path
                    key={m.traderId}
                    d={d}
                    fill="none"
                    stroke={TRADER_COLORS[m.traderId] ?? "#94a3b8"}
                    strokeWidth={dimmed ? "1.2" : "2.4"}
                    strokeOpacity={dimmed ? 0.22 : 1}
                  />
                );
              })}
            </svg>
          </div>

          {/* Full Institutional Performance Ranking Table */}
          <div
            tabIndex={0}
            role="group"
            aria-label="Trader tablosu (yatay kaydırılabilir)"
            className="overflow-x-auto rounded-lg border border-zinc-800/80"
          >
            <table className="w-full min-w-[740px] border-collapse text-left font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950 text-[10px] text-zinc-400 uppercase">
                  <th className="px-3 py-2"># Trader</th>
                  <th className="px-2 py-2 text-right">Özkaynak</th>
                  <th className="px-2 py-2 text-right">ROI %</th>
                  <th className="px-2 py-2 text-right">Gerç. PnL</th>
                  <th className="px-2 py-2 text-right">Açık PnL</th>
                  <th className="px-2 py-2 text-right">Win %</th>
                  <th className="px-2 py-2 text-right">Max DD</th>
                  <th className="px-2 py-2 text-right">Risk/Getiri (PF)</th>
                  <th className="px-2 py-2 text-right">Ort. Süre</th>
                  <th className="px-2 py-2 text-right">Liq</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 bg-[#080b11]">
                {metrics.map((m, idx) => {
                  const trObj = traderById.get(m.traderId as TraderVoiceId);
                  const fear = isTraderInFearVisualState(trObj);
                  return (
                    <tr key={m.traderId} className="hover:bg-zinc-900/50">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="w-4 text-[10px] font-bold text-zinc-500">
                            {idx + 1}
                          </span>
                          <CharacterAvatar
                            traderId={m.traderId}
                            alt={m.nickname}
                            fear={fear}
                            sizeClass="h-7 w-7"
                            roundedClass="rounded-full"
                          />
                          <div>
                            <div className="font-bold text-zinc-100">{m.nickname}</div>
                            <div className="text-[9px] text-zinc-500">{m.archetype}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-bold text-white">
                        ${m.totalEquity.toFixed(1)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right font-bold ${
                          m.roiPct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {m.roiPct >= 0 ? "+" : ""}
                        {m.roiPct.toFixed(1)}%
                      </td>
                      <td
                        className={`px-2 py-2 text-right ${
                          m.realizedPnl >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {m.realizedPnl >= 0 ? "+" : ""}${m.realizedPnl.toFixed(1)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right ${
                          m.unrealizedPnl >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {m.unrealizedPnl >= 0 ? "+" : ""}${m.unrealizedPnl.toFixed(1)}
                      </td>
                      <td className="px-2 py-2 text-right text-zinc-200">
                        %{m.winRatePct.toFixed(0)} ({m.winCount}/{m.winCount + m.lossCount})
                      </td>
                      <td className="px-2 py-2 text-right text-amber-300">
                        -%{m.maxDrawdownPct.toFixed(1)}
                      </td>
                      <td className="px-2 py-2 text-right text-sky-300">
                        {m.profitFactor.toFixed(2)}x
                      </td>
                      <td className="px-2 py-2 text-right text-zinc-400">
                        {formatDuration(m.avgDurationSec)}
                      </td>
                      <td className="px-2 py-2 text-right font-bold text-rose-400">
                        {m.liquidationCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3.2: RISK ANALYTICS */}
      {subTab === "risk" && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800/90 bg-zinc-950/80 p-3 font-mono text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`h-4 w-4 ${
                  portfolioRisk >= 65
                    ? "text-rose-400"
                    : portfolioRisk >= 40
                    ? "text-amber-400"
                    : "text-emerald-400"
                }`}
              />
              <span className="font-bold text-zinc-200">
                PORTFÖY TOPLAM RİSK SKORU:
              </span>
              <span className="text-base font-black text-white">
                {portfolioRisk}/100
              </span>
            </div>
            <span className="text-[11px] text-zinc-400">
              Aşağıdaki stres testi, ters piyasa hareketinde izole teminat bazlı tahmini kaybı gösterir.
            </span>
          </div>

          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {visibleMetrics.map((m) => (
              <div
                key={m.traderId}
                className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono text-xs tabular-nums"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CharacterAvatar
                      traderId={m.traderId}
                      alt={m.nickname}
                      fear={isTraderInFearVisualState(
                        traderById.get(m.traderId as TraderVoiceId)
                      )}
                      sizeClass="h-8 w-8"
                      roundedClass="rounded-full"
                    />
                    <div>
                      <div className="font-bold text-white">{m.nickname}</div>
                      <div className="text-[10px] text-zinc-500">
                        Kaldıraç {m.avgLeverage}x · Marjin %{m.marginUtilizationPct}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-black ${
                      m.riskScore >= 65
                        ? "border-rose-500/50 bg-rose-950/40 text-rose-300"
                        : m.riskScore >= 40
                        ? "border-amber-500/50 bg-amber-950/40 text-amber-300"
                        : "border-emerald-500/50 bg-emerald-950/40 text-emerald-300"
                    }`}
                  >
                    RİSK {m.riskScore}
                  </span>
                </div>

                <div className="mt-2.5 space-y-1.5 text-[10px]">
                  <div className="flex justify-between text-zinc-400">
                    <span>Marjin Kullanımı</span>
                    <span className="text-zinc-200">
                      ${m.lockedMargin.toFixed(0)} (%{m.marginUtilizationPct})
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.min(100, m.marginUtilizationPct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Gauge className="h-3 w-3" /> En Yakın Likidasyon:
                    </span>
                    <span
                      className={
                        m.nearestLiqDistancePct !== null && m.nearestLiqDistancePct <= 3
                          ? "font-bold text-rose-400"
                          : "text-zinc-200"
                      }
                    >
                      {m.nearestLiqDistancePct !== null
                        ? `%${m.nearestLiqDistancePct.toFixed(2)}`
                        : "Açık Pozisyon Yok"}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-zinc-800/80 pt-2 text-center text-[10px]">
                  <div className="rounded bg-black/60 p-1">
                    <div className="text-zinc-500">-%2 Ters</div>
                    <div className="font-bold text-amber-300">
                      ${m.adverseMoveImpact.pct2.toFixed(0)}
                    </div>
                  </div>
                  <div className="rounded bg-black/60 p-1">
                    <div className="text-zinc-500">-%5 Ters</div>
                    <div className="font-bold text-orange-300">
                      ${m.adverseMoveImpact.pct5.toFixed(0)}
                    </div>
                  </div>
                  <div className="rounded bg-black/60 p-1">
                    <div className="text-zinc-500">-%10 Ters</div>
                    <div className="font-bold text-rose-400">
                      ${m.adverseMoveImpact.pct10.toFixed(0)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3.3: TRADE FORENSICS */}
      {subTab === "trades" && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono">
              <div className="mb-2 text-[10px] font-bold text-zinc-300 uppercase">
                İşlem Bazında PnL Dağılım Histogramı ({closedTrades.length} işlem)
              </div>
              <div className="flex h-[110px] items-end gap-2">
                {pnlHistogram.bins.map((b) => {
                  const pct = Math.max(
                    6,
                    Math.round((b.count / pnlHistogram.maxCount) * 100)
                  );
                  return (
                    <div
                      key={b.label}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[9px] text-zinc-400">{b.count}</span>
                      <div
                        className={`w-full rounded-t ${
                          b.tone === "win" ? "bg-emerald-500/80" : "bg-rose-500/80"
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                      <span className="text-[8px] text-zinc-500">{b.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono">
              <div className="mb-2 text-[10px] font-bold text-zinc-300 uppercase">
                Trader Bazında İşlem Yoğunluğu
              </div>
              <div className="space-y-2">
                {visibleMetrics.map((m) => {
                  const maxC = Math.max(
                    1,
                    ...metrics.map((x) => x.winCount + x.lossCount)
                  );
                  const total = m.winCount + m.lossCount;
                  const pct = Math.round((total / maxC) * 100);
                  return (
                    <div key={m.traderId} className="space-y-0.5 text-[10px]">
                      <div className="flex justify-between text-zinc-300">
                        <span>{m.nickname}</span>
                        <span>
                          {total} işlem ({m.winCount}W / {m.lossCount}L)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, pct)}%`,
                            backgroundColor: TRADER_COLORS[m.traderId] ?? "#38bdf8",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono text-[11px] tabular-nums">
            <div className="mb-2 flex items-center justify-between text-[10px] font-bold text-zinc-300 uppercase">
              <span>İşlem Kararları vs Piyasa Koşulları Performansı</span>
              <span className="text-zinc-500">Tetikleyici Bazlı Win % &amp; Net PnL</span>
            </div>
            {decisionMatrix.length === 0 ? (
              <div className="py-2 text-xs text-zinc-500">
                Karar kırılımı için kapanan işlem verisi bekleniyor.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {decisionMatrix.map((d) => (
                  <div
                    key={d.key}
                    className="rounded-md border border-zinc-800 bg-black/55 p-2"
                  >
                    <div className="truncate font-bold text-zinc-200">{d.label}</div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-zinc-400">
                      <span>{d.count} işlem</span>
                      <span>Win %{d.winRatePct.toFixed(0)}</span>
                    </div>
                    <div
                      className={`mt-1 text-xs font-black ${
                        d.totalPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {d.totalPnl >= 0 ? "+" : ""}${d.totalPnl.toFixed(1)}{" "}
                      <span className="text-[9px] font-normal text-zinc-500">
                        (ort {d.avgPnl >= 0 ? "+" : ""}${d.avgPnl.toFixed(1)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            tabIndex={0}
            role="group"
            aria-label="Trader tablosu (yatay kaydırılabilir)"
            className="overflow-x-auto rounded-lg border border-zinc-800/80"
          >
            <table className="w-full min-w-[680px] border-collapse text-left font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950 text-[10px] text-zinc-400 uppercase">
                  <th className="px-2.5 py-2">Trader</th>
                  <th className="px-2 py-2">Parite</th>
                  <th className="px-2 py-2 text-right">Giriş → Çıkış</th>
                  <th className="px-2 py-2 text-right">Net PnL</th>
                  <th className="px-2 py-2">Karar / Piyasa Koşulu</th>
                  <th className="px-2 py-2 text-right">Grafik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 bg-[#080b11]">
                {closedTrades.slice(0, 12).map((t) => {
                  const pnl = Number(t.pnl ?? 0);
                  const tr = traderById.get(t.trader_id);
                  const sym = (["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(t.symbol)
                    ? t.symbol
                    : "BTCUSDT") as ReplaySymbol;
                  return (
                    <tr key={t.id} className="hover:bg-zinc-900/50">
                      <td className="px-2.5 py-1.5 font-bold text-zinc-200">
                        {tr?.nickname ?? t.trader_id}
                      </td>
                      <td className="px-2 py-1.5">
                        <span
                          className={
                            t.side === "LONG" ? "text-emerald-400" : "text-rose-400"
                          }
                        >
                          {t.symbol.replace("USDT", "")} {t.side} {t.leverage}x
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right text-zinc-300">
                        ${Number(t.entry_price).toFixed(2)} → $
                        {Number(t.exit_price ?? t.entry_price).toFixed(2)}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right font-bold ${
                          pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}
                      </td>
                      <td className="max-w-[220px] truncate px-2 py-1.5 text-[10px] text-zinc-400">
                        {t.reason_entry || t.log_reason || "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {onInspectTrade && t.closed_at_ms && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticShort();
                              onInspectTrade(sym, Math.floor(Number(t.closed_at_ms) / 1000));
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-sky-500/40 bg-sky-950/40 px-2 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-sky-900/50"
                          >
                            <Activity className="h-3 w-3" /> İncele
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {closedTrades.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-zinc-500">
                      Henüz kapanan simülasyon işlemi yok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

export const TraderIntelligenceDashboard = React.memo(TraderIntelligenceDashboardInner);
