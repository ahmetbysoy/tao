import React, { useMemo, useState } from "react";
import { ArrowRight, Clock, Coins, GitCompare, TrendingUp } from "lucide-react";
import {
  DebtRow,
  EquitySnapshotRow,
  EventRow,
  TraderRow,
} from "../utils/supabase";
import {
  computeCapitalFlows,
  filterEconomicTimelineEvents,
} from "../utils/quantAnalytics";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { ChartLegend, UnifiedChartTooltip } from "./ChartPrimitives";
import { hapticShort } from "../utils/haptics";

interface EconomicSimulationSuiteProps {
  traders: TraderRow[];
  debts: DebtRow[];
  events: EventRow[];
  snapshots: EquitySnapshotRow[];
  openPnlByTrader: Record<string, number>;
  tefeciProfit: number;
  onFocusTimestamp?: (timeSec: number) => void;
  crosshairTimeSec?: number | null;
}

const FLOW_COLORS: Record<string, string> = {
  selo: "#fb7185",
  mehmet: "#fbbf24",
  nuri: "#38bdf8",
  kemal: "#34d399",
  sevil: "#a78bfa",
};

/**
 * FAZ 4.2 + 4.3: Economic Simulation Capital Flow & Event Impact Timeline.
 * - Visualizes Tefeci Kasa <-> Trader capital flows (Issued Debt, Repaid, Interest Attribution)
 * - Connects economic events to Equity Snapshots with Before vs After Event Impact Comparison
 */
