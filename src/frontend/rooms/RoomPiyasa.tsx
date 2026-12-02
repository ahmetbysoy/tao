import React, { Suspense } from "react";
import { ArrowRight, Flame, Radio, ScrollText, Users } from "lucide-react";
import { NavTab } from "../components/BottomNav";
import { DataProvenanceBadge } from "../components/DataProvenanceBadge";
import { LedgerEntry } from "../components/DebtLedger";
import { GameTooltip } from "../components/GameTooltip";
import { KpiBar } from "../components/KpiBar";
import { OpenPosition } from "../components/LivePnL";
import { RoomHeaderBanner } from "../components/RoomHeaderBanner";
import { PriceTick } from "../components/TerminalHeader";
import { HistoricalCandle, ReplayInterval, ReplaySymbol } from "../utils/candleReplay";
import { FitilStats } from "../utils/fitilScoring";
import { LiveLiquidationItem } from "../utils/liquidation";
import { PatronRank } from "../utils/patronCareer";
import { PlayerSeatState } from "../utils/playerSeat";
import { EquitySnapshotRow, EventRow, MarketFundingRow } from "../utils/supabase";
import {
  FundingOIMatrix,
  LazyPanelFallback,
  LiquidationHeatmap,
  LiquidationRadarVisualizer,
  LiveCandlestickBoard,
  LiveEquityChart,
  MarketLiquidationMap,
  NotificationFeed,
  OrderbookDepthVisualizer,
} from "../state/lazyPanels";
import { LiqStats, LiveEquityPoint, PlayerSeatTotals } from "../state/types";

/**
 * D2.1 — ODA 01: PİYASA (Institutional Quant Trading Terminal).
 *
 * App.tsx'ten taşınan ilk oda. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (tek yönlü bağımlılık,
 * oda App'i import etmiyor).
 */
export interface RoomPiyasaProps {
  activeCandles: HistoricalCandle[];
  activeInterval: ReplayInterval;
  activeSymbol: ReplaySymbol;
  activeTab: NavTab;
  binanceConnected: boolean;
  chartSplitMode: "65" | "75" | "100";
  clockNowMs: number;
  closedLedger: LedgerEntry[];
  crosshairTimeSec: number | null;
  events: EventRow[];
  fitilStats: FitilStats;
  focusedTimeSec: number | null;
  fundingSnapshots: MarketFundingRow[];
  handleFocusChartTimestamp: (timeSec: number, targetSymbol?: ReplaySymbol) => void;
  hapticShort: () => boolean;
  liqPanelTab: "market" | "sim";
  liqStats: LiqStats;
  liquidationBanner: React.JSX.Element;
  liquidations: LiveLiquidationItem[];
  liveEquityPoint: LiveEquityPoint;
  livePnlSection: React.JSX.Element;
  livePrices: Record<string, number>;
  marketSubTab: "flow" | "positions" | "radar";
  navigateToRoom: (tab: NavTab) => void;
  onlineCount: number;
  onOpenAdaptationLog: () => void;
  /** FAZ C2.1: Tefeci Masası (sermaye/itibar maliyetli komutlar). */
  onOpenTefeciMasasi: () => void;
  openPositions: OpenPosition[];
  overdueCount: number;
  patronRank: PatronRank;
  playClick: () => void;
  playerSeat: PlayerSeatState;
  playerSeatTotals: PlayerSeatTotals;
  setActiveCandles: React.Dispatch<React.SetStateAction<HistoricalCandle[]>>;
  setActiveInterval: React.Dispatch<React.SetStateAction<ReplayInterval>>;
  setActiveSymbol: React.Dispatch<React.SetStateAction<ReplaySymbol>>;
  setChartSplitMode: React.Dispatch<React.SetStateAction<"65" | "75" | "100">>;
  setCrosshairTimeSec: React.Dispatch<React.SetStateAction<number | null>>;
  setLiqPanelTab: React.Dispatch<React.SetStateAction<"market" | "sim">>;
  setMarketSubTab: React.Dispatch<React.SetStateAction<"flow" | "positions" | "radar">>;
  setTelemetryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  snapshots: EquitySnapshotRow[];
  supabaseConnected: boolean;
  tefeciProfit: number;
  telemetryOpen: boolean;
  ticks: Record<string, PriceTick>;
  totalCollected: number;
  totalLiquidations: number;
  totalOwed: number;
  totalUnrealizedPnl: number;
  workerHealthy: boolean | null;
  wsMsgsPerSec: number;
}

