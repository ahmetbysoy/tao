import React from "react";
import { DebtEndurancePanel } from "../state/lazyPanels";
import { DebtLedger } from "../state/lazyPanels";
import { DebtRow } from "../utils/supabase";
import { EconomicSimulationSuite } from "../state/lazyPanels";
import { EquitySnapshotRow } from "../utils/supabase";
import { EventRow } from "../utils/supabase";
import { FitilStats } from "../utils/fitilScoring";
import { LazyPanelFallback } from "../state/lazyPanels";
import { LedgerEntry } from "../components/DebtLedger";
import { NavTab } from "../components/BottomNav";
import { PatronCareerPanel } from "../state/lazyPanels";
import { PatronCareerState } from "../utils/patronCareer";
import { PlayerSeatState } from "../utils/playerSeat";
import { ReplaySymbol } from "../utils/candleReplay";
import { RoomHeaderBanner } from "../components/RoomHeaderBanner";
import { Suspense } from "react";
import { ToastItem } from "../state/types";
import { TraderRow } from "../utils/supabase";
import { WeeklyLeagueBoard } from "../state/lazyPanels";
import { getPlayerAvatarSrc } from "../utils/playerSeat";
import { hapticShort } from "../utils/haptics";
import { playClick } from "../utils/sfx";
import { PatronRank } from "../utils/patronCareer";

/**
 * D2.1 — ODA 04 — TEFECİ MASASI & SENETLER
 *
 * App.tsx'ten taşınan oda modülü. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (oda App'i import etmez).
 */
export interface RoomBorcDefteriProps {
  activeTab: NavTab;
  addToast: (title: string, message: string, tone?: ToastItem["tone"]) => void;
  closedLedger: LedgerEntry[];
  crosshairTimeSec: number | null;
  darkPatternDesk: React.JSX.Element;
  debtNetworkGraphSection: React.JSX.Element;
  debtRows: DebtRow[];
  events: EventRow[];
  fitilStats: FitilStats;
  /** C3.2 — tefeci sermaye getirisi (yüzde) ve sermaye; lig skoruna girer. */
  tefeciRoe: number;
  tefeciCapital: number;
  handleExportLedgerJson: (rows: LedgerEntry[]) => void;
  handleExportLedgerMd: (rows: LedgerEntry[]) => void;
  handleFocusChartTimestamp: (timeSec: number, targetSymbol?: ReplaySymbol) => void;
  livePrices: Record<string, number>;
  openPnlByTrader: Record<string, number>;
  overdueCount: number;
  patronCareer: PatronCareerState;
  patronRank: PatronRank;
  playerSeat: PlayerSeatState;
  playerSeatTotals: { openPnl: number; lockedMargin: number; totalEquity: number; };
  setVaultDrawer: React.Dispatch<React.SetStateAction<"wanted" | "career" | "ledger">>;
  snapshots: EquitySnapshotRow[];
  tefeciProfit: number;
  totalCollected: number;
  totalOwed: number;
  traders: TraderRow[];
  vaultDrawer: "wanted" | "career" | "ledger";
  wantedLedgerSection: React.JSX.Element;
}

