import React from "react";
import type { GameState } from "../state/useGameState";
import { ActiveSpeakerHud } from "../components/ActiveSpeakerHud";
import { AtmosphereBackdrop } from "../components/AtmosphereBackdrop";
import { AudioVisualSettingsSheet } from "../state/lazyPanels";
import { BookOpen } from "lucide-react";
import { BottomNav } from "../components/BottomNav";
import { BottomSheet } from "../components/BottomSheet";
import { DebtLedger } from "../state/lazyPanels";
import { HeroGate } from "../components/HeroGate";
import { LazyPanelFallback } from "../state/lazyPanels";
import { LoanModal } from "../state/lazyPanels";
import { RoomBorcDefteri } from "../state/lazyPanels";
import { RoomFitil } from "../state/lazyPanels";
import { RoomKahvehane } from "../state/lazyPanels";
import { RoomPiyasa } from "../state/lazyPanels";
import { RoomReplay } from "../state/lazyPanels";
import { RoomTransitionStage } from "../components/RoomTransitionStage";
import { SimulationDisclaimerBanner } from "../components/SimulationDisclaimerBanner";
import { Skull } from "lucide-react";
import { Sparkles } from "lucide-react";
import { Suspense } from "react";
import { TerminalHeader } from "../components/TerminalHeader";
import { TraderDossierSheet } from "../state/lazyPanels";
import { WhaleCinematicBanner } from "../state/lazyPanels";
import { hapticShort } from "../utils/haptics";
import { isSupabaseConfigured } from "../utils/supabase";
import { playCashRegister } from "../utils/sfx";
import { playClick } from "../utils/sfx";
import { playEnforcerKnock } from "../utils/sfx";
import { pushCommand } from "../utils/supabase";
import { recordPatronAction } from "../utils/patronCareer";
import { speakAs } from "../utils/tts";

/**
 * D2.2 — Giriş ekranı (`!entered`). İlk boyamada gerekli olduğu için index chunk'ta kalır.
 * State'e dokunmaz: `useGameState()` çıktısını prop olarak alır.
 */
export default function HeroScreen({ game }: { game: GameState }) {
  const {
    activeTab,
    addToast,
    authSession,
    binanceConnected,
    debtRows,
    entered,
    flashingTraderIds,
    goldShockwaveKey,
    handleCollectFromTrader,
    handleEnterNeighborhood,
    handleSignOutAccount,
    handleToggleSfx,
    handleToggleShake,
    initialInviteCupCode,
    liqStats,
    liquidations,
    livePrices,
    microShakeActive,
    openCountByTrader,
    openPnlByTrader,
    openPositions,
    setDossierTraderId,
    setGoldShockwaveKey,
    setLoanModalOpen,
    setLoanModalTrader,
    setSlotFlashKey,
    sfxOn,
    shakeOn,
    tefeciProfit,
    tickHistoryRef,
    traders,
    triggerKahvehaneFx,
    urgentDebts,
    whaleBannerText,
    whalePanicActive
  } = game;

  return (
    <>
      {/* D5.2 (a11y): giriş ekranı da bir "main" landmark'ı taşımalı.
          axe `landmark-one-main` + `region` ihlallerinin tek kaynağı buydu;
          oyun içi kabukta (<main> + <header> + <nav>) zaten doğruydu. */}
      <main aria-label="Giriş ekranı">
        <HeroGate
          livePrices={livePrices}
          binanceConnected={binanceConnected}
          supabaseReady={isSupabaseConfigured()}
          inviteCupCode={initialInviteCupCode}
          onEnter={handleEnterNeighborhood}
          authIdentity={authSession.identity}
          authSettings={authSession.settings}
          authConfigured={authSession.configured}
          authStatus={authSession.status}
          onRefreshAuthSettings={authSession.refreshSettings}
          onSignOut={handleSignOutAccount}
        />
      </main>
      <ActiveSpeakerHud />
    </>
  );

}
