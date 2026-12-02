import React from "react";
import { ActiveCupSession } from "../utils/mahalleKupasi";
import { FitilAvi } from "../state/lazyPanels";
import { FitilStats } from "../utils/fitilScoring";
import { LazyPanelFallback } from "../state/lazyPanels";
import { MahalleKupasi } from "../state/lazyPanels";
import { NavTab } from "../components/BottomNav";
import { PlayerSeatState } from "../utils/playerSeat";
import { PriceTick } from "../components/TerminalHeader";
import { RoomHeaderBanner } from "../components/RoomHeaderBanner";
import { Suspense } from "react";
import { ToastItem } from "../state/types";
import { TraderRow } from "../utils/supabase";

/**
 * D2.1 — ODA 03 — FİTİL AVI & MAHALLE KUPASI
 *
 * App.tsx'ten taşınan oda modülü. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (oda App'i import etmez).
 */
export interface RoomFitilProps {
  activeTab: NavTab;
  addToast: (title: string, message: string, tone?: ToastItem["tone"]) => void;
  binanceConnected: boolean;
  cupSession: ActiveCupSession | null;
  fitilStats: FitilStats;
  handleFitilRoundCancelled: () => void;
  handleFitilStatsChange: (nextStats: FitilStats) => void;
  initialInviteCupCode: string | null;
  liquidationBanner: React.JSX.Element;
  playerSeat: PlayerSeatState;
  setCupSession: React.Dispatch<React.SetStateAction<ActiveCupSession | null>>;
  ticks: Record<string, PriceTick>;
  traders: TraderRow[];
}

export default function RoomFitil(props: RoomFitilProps) {
  const {
  activeTab,
  addToast,
  binanceConnected,
  cupSession,
  fitilStats,
  handleFitilRoundCancelled,
  handleFitilStatsChange,
  initialInviteCupCode,
  liquidationBanner,
  playerSeat,
  setCupSession,
  ticks,
  traders
  } = props;

  return (
      <div className="space-y-3 sm:space-y-4">
        <RoomHeaderBanner
          room="fitil"
          metrics={[
            {
              label: "Fitil Puanı",
              value: fitilStats.points.toLocaleString("tr-TR"),
              tone: "gold",
            },
            {
              label: "Skor",
              value: `${fitilStats.wins}W / ${fitilStats.losses}L`,
              tone: fitilStats.wins >= fitilStats.losses ? "positive" : "danger",
            },
            { label: "En İyi Seri", value: `${fitilStats.bestStreak}x` },
          ]}
        />
        <Suspense fallback={<LazyPanelFallback variant="fitil" label="Mahalle Kupası yükleniyor..." heightClass="min-h-[160px]" />}>
          <MahalleKupasi
            activeSession={cupSession}
            initialInviteCode={initialInviteCupCode}
            currentFitilStats={fitilStats}
            onSessionChange={setCupSession}
            onNotify={addToast}
          />
        </Suspense>
        <Suspense fallback={<LazyPanelFallback variant="fitil" label="Fitil Avı arenası yükleniyor..." />}>
          <FitilAvi
            ticks={ticks}
            binanceConnected={binanceConnected}
            traders={traders}
            playerAvatarId={playerSeat.avatarId}
            playerNickname={playerSeat.nickname}
            onStatsChange={handleFitilStatsChange}
            onRoundCancelled={handleFitilRoundCancelled}
          />
        </Suspense>
        {liquidationBanner}
      </div>
  );
}
