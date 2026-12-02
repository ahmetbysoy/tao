import React from "react";
import { DebtRow } from "../utils/supabase";
import { DuelStageBanner } from "../utils/senetDuelBridge";
import { IsometricKahvehaneCanvas } from "../state/lazyPanels";
import { KahvehaneFxEvent } from "../components/IsometricKahvehaneCanvas";
import { KahvehaneSocialDeck } from "../state/lazyPanels";
import { LazyPanelFallback } from "../state/lazyPanels";
import { LiveMarketQuote } from "../utils/liveQuotes";
import { LiveQuotesTicker } from "../state/lazyPanels";
import { MarketFundingRow } from "../utils/supabase";
import { NavTab } from "../components/BottomNav";
import { OpenPosition } from "../components/LivePnL";
import { PatronRank } from "../utils/patronCareer";
import { PlayerAvatarId } from "../utils/playerSeat";
import { PlayerSeatDesk } from "../state/lazyPanels";
import { PlayerSeatState } from "../utils/playerSeat";
import { PositionRow } from "../utils/supabase";
import { ReplaySymbol } from "../utils/candleReplay";
import { RoomHeaderBanner } from "../components/RoomHeaderBanner";
import { RoomReactionEvent } from "../utils/kahvehanePresence";
import { RoomReactionKind } from "../utils/kahvehanePresence";
import { SeatSide } from "../utils/playerSeat";
import { SeatSymbol } from "../utils/playerSeat";
import { Suspense } from "react";
import { ToastItem } from "../state/types";
import { TraderIntelligenceDashboard } from "../state/lazyPanels";
import { TraderRacetrackGauge } from "../state/lazyPanels";
import { TraderRadarChart } from "../state/lazyPanels";
import { TraderRow } from "../utils/supabase";
import { TraderVoiceId } from "../utils/tts";
import { YeraltiKahvehaneMap } from "../state/lazyPanels";
import { playClick } from "../utils/sfx";

/**
 * D2.1 — ODA 02 — YERALTI KAHVEHANESİ
 *
 * App.tsx'ten taşınan oda modülü. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (oda App'i import etmez).
 */
export interface RoomKahvehaneProps {
  activeDuelBanner: DuelStageBanner | null;
  activeTab: NavTab;
  addToast: (title: string, message: string, tone?: ToastItem["tone"]) => void;
  binanceConnected: boolean;
  debtRows: DebtRow[];
  flashingTraderIds: Record<string, number>;
  fundingSnapshots: MarketFundingRow[];
  handleActiveDuelChange: (banner: DuelStageBanner | null) => void;
  handleChangePlayerAvatar: (avatarId: PlayerAvatarId) => void;
  handleClosePlayerPosition: (positionId: string) => void;
  handleFocusChartTimestamp: (timeSec: number, targetSymbol?: ReplaySymbol) => void;
  handleFocusKahvehaneStage: () => void;
  handleFocusPlayerSeatCanvas: (label?: string) => void;
  handleOpenPlayerTrade: (params: { symbol: SeatSymbol; side: SeatSide; leverage: number; marginUsdt: number; }) => void;
  handleResetPlayerSeat: () => void;
  handleSendRoomReaction: (kind: RoomReactionKind) => void;
  handleSitAtTable: (nickname: string) => void;
  kahvehaneFxEvents: KahvehaneFxEvent[];
  kahvehanePositions: { traderId: string; symbol: string; side: "LONG" | "SHORT"; leverage: number; marginUsdt: number; }[];
  livePrices: Record<string, number>;
  liveQuotes: LiveMarketQuote[];
  lockedMarginByTrader: Record<string, number>;
  navigateToRoom: (tab: NavTab) => void;
  onlineCount: number;
  openPnlByTrader: Record<string, number>;
  openPositions: OpenPosition[];
  patronRank: PatronRank;
  playerSeat: PlayerSeatState;
  playerSeatSummary: { seated: boolean; nickname: string; avatarId: PlayerAvatarId; totalEquity: number; openPnl: number; openCount: number; };
  playerSeatTotals: { openPnl: number; lockedMargin: number; totalEquity: number; };
  positionRows: PositionRow[];
  roomReactions: RoomReactionEvent[];
  setDossierTraderId: React.Dispatch<React.SetStateAction<TraderVoiceId | null>>;
  tefeciProfit: number;
  traderRosterSection: React.JSX.Element;
  traders: TraderRow[];
  ttsOn: boolean;
}