export default function RoomPiyasa(props: RoomPiyasaProps) {
  const {
  activeCandles,
  activeInterval,
  activeSymbol,
  activeTab,
  binanceConnected,
  chartSplitMode,
  clockNowMs,
  closedLedger,
  crosshairTimeSec,
  events,
  fitilStats,
  focusedTimeSec,
  fundingSnapshots,
  handleFocusChartTimestamp,
  hapticShort,
  liqPanelTab,
  liqStats,
  liquidationBanner,
  liquidations,
  liveEquityPoint,
  livePnlSection,
  livePrices,
  marketSubTab,
  navigateToRoom,
  onlineCount,
  onOpenAdaptationLog,
  onOpenTefeciMasasi,
  openPositions,
  overdueCount,
  patronRank,
  playClick,
  playerSeat,
  playerSeatTotals,
  setActiveCandles,
  setActiveInterval,
  setActiveSymbol,
  setChartSplitMode,
  setCrosshairTimeSec,
  setLiqPanelTab,
  setMarketSubTab,
  setTelemetryOpen,
  snapshots,
  supabaseConnected,
  tefeciProfit,
  telemetryOpen,
  ticks,
  totalCollected,
  totalLiquidations,
  totalOwed,
  totalUnrealizedPnl,
  workerHealthy,
  wsMsgsPerSec
  } = props;

  return (
    <>
      <RoomHeaderBanner
        room="market"
        metrics={[
          {
            label: "Parite",
            value: `${activeSymbol.replace("USDT", "")} · ${activeInterval}`,
          },
          {
            label: "Açık Poz",
            value: String(openPositions.length),
            tone: openPositions.length > 0 ? "positive" : "default",
          },
          {
            label: "Anlık PnL",
            value: `${totalUnrealizedPnl >= 0 ? "+" : ""}$${totalUnrealizedPnl.toFixed(0)}`,
            tone: totalUnrealizedPnl >= 0 ? "positive" : "danger",
          },
        ]}
      />

      {/* TODO-VIS-006: Compact Master Terminal Command Bar (single slim strip on mobile, sticky desktop toolbar) */}
      <section className="rounded-xl border border-zinc-800/95 bg-[#070a10]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md sm:px-3 sm:py-2 lg:sticky lg:top-[64px] lg:z-20">
        <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto sm:flex-wrap">
          {/* Fast Symbol Switcher with Live Tick Prices + Shared Timeframe Selector */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {(["BTCUSDT", "ETHUSDT", "SOLUSDT"] as ReplaySymbol[]).map((sym) => {
              const tk = ticks[sym];
              const px = tk?.price ?? 0;
              const up = tk ? tk.price >= tk.prevPrice : true;
              const selected = activeSymbol === sym;
              const dec = sym === "SOLUSDT" ? 3 : 2;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setActiveSymbol(sym);
                  }}
                  className={`inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 font-mono text-[11px] whitespace-nowrap tabular-nums transition sm:min-h-[34px] sm:gap-2 sm:px-2.5 sm:text-xs ${
                    selected
                      ? "border-sky-500/70 bg-sky-500/15 text-white"
                      : "border-zinc-800 bg-zinc-950/90 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  <span className="font-black">{sym.replace("USDT", "")}</span>
                  <span
                    className={`hidden text-[11px] font-bold sm:inline ${
                      px <= 0
                        ? "text-zinc-500"
                        : up
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {px > 0 ? `$${px.toFixed(dec)}` : "—"}
                  </span>
                </button>
              );
            })}

            <div className="mx-0.5 h-4 w-px shrink-0 bg-zinc-800" />

            {/* Shared Timeframe Selector (single source of truth for ODA 01) */}
            <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 sm:gap-1">
              {(["1m", "5m", "15m", "1h"] as ReplayInterval[]).map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setActiveInterval(iv);
                  }}
                  className={`min-h-[26px] cursor-pointer rounded-md px-1.5 font-mono text-[10px] font-bold transition sm:min-h-[28px] sm:px-2 sm:text-[11px] ${
                    activeInterval === iv
                      ? "bg-amber-500/20 text-amber-200"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {iv}
                </button>
              ))}
            </div>
          </div>

          {/* Live Feed Freshness, Layout Resizer & Data Source Inventory Toggle */}
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden md:inline-flex">
              <DataProvenanceBadge
                kind="real_market"
                sourceLabel="Binance Futures"
                freshnessLabel={
                  ticks[activeSymbol]?.updatedAtMs
                    ? (() => {
                        const age = Math.max(
                          0,
                          Math.round((clockNowMs - ticks[activeSymbol].updatedAtMs) / 1000)
                        );
                        return age <= 2 ? "Canlı" : `${age}s`;
                      })()
                    : undefined
                }
                disconnected={!binanceConnected}
              />
            </span>
            <span className="hidden lg:inline-flex">
              <DataProvenanceBadge
                kind="simulation"
                sourceLabel={`${openPositions.length} Açık Poz`}
              />
            </span>
            {crosshairTimeSec && (
              <span className="hidden rounded-md border border-sky-500/35 bg-sky-950/30 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300 tabular-nums md:inline-block">
                İmleç: {new Date(crosshairTimeSec * 1000).toLocaleTimeString("tr-TR")}
              </span>
            )}
            {/* Desktop Panel Layout Resizer (65/35 · 75/25 · 100% Odak) */}
            <div className="hidden items-center gap-0.5 rounded-md border border-zinc-800 bg-zinc-950 p-0.5 font-mono text-[9px] xl:inline-flex">
              {(
                [
                  { id: "65", label: "65/35" },
                  { id: "75", label: "75/25" },
                  { id: "100", label: "Odak" },
                ] as const
              ).map((m) => (
                <GameTooltip
                  key={m.id}
                  accent="sky"
                  content={`Grafik / Yan Panel oranı: ${m.label}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      hapticShort();
                      setChartSplitMode(m.id);
                    }}
                    className={`min-h-[24px] cursor-pointer rounded px-1.5 font-bold transition ${
                      chartSplitMode === m.id
                        ? "bg-sky-500/20 text-sky-200"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {m.label}
                  </button>
                </GameTooltip>
              ))}
            </div>
            <GameTooltip align="end" accent="sky" content="Canlı Veri Envanteri ve Kaynak Ayrımı">
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  setTelemetryOpen((o) => !o);
                }}
                aria-expanded={telemetryOpen}
                /* D5.2 (a11y): mobilde yazı `hidden sm:inline` ile gizleniyor →
                   butonun erişilebilir adı kalmıyordu (axe button-name). */
                aria-label="Veri Envanteri"
                className={`inline-flex min-h-[28px] shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-bold whitespace-nowrap transition ${
                  telemetryOpen
                    ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Radio className="h-3 w-3" />
                <span className="hidden sm:inline">Veri Envanteri</span>
              </button>
            </GameTooltip>
          </div>
        </div>

        {/* Live Data Source Inventory & Separation Inspector */}
        {telemetryOpen && (
          <div className="mt-2.5 grid gap-2 border-t border-zinc-800/80 pt-2.5 font-mono text-[10px] sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2">
              <div className="flex items-center justify-between font-bold text-emerald-300">
                <span>1. Binance Birleşik Akış</span>
                <span>
                  {binanceConnected ? `CANLI · ${wsMsgsPerSec}/sn` : "KOPUK"}
                </span>
              </div>
              <div className="mt-0.5 text-zinc-400">
                Tek WS: bookTicker + depth20 · {activeCandles.length} mum · GERÇEK PİYASA
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2">
              <div className="flex items-center justify-between font-bold text-emerald-300">
                <span>2. Likidasyon &amp; Defter</span>
                <span>{liqStats.eventCount} OLAY</span>
              </div>
              <div className="mt-0.5 text-zinc-400">
                !forceOrder@arr + depth20@500ms · GERÇEK PİYASA
              </div>
            </div>
            <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/15 p-2">
              <div className="flex items-center justify-between font-bold text-cyan-300">
                <span>3. Funding &amp; Open Interest</span>
                <span>{fundingSnapshots.length} PARİTE</span>
              </div>
              <div className="mt-0.5 text-zinc-400">
                OKX/Binance Swap + Fiyat/OI Korelasyon · QUANT ANALİTİK
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 p-2">
              <div className="flex items-center justify-between font-bold text-amber-300">
                <span>4. TAO Simülasyon Motoru</span>
                <span>
                  {supabaseConnected ? "DB OK" : "DB KOPUK"} ·{" "}
                  {workerHealthy === null ? "..." : workerHealthy ? "WKR OK" : "WKR BEKLE"}
                </span>
              </div>
              <div className="mt-0.5 text-zinc-400">
                5 Trader + Borç Defteri + Snapshot · SİMÜLASYON
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ROW 1 — ANALYTICAL CORE: Unified Quant Chart (deduplicated controls) + Tabbed Liquidation Rail */}
      <section className="grid gap-4 xl:grid-cols-12">
        <div
          className={`min-w-0 ${
            chartSplitMode === "100"
              ? "xl:col-span-12"
              : chartSplitMode === "75"
              ? "xl:col-span-9"
              : "xl:col-span-8"
          }`}
        >
          <Suspense fallback={<LazyPanelFallback variant="market" label="Canlı mum grafiği yükleniyor..." />}>
            <LiveCandlestickBoard
              symbol={activeSymbol}
              interval={activeInterval}
              onSymbolChange={setActiveSymbol}
              onIntervalChange={setActiveInterval}
              openPositions={openPositions}
              closedLedger={closedLedger}
              livePrices={livePrices}
              binanceConnected={binanceConnected}
              marketLiquidations={liquidations}
              fundingSnapshots={fundingSnapshots}
              focusedTimeSec={focusedTimeSec}
              onCrosshairTimeChange={setCrosshairTimeSec}
              onCandlesLoaded={setActiveCandles}
              hideExternalSelector
            />
          </Suspense>
        </div>
        <div
          className={`min-w-0 space-y-2.5 ${
            chartSplitMode === "100"
              ? "xl:col-span-12"
              : chartSplitMode === "75"
              ? "xl:col-span-3"
              : "xl:col-span-4"
          }`}
        >
          {chartSplitMode !== "100" && (
            <div className="flex items-center gap-1 rounded-xl border border-zinc-800/90 bg-[#080b11] p-1 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  setLiqPanelTab("market");
                }}
                className={`min-h-[30px] flex-1 cursor-pointer rounded-lg px-2.5 font-bold transition ${
                  liqPanelTab === "market"
                    ? "bg-sky-500/18 text-sky-200 ring-1 ring-sky-500/35"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                Piyasa Likidasyon
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  setLiqPanelTab("sim");
                }}
                className={`min-h-[30px] flex-1 cursor-pointer rounded-lg px-2.5 font-bold transition ${
                  liqPanelTab === "sim"
                    ? "bg-amber-500/18 text-amber-200 ring-1 ring-amber-500/35"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                Sim Duvarları ({openPositions.filter((p) => p.symbol === activeSymbol).length})
              </button>
            </div>
          )}
          <Suspense fallback={<LazyPanelFallback variant="market" label="Likidasyon Haritası yükleniyor..." />}>
            {chartSplitMode === "100" ? (
              <div className="grid gap-4 xl:grid-cols-2">
                <MarketLiquidationMap
                  symbol={activeSymbol}
                  items={liquidations}
                  livePrices={livePrices}
                  binanceConnected={binanceConnected}
                  onFocusTimestamp={(sec: number) => handleFocusChartTimestamp(sec)}
                />
                <LiquidationHeatmap
                  symbol={activeSymbol}
                  openPositions={openPositions}
                  livePrices={livePrices}
                />
              </div>
            ) : liqPanelTab === "market" ? (
              <MarketLiquidationMap
                symbol={activeSymbol}
                items={liquidations}
                livePrices={livePrices}
                binanceConnected={binanceConnected}
                onFocusTimestamp={(sec: number) => handleFocusChartTimestamp(sec)}
              />
            ) : (
              <LiquidationHeatmap
                symbol={activeSymbol}
                openPositions={openPositions}
                livePrices={livePrices}
              />
            )}
          </Suspense>
        </div>
      </section>

      {/* TODO-VIS-006: Modular 3-Tab Market Intelligence Deck (eliminates 4,300px/9,100px vertical sprawl) */}
      <section className="space-y-4">
        <div
          role="tablist"
          aria-label="Piyasa alt panelleri"
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-zinc-800/90 bg-[#080b11]/95 p-1.5 font-mono text-xs"
        >
          {(
            [
              {
                id: "flow" as const,
                shortLabel: "Emir Akışı",
                label: "Emir Akışı & Fonlama",
                badge: `${fundingSnapshots.length}`,
              },
              {
                id: "positions" as const,
                shortLabel: "Pozisyonlar",
                label: "Açık Pozisyon & Özsermaye",
                badge: `${openPositions.length}`,
              },
              {
                id: "radar" as const,
                shortLabel: "Radar",
                label: "Likidasyon Radarı",
                badge: `${liqStats.eventCount}`,
              },
            ] as const
          ).map((sub) => {
            const active = marketSubTab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  hapticShort();
                  playClick();
                  setMarketSubTab(sub.id);
                }}
                className={`inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition sm:gap-2 sm:px-3 sm:text-xs ${
                  active
                    ? "border border-sky-500/45 bg-sky-500/15 text-sky-100 shadow-inner"
                    : "border border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-100"
                }`}
              >
                <span className="sm:hidden">{sub.shortLabel}</span>
                <span className="hidden sm:inline">{sub.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active
                      ? "bg-sky-500/25 text-sky-200"
                      : "bg-zinc-900 text-zinc-500"
                  }`}
                >
                  {sub.badge}
                </span>
              </button>
            );
          })}
        </div>

        {marketSubTab === "flow" && (
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7">
              <Suspense fallback={<LazyPanelFallback variant="market" label="Emir defteri derinliği yükleniyor..." />}>
                <OrderbookDepthVisualizer
                  symbol={activeSymbol}
                  fundingSnapshots={fundingSnapshots}
                  openPositions={openPositions}
                  onFocusTimestamp={(sec) => handleFocusChartTimestamp(sec)}
                />
              </Suspense>
            </div>
            <div className="min-w-0 xl:col-span-5">
              <Suspense fallback={<LazyPanelFallback variant="market" label="Fonlama & OI Matrisi yükleniyor..." />}>
                <FundingOIMatrix
                  symbol={activeSymbol}
                  fundingSnapshots={fundingSnapshots}
                  livePrices={livePrices}
                  candles={activeCandles}
                  crosshairTimeSec={crosshairTimeSec}
                />
              </Suspense>
            </div>
          </div>
        )}

        {marketSubTab === "positions" && (
          <div className="space-y-4">
            {livePnlSection}
            <KpiBar
              tefeciProfit={tefeciProfit}
              totalOwed={totalOwed}
              overdueCount={overdueCount}
              liveUnrealizedPnl={totalUnrealizedPnl}
              openPositionCount={openPositions.length}
              totalLiquidations={totalLiquidations}
              totalCollected={totalCollected}
            />
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-8">
                <Suspense fallback={<LazyPanelFallback variant="market" label="Özsermaye eğrisi yükleniyor..." />}>
                  <LiveEquityChart
                    snapshots={snapshots}
                    livePoint={liveEquityPoint}
                    crosshairTimeSec={crosshairTimeSec}
                  />
                </Suspense>
              </div>
              <div className="min-w-0 lg:col-span-4">
                <Suspense fallback={<LazyPanelFallback variant="market" label="Olay akışı yükleniyor..." />}>
                  <NotificationFeed
                    events={events}
                    onOpenAdaptationLog={onOpenAdaptationLog}
                    onOpenTefeciMasasi={onOpenTefeciMasasi}
                  />
                </Suspense>
              </div>
            </div>
          </div>
        )}

        {marketSubTab === "radar" && (
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7">
              {liquidationBanner}
            </div>
            <div className="min-w-0 xl:col-span-5">
              <Suspense fallback={<LazyPanelFallback variant="market" label="Likidasyon radarı yükleniyor..." />}>
                <LiquidationRadarVisualizer
                  items={liquidations}
                  binanceConnected={binanceConnected}
                  cumulativeUsdt={liqStats.cumulativeUsdt}
                />
              </Suspense>
            </div>
          </div>
        )}
      </section>

      {/* TODO-002: Underground Room Portals — zero-duplication fast doorways to specialized rooms */}
      <section
        aria-label="Yeraltı oda geçitleri"
        className="grid gap-3 md:grid-cols-3"
      >
        <button
          type="button"
          onClick={() => {
            hapticShort();
            playClick();
            navigateToRoom("traders");
          }}
          className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-amber-500/35 bg-gradient-to-br from-[#1b1006]/90 via-zinc-950/90 to-zinc-950 p-3.5 text-left shadow-lg transition hover:border-amber-400/70 hover:bg-amber-950/30 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200 uppercase">
              <Users className="h-3 w-3" />
              ODA 02 · KAHVEHANE
            </span>
            <ArrowRight className="h-4 w-4 text-amber-400 transition-transform group-hover:translate-x-1" />
          </div>
          <div>
            <div className="font-display text-sm font-black tracking-wide text-amber-100 uppercase">
              2.5D Masa &amp; 6. Koltuk
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {Math.max(1, onlineCount)} izleyici ·{" "}
              {playerSeat.seated
                ? `Masadasın ($${playerSeatTotals.totalEquity.toFixed(0)})`
                : "5 trader + kendi koltuğunla canlı masaya otur"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticShort();
            playClick();
            navigateToRoom("debts");
          }}
          className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-red-500/35 bg-gradient-to-br from-[#1a0909]/90 via-zinc-950/90 to-zinc-950 p-3.5 text-left shadow-lg transition hover:border-red-400/70 hover:bg-red-950/30 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded border border-red-400/40 bg-red-600/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-red-200 uppercase">
              <ScrollText className="h-3 w-3" />
              ODA 04 · SENETLER
            </span>
            <ArrowRight className="h-4 w-4 text-red-400 transition-transform group-hover:translate-x-1" />
          </div>
          <div>
            <div className="font-display text-sm font-black tracking-wide text-red-100 uppercase">
              Tefeci Masası &amp; Kariyer
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {patronRank.title} · {overdueCount > 0 ? `${overdueCount} gecikmiş senet` : "Senet ağı & mühürlü karne"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticShort();
            playClick();
            navigateToRoom("fitil");
          }}
          className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-rose-500/35 bg-gradient-to-br from-[#1a0810]/90 via-zinc-950/90 to-zinc-950 p-3.5 text-left shadow-lg transition hover:border-rose-400/70 hover:bg-rose-950/30 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-rose-200 uppercase">
              <Flame className="h-3 w-3" />
              ODA 03 · FİTİL ARENASI
            </span>
            <ArrowRight className="h-4 w-4 text-rose-400 transition-transform group-hover:translate-x-1" />
          </div>
          <div>
            <div className="font-display text-sm font-black tracking-wide text-rose-100 uppercase">
              Fitil Avı &amp; Mahalle Kupası
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {fitilStats.points.toLocaleString("tr-TR")} puan · {fitilStats.wins}W/{fitilStats.losses}L · Davet koduyla yarış
            </p>
          </div>
        </button>
      </section>
    </>
  );
}