const EconomicSimulationSuiteInner: React.FC<EconomicSimulationSuiteProps> = ({
  traders,
  debts,
  events,
  snapshots,
  openPnlByTrader,
  tefeciProfit,
  onFocusTimestamp,
  crosshairTimeSec = null,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [hoverSnapIdx, setHoverSnapIdx] = useState<number | null>(null);

  const flowSummary = useMemo(
    () => computeCapitalFlows({ traders, debts, openPnlByTrader }),
    [traders, debts, openPnlByTrader]
  );

  const econEvents = useMemo(
    () => filterEconomicTimelineEvents(events),
    [events]
  );

  const orderedSnapshots = useMemo(
    () => [...snapshots].sort((a, b) => a.ts_ms - b.ts_ms),
    [snapshots]
  );

  const activeEvent =
    econEvents.find((e) => e.id === selectedEventId) ?? econEvents[0] ?? null;

  // Before vs After snapshot impact around the selected economic event
  const beforeAfter = useMemo(() => {
    if (!activeEvent || orderedSnapshots.length < 2) return null;
    const evMs = Date.parse(activeEvent.created_at);
    if (!Number.isFinite(evMs)) return null;

    let before = orderedSnapshots[0];
    let after = orderedSnapshots[orderedSnapshots.length - 1];
    for (const s of orderedSnapshots) {
      if (s.ts_ms <= evMs) before = s;
      if (s.ts_ms >= evMs) {
        after = s;
        break;
      }
    }
    return {
      before,
      after,
      deltaTefeci: Number(after.tefeci_profit) - Number(before.tefeci_profit),
      deltaEquity:
        Number(after.total_trader_equity) - Number(before.total_trader_equity),
      deltaDebt: Number(after.total_debt_owed) - Number(before.total_debt_owed),
    };
  }, [activeEvent, orderedSnapshots]);

  const maxFlow = Math.max(
    100,
    ...flowSummary.flows.map((f) =>
      Math.max(f.issuedPrincipal, f.repaidTotal, f.outstandingDebt)
    )
  );

  // FAZ 4.1 + 4.2: Historical Tefeci Vault Growth & Total Debt Evolution Curve
  const vaultSeries = useMemo(() => {
    const pts = orderedSnapshots.slice(-60).map((s) => ({
      ts: s.ts_ms,
      tefeci: Number(s.tefeci_profit ?? 0),
      debt: Number(s.total_debt_owed ?? 0),
      equity: Number(s.total_trader_equity ?? 0),
    }));
    const liveTotalEq = traders.reduce(
      (s, t) => s + Number(t.balance ?? 0) + (openPnlByTrader[t.id] ?? 0),
      0
    );
    pts.push({
      ts: Date.now(),
      tefeci: tefeciProfit,
      debt: flowSummary.totalOutstanding,
      equity: liveTotalEq,
    });
    if (pts.length === 1) {
      pts.unshift({ ...pts[0], ts: pts[0].ts - 5000 });
    }
    const maxVal = Math.max(
      100,
      ...pts.map((p) => Math.max(p.tefeci, p.debt))
    );
    return { pts, maxVal };
  }, [orderedSnapshots, tefeciProfit, flowSummary.totalOutstanding, traders, openPnlByTrader]);

  // Per-trader compound interest evolution summary
  const debtEvolutionRows = useMemo(() => {
    return traders.map((tr) => {
      const trDebts = debts.filter((d) => d.trader_id === tr.id);
      const initialSum = trDebts.reduce(
        (s, d) => s + Number(d.initial_principal ?? d.principal ?? 0),
        0
      );
      const currentSum = trDebts.reduce((s, d) => s + Number(d.principal ?? 0), 0);
      const repaidSum = trDebts.reduce((s, d) => s + Number(d.total_repaid ?? 0), 0);
      const interestAdded = Math.max(0, currentSum - initialSum);
      const growthPct = initialSum > 0 ? (interestAdded / initialSum) * 100 : 0;
      const activeOwed = trDebts
        .filter((d) => d.status === "aktif" || d.status === "gecikti")
        .reduce(
          (s, d) => s + Math.max(0, Number(d.principal) - Number(d.total_repaid ?? 0)),
          0
        );
      return {
        id: tr.id,
        nickname: tr.nickname,
        initialSum,
        interestAdded,
        growthPct,
        repaidSum,
        activeOwed,
      };
    });
  }, [traders, debts]);

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-[#080b11] p-3.5 shadow-xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-zinc-100 uppercase sm:text-base">
              <Coins className="h-4 w-4 text-amber-400" />
              Ekonomik Simülasyon · Sermaye Akışı &amp; Olay Zaman Çizelgesi
            </h2>
            <DataProvenanceBadge kind="simulation" sourceLabel="Tefeci Ekonomisi" />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Tefeci kasası ile 5 trader arasındaki sermaye akışı, faiz geliri dağılımı ve olay öncesi/sonrası etki analizi.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px] tabular-nums">
          <span className="rounded-md border border-amber-500/35 bg-amber-950/25 px-2 py-1 text-amber-300">
            Verilen: <strong>${flowSummary.totalIssued.toFixed(0)}</strong>
          </span>
          <span className="rounded-md border border-emerald-500/35 bg-emerald-950/25 px-2 py-1 text-emerald-300">
            Tahsil: <strong>${flowSummary.totalRepaid.toFixed(0)}</strong>
          </span>
          <span className="rounded-md border border-rose-500/35 bg-rose-950/25 px-2 py-1 text-rose-300">
            Açık Borç: <strong>${flowSummary.totalOutstanding.toFixed(0)}</strong>
          </span>
        </div>
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-12">
        {/* 4.2 Capital Flow Sankey-Style Diagram & Interest Attribution */}
        <div className="space-y-2.5 lg:col-span-6">
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-3">
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-zinc-400 uppercase">
              <span>TEFECİ KASA (${tefeciProfit.toFixed(0)}) ↔ TRADER SERMAYE AKIŞI</span>
              <span>Faiz Kaynağı</span>
            </div>

            <div className="space-y-2.5">
              {flowSummary.flows.map((f) => {
                const issuedW = Math.max(4, Math.round((f.issuedPrincipal / maxFlow) * 100));
                const repaidW = Math.max(0, Math.round((f.repaidTotal / maxFlow) * 100));
                const interestShare =
                  flowSummary.totalInterestIncome > 0
                    ? Math.round(
                        (f.estimatedInterestIncome / flowSummary.totalInterestIncome) * 100
                      )
                    : 0;
                const color = FLOW_COLORS[f.traderId] ?? "#94a3b8";

                return (
                  <div key={f.traderId} className="space-y-1 font-mono text-[11px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="font-bold" style={{ color }}>
                        {f.nickname}
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        Borç/Özsermaye: <strong className="text-zinc-200">{f.debtToEquityRatio.toFixed(2)}x</strong> · Faiz Payı %{interestShare}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[9px] text-amber-300/85">
                          <span>Kasa → Trader</span>
                          <span>${f.issuedPrincipal.toFixed(0)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                          <div
                            className="h-full bg-amber-500/80"
                            style={{ width: `${issuedW}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] text-emerald-300/85">
                          <span>Tahsilat → Kasa</span>
                          <span>${f.repaidTotal.toFixed(0)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                          <div
                            className="h-full bg-emerald-500/80"
                            style={{ width: `${repaidW}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4.3 Economic Simulation Timeline & Before/After Comparison */}
        <div className="space-y-2.5 lg:col-span-6">
          {/* Before vs After Impact Card */}
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono text-xs tabular-nums">
            <div className="flex items-center justify-between text-[10px] font-bold text-zinc-300 uppercase">
              <span className="inline-flex items-center gap-1.5">
                <GitCompare className="h-3.5 w-3.5 text-sky-400" />
                Olay Öncesi / Sonrası Ekonomik Etki
              </span>
              {activeEvent && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">
                    {new Date(activeEvent.created_at).toLocaleTimeString("tr-TR")}
                  </span>
                  {onFocusTimestamp && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticShort();
                        const ts = Date.parse(activeEvent.created_at);
                        if (Number.isFinite(ts)) {
                          onFocusTimestamp(Math.floor(ts / 1000));
                        }
                      }}
                      className="cursor-pointer rounded border border-sky-500/45 bg-sky-950/40 px-2 py-0.5 text-[9px] font-bold text-sky-300 hover:bg-sky-900/50"
                    >
                      Grafikte Gör
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeEvent && beforeAfter ? (
              <div className="mt-2 space-y-2">
                <div className="rounded bg-black/60 px-2.5 py-1.5 text-[11px] text-zinc-200">
                  <span className="mr-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                    {activeEvent.type}
                  </span>
                  {activeEvent.message}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                  <div className="rounded border border-zinc-800 bg-black/60 p-1.5">
                    <div className="text-zinc-500">Tefeci Kârı Δ</div>
                    <div
                      className={`font-black ${
                        beforeAfter.deltaTefeci >= 0 ? "text-amber-300" : "text-rose-300"
                      }`}
                    >
                      {beforeAfter.deltaTefeci >= 0 ? "+" : ""}$
                      {beforeAfter.deltaTefeci.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded border border-zinc-800 bg-black/60 p-1.5">
                    <div className="text-zinc-500">Mahalle Equity Δ</div>
                    <div
                      className={`font-black ${
                        beforeAfter.deltaEquity >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {beforeAfter.deltaEquity >= 0 ? "+" : ""}$
                      {beforeAfter.deltaEquity.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded border border-zinc-800 bg-black/60 p-1.5">
                    <div className="text-zinc-500">Toplam Borç Δ</div>
                    <div className="font-black text-sky-300">
                      {beforeAfter.deltaDebt >= 0 ? "+" : ""}$
                      {beforeAfter.deltaDebt.toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-[11px] text-zinc-500">
                Karşılaştırma için en az 2 equity snapshot ve bir ekonomik olay gerekiyor.
              </div>
            )}
          </div>

          {/* Clickable Timeline List */}
          <div className="max-h-[190px] space-y-1 overflow-y-auto rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2 font-mono text-[10px]">
            {econEvents.length === 0 ? (
              <div className="py-6 text-center text-zinc-500">
                Ekonomik zaman çizelgesinde henüz olay yok.
              </div>
            ) : (
              econEvents.slice(0, 12).map((ev) => {
                const selected = activeEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      hapticShort();
                      setSelectedEventId(ev.id);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition ${
                      selected
                        ? "border-sky-500/50 bg-sky-950/30 text-white"
                        : "border-transparent bg-black/40 text-zinc-400 hover:bg-zinc-900"
                    }`}
                  >
                    <div className="min-w-0 flex-1 truncate">
                      <span className="mr-1.5 font-bold text-amber-300">{ev.type}</span>
                      <span>{ev.message}</span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[9px] text-zinc-500">
                      <Clock className="h-2.5 w-2.5" />
                      {new Date(ev.created_at).toLocaleTimeString("tr-TR")}
                      <ArrowRight className="h-2.5 w-2.5" />
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Historical Tefeci Vault Growth vs Total Debt Evolution Chart */}
      <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-bold text-zinc-300 uppercase">
            <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
            Tefeci Kasası Büyümesi vs Toplam Borç Evrimi
          </span>
          <ChartLegend
            items={[
              { label: "Tefeci Kârı", color: "#f59e0b" },
              { label: "Açık Borç", color: "#fb7185" },
            ]}
          />
        </div>

        {(() => {
          const { pts, maxVal } = vaultSeries;
          let syncedIdx: number | null = hoverSnapIdx;
          if (syncedIdx === null && crosshairTimeSec !== null && pts.length > 1) {
            const targetMs = crosshairTimeSec * 1000;
            let bIdx = 0;
            let bDiff = Math.abs(pts[0].ts - targetMs);
            for (let i = 1; i < pts.length; i++) {
              const d = Math.abs(pts[i].ts - targetMs);
              if (d < bDiff) {
                bDiff = d;
                bIdx = i;
              }
            }
            if (bDiff <= 60 * 60_000) syncedIdx = bIdx;
          }
          const activeIdx = syncedIdx ?? pts.length - 1;
          const activePt = pts[activeIdx];
          const toX = (i: number) => 8 + (i / Math.max(1, pts.length - 1)) * 664;
          const toY = (v: number) => 108 - (v / maxVal) * 94;
          const tefeciPath = pts
            .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(p.tefeci).toFixed(1)}`)
            .join(" ");
          const debtPath = pts
            .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(p.debt).toFixed(1)}`)
            .join(" ");
          const hx = toX(activeIdx);

          return (
            <div className="space-y-1.5">
              {syncedIdx !== null && activePt && (
                <UnifiedChartTooltip
                  title={new Date(activePt.ts).toLocaleString("tr-TR")}
                  provenance="SİMÜLASYON"
                  rows={[
                    { label: "Tefeci Kârı", value: `$${activePt.tefeci.toFixed(1)}`, color: "#fbbf24" },
                    { label: "Toplam Açık Borç", value: `$${activePt.debt.toFixed(1)}`, color: "#fb7185" },
                    { label: "Toplam Trader Özkaynağı", value: `$${activePt.equity.toFixed(0)}`, color: "#34d399" },
                  ]}
                />
              )}
              <svg
                viewBox="0 0 680 120"
                className="h-[120px] w-full select-none"
                onMouseLeave={() => setHoverSnapIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverSnapIdx(Math.round(frac * (pts.length - 1)));
                }}
              >
                {[0.25, 0.5, 0.75].map((f) => (
                  <line
                    key={f}
                    x1={8}
                    y1={12 + f * 96}
                    x2={672}
                    y2={12 + f * 96}
                    stroke="#18181b"
                    strokeDasharray="3 4"
                  />
                ))}
                <path d={debtPath} fill="none" stroke="#fb7185" strokeWidth="2" />
                <path d={tefeciPath} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
                {syncedIdx !== null && (
                  <line x1={hx} y1={10} x2={hx} y2={110} stroke="#94a3b8" strokeDasharray="2 3" />
                )}
                <circle cx={hx} cy={toY(activePt.tefeci)} r="3.5" fill="#f59e0b" />
                <circle cx={hx} cy={toY(activePt.debt)} r="3.5" fill="#fb7185" />
              </svg>
            </div>
          );
        })()}
      </div>

      {/* FAZ 4.2: Inter-Trader Economic Share & Relative Capital Shifts */}
      <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-3 font-mono text-[11px] tabular-nums">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <span className="font-bold text-zinc-300 uppercase">
            Trader&apos;lar Arası Ekonomik Hareketler · Göreli Sermaye Payı &amp; Net Kayan Değer
          </span>
          <span className="text-zinc-500">Başlangıç $1,000 referansına göre sermaye transferi</span>
        </div>
        {(() => {
          const rows = traders.map((t) => {
            const eq = Math.max(0, Number(t.balance) + (openPnlByTrader[t.id] ?? 0));
            const debtOwed = debts
              .filter((d) => d.trader_id === t.id && (d.status === "aktif" || d.status === "gecikti"))
              .reduce((s, d) => s + Number(d.principal ?? 0), 0);
            const netWorth = eq - debtOwed;
            const deltaFromStart = netWorth - 1000;
            return { id: t.id, nickname: t.nickname, eq, debtOwed, netWorth, deltaFromStart };
          });
          const totalEq = Math.max(1, rows.reduce((s, r) => s + r.eq, 0));
          const sorted = [...rows].sort((a, b) => b.netWorth - a.netWorth);
          return (
            <div className="space-y-2">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-900">
                {sorted.map((r) => (
                  <div
                    key={r.id}
                    title={`${r.nickname}: %${((r.eq / totalEq) * 100).toFixed(1)} pay`}
                    style={{
                      width: `${Math.max(3, (r.eq / totalEq) * 100)}%`,
                      backgroundColor: FLOW_COLORS[r.id] ?? "#94a3b8",
                    }}
                  />
                ))}
              </div>
              <div className="grid gap-1.5 sm:grid-cols-5">
                {sorted.map((r) => (
                  <div
                    key={r.id}
                    className="rounded border border-zinc-800/80 bg-black/50 px-2 py-1.5 text-[10px]"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="truncate font-bold"
                        style={{ color: FLOW_COLORS[r.id] ?? "#e4e4e7" }}
                      >
                        {r.nickname.split(" ")[0]}
                      </span>
                      <span className="text-zinc-400">
                        %{((r.eq / totalEq) * 100).toFixed(0)}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 font-black ${
                        r.deltaFromStart >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {r.deltaFromStart >= 0 ? "+" : ""}${r.deltaFromStart.toFixed(0)} net
                    </div>
                    <div className="text-[9px] text-zinc-500">
                      Net Değer ${r.netWorth.toFixed(0)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Debt Evolution & Compounding Table */}
      <div tabIndex={0} role="group" aria-label="Simülasyon tablosu (yatay kaydırılabilir)" className="mt-3 overflow-x-auto rounded-lg border border-zinc-800/80">
        <table className="w-full min-w-[540px] border-collapse text-left font-mono text-[11px] tabular-nums">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-950 text-[10px] text-zinc-400 uppercase">
              <th className="px-2.5 py-1.5">Trader</th>
              <th className="px-2 py-1.5 text-right">İlk Anapara</th>
              <th className="px-2 py-1.5 text-right">Biriken Faiz</th>
              <th className="px-2 py-1.5 text-right">Faiz Büyüme</th>
              <th className="px-2 py-1.5 text-right">Tahsil Edilen</th>
              <th className="px-2.5 py-1.5 text-right">Aktif Kalan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70 bg-[#080b11]">
            {debtEvolutionRows.map((r) => (
              <tr key={r.id} className="hover:bg-zinc-900/40">
                <td className="px-2.5 py-1.5 font-bold" style={{ color: FLOW_COLORS[r.id] ?? "#e4e4e7" }}>
                  {r.nickname}
                </td>
                <td className="px-2 py-1.5 text-right text-zinc-300">${r.initialSum.toFixed(0)}</td>
                <td className="px-2 py-1.5 text-right text-amber-300">+${r.interestAdded.toFixed(1)}</td>
                <td className="px-2 py-1.5 text-right text-rose-300">+%{r.growthPct.toFixed(1)}</td>
                <td className="px-2 py-1.5 text-right text-emerald-300">${r.repaidSum.toFixed(0)}</td>
                <td className="px-2.5 py-1.5 text-right font-bold text-white">${r.activeOwed.toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const EconomicSimulationSuite = React.memo(EconomicSimulationSuiteInner);
