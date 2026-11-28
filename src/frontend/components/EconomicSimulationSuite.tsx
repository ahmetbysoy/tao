import React, { useMemo, useState } from "react";
import { ArrowRight, Clock, Coins, GitCompare } from "lucide-react";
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
import { hapticShort } from "../utils/haptics";

interface EconomicSimulationSuiteProps {
  traders: TraderRow[];
  debts: DebtRow[];
  events: EventRow[];
  snapshots: EquitySnapshotRow[];
  openPnlByTrader: Record<string, number>;
  tefeciProfit: number;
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
export const EconomicSimulationSuite: React.FC<EconomicSimulationSuiteProps> = ({
  traders,
  debts,
  events,
  snapshots,
  openPnlByTrader,
  tefeciProfit,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);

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
                <span className="text-zinc-500">
                  {new Date(activeEvent.created_at).toLocaleTimeString("tr-TR")}
                </span>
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
    </section>
  );
};