export default function RoomBorcDefteri(props: RoomBorcDefteriProps) {
  const {
  activeTab,
  addToast,
  closedLedger,
  crosshairTimeSec,
  darkPatternDesk,
  debtNetworkGraphSection,
  debtRows,
  events,
  fitilStats,
  tefeciRoe,
  tefeciCapital,
  handleExportLedgerJson,
  handleExportLedgerMd,
  handleFocusChartTimestamp,
  livePrices,
  openPnlByTrader,
  overdueCount,
  patronCareer,
  patronRank,
  playerSeat,
  playerSeatTotals,
  setVaultDrawer,
  snapshots,
  tefeciProfit,
  totalCollected,
  totalOwed,
  traders,
  vaultDrawer,
  wantedLedgerSection
  } = props;

  return (
    <>
      <RoomHeaderBanner
        room="debts"
        metrics={[
          { label: "Rütbe", value: patronRank.title, tone: "gold" },
          {
            label: "Gecikmiş",
            value: `${overdueCount} Senet`,
            tone: overdueCount > 0 ? "danger" : "positive",
          },
          {
            label: "Kasa Kârı",
            value: `$${Math.round(tefeciProfit).toLocaleString("en-US")}`,
            tone: "positive",
          },
        ]}
      />

      {/* TODO-VIS-005: Crimson Vault KPI Ribbon + 3-Drawer Vault Selector */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-rose-500/25 bg-[#0f0609]/95 px-3 py-2 font-mono">
            <div className="text-[10px] tracking-wider text-zinc-500 uppercase">Toplam Alacak</div>
            <div className="mt-0.5 text-sm font-black text-rose-300 tabular-nums sm:text-base">
              ${Math.round(totalOwed).toLocaleString("en-US")}
            </div>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-[#0f0a06]/95 px-3 py-2 font-mono">
            <div className="text-[10px] tracking-wider text-zinc-500 uppercase">Tahsil Edilen</div>
            <div className="mt-0.5 text-sm font-black text-amber-300 tabular-nums sm:text-base">
              ${Math.round(totalCollected).toLocaleString("en-US")}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-[#060f0b]/95 px-3 py-2 font-mono">
            <div className="text-[10px] tracking-wider text-zinc-500 uppercase">Kasa Kârı</div>
            <div className="mt-0.5 text-sm font-black text-emerald-300 tabular-nums sm:text-base">
              ${Math.round(tefeciProfit).toLocaleString("en-US")}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-[#09090d]/95 px-3 py-2 font-mono">
            <div className="text-[10px] tracking-wider text-zinc-500 uppercase">Arşiv İşlem</div>
            <div className="mt-0.5 text-sm font-black text-zinc-100 tabular-nums sm:text-base">
              {closedLedger.length} Kayıt
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Tefeci kasası çekmeceleri"
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-rose-500/30 bg-[#0d0609]/95 p-1.5 font-mono text-xs"
        >
          {(
            [
              {
                id: "wanted" as const,
                shortLabel: "Arananlar",
                label: "1. Arananlar & Borç Ağı",
                badge: `${overdueCount}`,
              },
              {
                id: "career" as const,
                shortLabel: "Kariyer",
                label: "2. Patron Kariyeri & Lig",
                badge: patronRank.title,
              },
              {
                id: "ledger" as const,
                shortLabel: "Defter",
                label: "3. İntikam Defteri & Analiz",
                badge: `${closedLedger.length}`,
              },
            ] as const
          ).map((drawer) => {
            const active = vaultDrawer === drawer.id;
            return (
              <button
                key={drawer.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  hapticShort();
                  playClick();
                  setVaultDrawer(drawer.id);
                }}
                className={`inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition sm:gap-2 sm:px-3 sm:text-xs ${
                  active
                    ? "border border-rose-500/50 bg-rose-500/18 text-rose-100 shadow-inner"
                    : "border border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-100"
                }`}
              >
                <span className="sm:hidden">{drawer.shortLabel}</span>
                <span className="hidden sm:inline">{drawer.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active
                      ? "bg-rose-500/25 text-rose-200"
                      : "bg-zinc-900 text-zinc-500"
                  }`}
                >
                  {drawer.badge}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* DRAWER 1: Arananlar, Borç Ağı & Karanlık Senet Masası */}
      {vaultDrawer === "wanted" && (
        <div className="space-y-4">
          {wantedLedgerSection}
          {debtNetworkGraphSection}
          {darkPatternDesk}
        </div>
      )}

      {/* DRAWER 2: Patron Kariyeri, Haftalık Lig & Borç Dayanımı */}
      {vaultDrawer === "career" && (
        <div className="space-y-4">
          <Suspense fallback={<LazyPanelFallback variant="debts" label="Patron kariyeri & lig yükleniyor..." />}>
            <PatronCareerPanel
              career={patronCareer}
              nickname={playerSeat.nickname}
              avatarSrc={getPlayerAvatarSrc(playerSeat.avatarId)}
              tefeciProfit={tefeciProfit}
              fitilPoints={fitilStats.points}
              fitilWins={fitilStats.wins}
              fitilLosses={fitilStats.losses}
              fitilBestStreak={fitilStats.bestStreak}
              playerSeatEquity={playerSeatTotals.totalEquity}
              playerSeatPnl={playerSeat.realizedPnl + playerSeatTotals.openPnl}
              btcPrice={livePrices.BTCUSDT ?? 0}
              onNotify={(title, msg, tone) => addToast(title, msg, tone ?? "gold")}
            />

            <WeeklyLeagueBoard
              nickname={playerSeat.nickname}
              avatarId={playerSeat.avatarId}
              career={patronCareer}
              seatEquity={playerSeatTotals.totalEquity}
              seatRealizedPnl={playerSeat.realizedPnl + playerSeatTotals.openPnl}
              fitilPoints={fitilStats.points}
              fitilBestStreak={fitilStats.bestStreak}
              tefeciRoe={tefeciRoe}
              tefeciCapital={tefeciCapital}
              onNotify={(title, msg, tone) => addToast(title, msg, tone ?? "gold")}
            />

            <DebtEndurancePanel
              debts={debtRows}
              traders={traders}
              openPnlByTrader={openPnlByTrader}
            />
          </Suspense>
        </div>
      )}

      {/* DRAWER 3: Sayfalı İntikam Defteri (20 Satır/Sayfa) + Ekonomik Simülasyon */}
      {vaultDrawer === "ledger" && (
        <div className="space-y-4">
          <Suspense fallback={<LazyPanelFallback variant="debts" label="İntikam Defteri yükleniyor..." />}>
            <DebtLedger
              entries={closedLedger}
              onExportJson={handleExportLedgerJson}
              onExportMarkdown={handleExportLedgerMd}
            />
          </Suspense>

          <Suspense fallback={<LazyPanelFallback variant="debts" label="Ekonomik simülasyon yükleniyor..." />}>
            <EconomicSimulationSuite
              traders={traders}
              debts={debtRows}
              events={events}
              snapshots={snapshots}
              openPnlByTrader={openPnlByTrader}
              tefeciProfit={tefeciProfit}
              onFocusTimestamp={(sec) => handleFocusChartTimestamp(sec)}
              crosshairTimeSec={crosshairTimeSec}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}