export default function RoomKahvehane(props: RoomKahvehaneProps) {
  const {
  activeDuelBanner,
  activeTab,
  addToast,
  binanceConnected,
  debtRows,
  flashingTraderIds,
  fundingSnapshots,
  handleActiveDuelChange,
  handleChangePlayerAvatar,
  handleClosePlayerPosition,
  handleFocusChartTimestamp,
  handleFocusKahvehaneStage,
  handleFocusPlayerSeatCanvas,
  handleOpenPlayerTrade,
  handleResetPlayerSeat,
  handleSendRoomReaction,
  handleSitAtTable,
  kahvehaneFxEvents,
  kahvehanePositions,
  livePrices,
  liveQuotes,
  lockedMarginByTrader,
  navigateToRoom,
  onlineCount,
  openPnlByTrader,
  openPositions,
  patronRank,
  playerSeat,
  playerSeatSummary,
  playerSeatTotals,
  positionRows,
  roomReactions,
  setDossierTraderId,
  tefeciProfit,
  traderRosterSection,
  traders,
  ttsOn
  } = props;

  return (
      <>
        <RoomHeaderBanner
          room="traders"
          metrics={[
            { label: "İzleyici", value: `${Math.max(1, onlineCount)} Kişi`, tone: "positive" },
            {
              label: "6. Koltuk",
              value: playerSeat.seated
                ? `$${playerSeatTotals.totalEquity.toFixed(0)}`
                : "Boş",
              tone: playerSeat.seated ? "gold" : "default",
            },
            { label: "Aktif Poz", value: String(openPositions.length) },
          ]}
        />
        <Suspense fallback={<LazyPanelFallback variant="traders" label="2.5D Yeraltı Kahvehanesi yükleniyor..." />}>
          <IsometricKahvehaneCanvas
            traders={traders}
            openPositions={kahvehanePositions}
            debts={debtRows}
            openPnlByTrader={openPnlByTrader}
            recentLiqTraders={flashingTraderIds}
            livePrices={livePrices}
            tefeciProfit={tefeciProfit}
            fxEvents={kahvehaneFxEvents}
            playerSeat={playerSeatSummary}
            activeDuel={activeDuelBanner}
            onlineCount={onlineCount}
            reactions={roomReactions}
            onSendReaction={handleSendRoomReaction}
            onOpenDossier={(tid) => {
              playClick();
              setDossierTraderId(tid);
            }}
          />
        </Suspense>
        <Suspense fallback={<LazyPanelFallback variant="traders" label="Kahvehane bölge haritası yükleniyor..." />}>
          <YeraltiKahvehaneMap
            traders={traders}
            openPositions={openPositions}
            debts={debtRows}
            livePrices={livePrices}
            fundingSnapshots={fundingSnapshots}
            binanceConnected={binanceConnected}
            openPnlByTrader={openPnlByTrader}
            recentLiqTraders={flashingTraderIds}
            onOpenDossier={(tid) => {
              playClick();
              setDossierTraderId(tid);
            }}
            onFocusStage={handleFocusKahvehaneStage}
          />
          <PlayerSeatDesk
            seat={playerSeat}
            livePrices={livePrices}
            binanceConnected={binanceConnected}
            traders={traders}
            openPnlByTrader={openPnlByTrader}
            onSitToggle={handleSitAtTable}
            onChangeAvatar={handleChangePlayerAvatar}
            onOpenTrade={handleOpenPlayerTrade}
            onClosePosition={handleClosePlayerPosition}
            onResetBalance={handleResetPlayerSeat}
            onFocusCanvas={handleFocusPlayerSeatCanvas}
          />
          <KahvehaneSocialDeck
            nickname={playerSeat.nickname}
            avatarId={playerSeat.avatarId}
            rankTitle={patronRank.title}
            livePrices={livePrices}
            onJumpToLeague={() => navigateToRoom("debts")}
            onNotify={(title, msg, tone) => addToast(title, msg, tone ?? "gold")}
            onActiveDuelChange={handleActiveDuelChange}
            onFocusStage={handleFocusKahvehaneStage}
          />
          <LiveQuotesTicker
            quotes={liveQuotes}
            binanceConnected={binanceConnected}
            ttsOn={ttsOn}
          />
        </Suspense>
        <Suspense fallback={<LazyPanelFallback variant="traders" label="Yarış pisti & analitik yükleniyor..." />}>
          <TraderRacetrackGauge
            traders={traders}
            openPnlByTrader={openPnlByTrader}
            lockedMarginByTrader={lockedMarginByTrader}
          />
          <TraderRadarChart
            traders={traders}
            openPnlByTrader={openPnlByTrader}
          />
          {traderRosterSection}
          <TraderIntelligenceDashboard
            traders={traders}
            positions={positionRows}
            livePrices={livePrices}
            onInspectTrade={(sym, sec) => handleFocusChartTimestamp(sec, sym)}
          />
        </Suspense>
      </>
  );
}
