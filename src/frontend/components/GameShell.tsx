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
import { AdaptationLog, LoanModal, TefeciMasasi } from "../state/lazyPanels";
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
 * D2.2 — Oyun içi kabuk (atmosfer, HUD, odalar, çekmeceler, bildirimler).
 * `entered` olduktan sonra gerekli: React.lazy ile ayrı chunk'a bölünür,
 * giriş ekranının ilk yükünü şişirmez.
 */
export default function GameShell({ game }: { game: GameState }) {
  const {
    activeCandles,
    activeDuelBanner,
    activeInterval,
    activeSymbol,
    activeTab,
    addToast,
    authSession,
    binanceConnected,
    chartSplitMode,
    clockNowMs,
    closedLedger,
    crimsonOverdriveActive,
    crosshairTimeSec,
    crtOn,
    cupSession,
    cyberGlitchActive,
    cyberGlitchKey,
    darkPatternDesk,
    debtNetworkGraphSection,
    debtRows,
    dossierTrader,
    events,
    fitilStats,
    flashingTraderIds,
    focusedTimeSec,
    fundingSnapshots,
    goldShockwaveKey,
    handleActiveDuelChange,
    handleChangePlayerAvatar,
    handleClosePlayerPosition,
    handleCollectFromTrader,
    handleExportLedgerJson,
    handleExportLedgerMd,
    handleFitilRoundCancelled,
    handleFitilStatsChange,
    handleFocusChartTimestamp,
    handleFocusKahvehaneStage,
    handleFocusPlayerSeatCanvas,
    handleOpenPlayerTrade,
    handleResetPlayerSeat,
    handleSendRoomReaction,
    handleSignOutAccount,
    handleSitAtTable,
    handleToggleCrt,
    handleToggleHaptics,
    handleToggleSfx,
    handleToggleShake,
    handleToggleTts,
    hapticsOn,
    initialInviteCupCode,
    kahvehaneFxEvents,
    kahvehanePositions,
    lastTransitionUsedVt,
    ledgerSheetOpen,
    liqFlashKey,
    liqPanelTab,
    liqStats,
    liquidationBanner,
    liquidations,
    liveEquityPoint,
    livePnlSection,
    livePrices,
    liveQuotes,
    loanModalOpen,
    loanModalTrader,
    lockedMarginByTrader,
    marketSubTab,
    microShakeActive,
    navDirection,
    navigateToRoom,
    onlineCount,
    openPnlByTrader,
    openPositions,
    overdueCount,
    patronCareer,
    patronRank,
    playerSeat,
    playerSeatSummary,
    playerSeatTotals,
    positionRows,
    roomReactions,
    roomStageRef,
    setActiveCandles,
    setActiveInterval,
    setActiveSymbol,
    setChartSplitMode,
    setCrosshairTimeSec,
    setCupSession,
    setDossierTraderId,
    setEntered,
    setLedgerSheetOpen,
    setLiqPanelTab,
    adaptationFocusTraderId,
    adaptationLogOpen,
    closeTefeciMasasi,
    handleTefeciCommand,
    openTefeciMasasi,
    tefeciCapital,
    tefeciLedger,
    tefeciMasasiOpen,
    tefeciRoe,
    setAdaptationFocusTraderId,
    setAdaptationLogOpen,
    setLoanModalOpen,
    setLoanModalTrader,
    setMarketSubTab,
    setSettingsSheetOpen,
    setTelemetryOpen,
    setVaultDrawer,
    setWhalePanicActive,
    settingsSheetOpen,
    sfxOn,
    shakeOn,
    slotFlashKey,
    snapshots,
    supabaseConnected,
    tefeciProfit,
    telemetryOpen,
    ticks,
    toasts,
    totalCollected,
    totalLiquidations,
    totalOwed,
    totalUnrealizedPnl,
    traderRosterSection,
    traders,
    transitionSeq,
    triggerKahvehaneFx,
    ttsOn,
    vaultDrawer,
    wantedLedgerSection,
    whaleBannerText,
    whaleFlashKey,
    whalePanicActive,
    workerHealthy,
    wsMsgsPerSec
  } = game;

return (
  <div
    data-room={activeTab}
    className={`tao-room-shell relative min-h-screen overflow-x-clip pb-24 text-zinc-100 lg:pb-12 ${
      microShakeActive ? "liq-micro-shake" : ""
    } ${crimsonOverdriveActive ? "fx-crimson-overdrive" : ""} ${
      cyberGlitchActive ? "fx-cyber-glitch" : ""
    }`}
  >
    {/* FAZ A1: Tab-Specific Neo-Noir Atmospheric Scene Layer */}
    <AtmosphereBackdrop
      activeTab={activeTab}
      whalePanicActive={whalePanicActive}
    />
    {/* Retro-Arcade CRT Scanline Overlay (Toggleable from Header) */}
    {crtOn && <div aria-hidden="true" className="crt-scanlines-overlay" />}

    {/* Visual Revolution V2: High-Leverage / Whale Cyberpunk Glitch Slice Overlay */}
    {cyberGlitchKey > 0 && (
      <div
        key={`glitch-${cyberGlitchKey}`}
        aria-hidden="true"
        className="cyber-glitch-overlay"
      />
    )}

    {/* Command FX Matrix: FAİZİ KATLA Golden Shockwave */}
    {goldShockwaveKey > 0 && (
      <div
        key={`gold-${goldShockwaveKey}`}
        className="fx-gold-shockwave pointer-events-none fixed inset-0 z-50 rounded-none border-4 border-amber-400/70"
      />
    )}

    {/* Command FX Matrix: TAHSİL ET / ZORLA KAPAT Emerald Slot Counter Flash */}
    {slotFlashKey > 0 && (
      <div
        key={`slot-${slotFlashKey}`}
        className="fx-slot-flash pointer-events-none fixed inset-0 z-50 border-4 border-emerald-400/60"
      />
    )}

    {/* 0.5-Second Blood-Red Whale Alert Flash Overlay */}
    {whaleFlashKey > 0 && (
      <div
        key={whaleFlashKey}
        className="whale-flash pointer-events-none fixed inset-0 z-50 border-[10px] border-red-500 bg-red-700/60"
      />
    )}

    {/* Crimson Liquidation Flash Overlay */}
    {liqFlashKey > 0 && (
      <div
        key={liqFlashKey}
        className="liq-flash pointer-events-none fixed inset-0 z-50 border-8 border-red-600 bg-red-600/20"
      />
    )}

    {/* Floating Dopamine Toast Stack (positioned above mobile bottom nav) */}
    {/* D5.2 (a11y): kayan bildirimler landmark dışındaydı (axe `region`) → aside. */}
    <aside
      aria-label="Canlı bildirimler"
      className="pointer-events-none fixed right-3 bottom-20 z-40 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 lg:right-4 lg:bottom-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-md ${
            toast.tone === "danger"
              ? "border-red-500/70 bg-red-950/90 text-red-100"
              : toast.tone === "gold"
              ? "border-amber-500/60 bg-amber-950/90 text-amber-100"
              : toast.tone === "success"
              ? "border-emerald-500/60 bg-emerald-950/90 text-emerald-100"
              : "border-zinc-700 bg-zinc-900/95 text-zinc-100"
          }`}
        >
          <div className="font-display flex items-center gap-1.5 text-xs font-black uppercase">
            {toast.tone === "danger" ? (
              <Skull className="h-3.5 w-3.5 text-red-400" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            )}
            {toast.title}
          </div>
          <p className="mt-0.5 text-[11px] opacity-90">{toast.message}</p>
        </div>
      ))}
    </aside>

    <TerminalHeader
      ticks={ticks}
      binanceConnected={binanceConnected}
      supabaseConnected={supabaseConnected}
      workerHealthy={workerHealthy}
      sfxOn={sfxOn}
      ttsOn={ttsOn}
      hapticsOn={hapticsOn}
      shakeOn={shakeOn}
      crtOn={crtOn}
      activeTab={activeTab}
      onSelectTab={navigateToRoom}
      onToggleSfx={handleToggleSfx}
      onToggleTts={handleToggleTts}
      onToggleHaptics={handleToggleHaptics}
      onToggleShake={handleToggleShake}
      onToggleCrt={handleToggleCrt}
      onOpenSettings={() => {
        playClick();
        setSettingsSheetOpen(true);
      }}
      onOpenLoanModal={() => {
        playClick();
        setLoanModalOpen(true);
      }}
      accountName={authSession.identity?.nickname ?? null}
      accountEmail={authSession.identity?.email ?? null}
      accountStatus={authSession.status}
      onSignOut={handleSignOutAccount}
      onRequestSignIn={() => {
        setEntered(false);
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
      }}
    />

    <SimulationDisclaimerBanner />

    <main className="mx-auto max-w-[1440px] space-y-5 px-3 pt-4 sm:px-6 sm:pt-5">
      {/* FAZ B1: Non-Blocking Real $1M+ Whale Cinematic HUD Banner (Lazy-mounted on panic) */}
      {whalePanicActive && (
        <Suspense fallback={null}>
          <WhaleCinematicBanner
            active={whalePanicActive}
            bannerText={whaleBannerText ?? ""}
            onDismiss={() => setWhalePanicActive(false)}
          />
        </Suspense>
      )}

      {/* Global Whale Panic shortcut banner whenever real $1M+ Whale Panic strikes outside Tefeci Masası & ODA 03 Fitil Arena */}
      {whalePanicActive && activeTab !== "debts" && activeTab !== "fitil" && darkPatternDesk}

      <RoomTransitionStage
        activeRoom={activeTab}
        direction={navDirection}
        transitionSeq={transitionSeq}
        usingViewTransition={lastTransitionUsedVt}
        stageRef={roomStageRef}
      >

      {/* TAB 1: PİYASA (ODA 01 — Institutional Quant Trading Terminal, <=2 Custom Canvases) */}
      {activeTab === "market" && (
        <Suspense fallback={<LazyPanelFallback label="Piyasa odası yükleniyor..." variant="market" />}>
          <RoomPiyasa
            activeCandles={activeCandles}
            activeInterval={activeInterval}
            activeSymbol={activeSymbol}
            activeTab={activeTab}
            binanceConnected={binanceConnected}
            chartSplitMode={chartSplitMode}
            clockNowMs={clockNowMs}
            closedLedger={closedLedger}
            crosshairTimeSec={crosshairTimeSec}
            events={events}
            fitilStats={fitilStats}
            focusedTimeSec={focusedTimeSec}
            fundingSnapshots={fundingSnapshots}
            handleFocusChartTimestamp={handleFocusChartTimestamp}
            hapticShort={hapticShort}
            liqPanelTab={liqPanelTab}
            liqStats={liqStats}
            liquidationBanner={liquidationBanner}
            liquidations={liquidations}
            liveEquityPoint={liveEquityPoint}
            livePnlSection={livePnlSection}
            livePrices={livePrices}
            marketSubTab={marketSubTab}
            navigateToRoom={navigateToRoom}
            onlineCount={onlineCount}
            onOpenAdaptationLog={() => {
              setAdaptationFocusTraderId(null);
              setAdaptationLogOpen(true);
            }}
            onOpenTefeciMasasi={openTefeciMasasi}
            openPositions={openPositions}
            overdueCount={overdueCount}
            patronRank={patronRank}
            playClick={playClick}
            playerSeat={playerSeat}
            playerSeatTotals={playerSeatTotals}
            setActiveCandles={setActiveCandles}
            setActiveInterval={setActiveInterval}
            setActiveSymbol={setActiveSymbol}
            setChartSplitMode={setChartSplitMode}
            setCrosshairTimeSec={setCrosshairTimeSec}
            setLiqPanelTab={setLiqPanelTab}
            setMarketSubTab={setMarketSubTab}
            setTelemetryOpen={setTelemetryOpen}
            snapshots={snapshots}
            supabaseConnected={supabaseConnected}
            tefeciProfit={tefeciProfit}
            telemetryOpen={telemetryOpen}
            ticks={ticks}
            totalCollected={totalCollected}
            totalLiquidations={totalLiquidations}
            totalOwed={totalOwed}
            totalUnrealizedPnl={totalUnrealizedPnl}
            workerHealthy={workerHealthy}
            wsMsgsPerSec={wsMsgsPerSec}
          />
        </Suspense>
      )}
      {/* TAB 2: YERALTI KAHVEHANESİ (ODA 02 — Living 2.5D World + 6th Seat + 5 Traders, 1 Custom Canvas) */}
      {activeTab === "traders" && (
        <Suspense fallback={<LazyPanelFallback label="ODA 02 — YERALTI KAHVEHANESİ yükleniyor..." variant="market" />}>
          <RoomKahvehane
            activeDuelBanner={activeDuelBanner}
            activeTab={activeTab}
            addToast={addToast}
            binanceConnected={binanceConnected}
            debtRows={debtRows}
            flashingTraderIds={flashingTraderIds}
            fundingSnapshots={fundingSnapshots}
            handleActiveDuelChange={handleActiveDuelChange}
            handleChangePlayerAvatar={handleChangePlayerAvatar}
            handleClosePlayerPosition={handleClosePlayerPosition}
            handleFocusChartTimestamp={handleFocusChartTimestamp}
            handleFocusKahvehaneStage={handleFocusKahvehaneStage}
            handleFocusPlayerSeatCanvas={handleFocusPlayerSeatCanvas}
            handleOpenPlayerTrade={handleOpenPlayerTrade}
            handleResetPlayerSeat={handleResetPlayerSeat}
            handleSendRoomReaction={handleSendRoomReaction}
            handleSitAtTable={handleSitAtTable}
            kahvehaneFxEvents={kahvehaneFxEvents}
            kahvehanePositions={kahvehanePositions}
            livePrices={livePrices}
            liveQuotes={liveQuotes}
            lockedMarginByTrader={lockedMarginByTrader}
            navigateToRoom={navigateToRoom}
            onlineCount={onlineCount}
            openPnlByTrader={openPnlByTrader}
            openPositions={openPositions}
            patronRank={patronRank}
            playerSeat={playerSeat}
            playerSeatSummary={playerSeatSummary}
            playerSeatTotals={playerSeatTotals}
            positionRows={positionRows}
            roomReactions={roomReactions}
            setDossierTraderId={setDossierTraderId}
            tefeciProfit={tefeciProfit}
            traderRosterSection={traderRosterSection}
            traders={traders}
            ttsOn={ttsOn}
          />
        </Suspense>
      )}

      {/* TAB 3: FİTİL AVI & MAHALLE KUPASI (ODA 03 — Competitive Arena, TODO-VIS-007) */}
      {activeTab === "fitil" && (
        <Suspense fallback={<LazyPanelFallback label="ODA 03 — FİTİL AVI & MAHALLE KUPASI yükleniyor..." variant="market" />}>
          <RoomFitil
            activeTab={activeTab}
            addToast={addToast}
            binanceConnected={binanceConnected}
            cupSession={cupSession}
            fitilStats={fitilStats}
            handleFitilRoundCancelled={handleFitilRoundCancelled}
            handleFitilStatsChange={handleFitilStatsChange}
            initialInviteCupCode={initialInviteCupCode}
            liquidationBanner={liquidationBanner}
            playerSeat={playerSeat}
            setCupSession={setCupSession}
            ticks={ticks}
            traders={traders}
          />
        </Suspense>
      )}

      {/* TAB 4: TEFECİ MASASI & SENETLER (ODA 04 — 3-Drawer Crimson Vault + Paginated Revenge Ledger) */}
      {activeTab === "debts" && (
        <Suspense fallback={<LazyPanelFallback label="ODA 04 — TEFECİ MASASI & SENETLER yükleniyor..." variant="market" />}>
          <RoomBorcDefteri
            activeTab={activeTab}
            addToast={addToast}
            closedLedger={closedLedger}
            crosshairTimeSec={crosshairTimeSec}
            darkPatternDesk={darkPatternDesk}
            debtNetworkGraphSection={debtNetworkGraphSection}
            debtRows={debtRows}
            events={events}
            fitilStats={fitilStats}
            handleExportLedgerJson={handleExportLedgerJson}
            handleExportLedgerMd={handleExportLedgerMd}
            handleFocusChartTimestamp={handleFocusChartTimestamp}
            livePrices={livePrices}
            openPnlByTrader={openPnlByTrader}
            overdueCount={overdueCount}
            patronCareer={patronCareer}
            patronRank={patronRank}
            playerSeat={playerSeat}
            playerSeatTotals={playerSeatTotals}
            setVaultDrawer={setVaultDrawer}
            snapshots={snapshots}
            tefeciCapital={tefeciCapital}
            tefeciProfit={tefeciProfit}
            tefeciRoe={tefeciRoe}
            totalCollected={totalCollected}
            totalOwed={totalOwed}
            traders={traders}
            vaultDrawer={vaultDrawer}
            wantedLedgerSection={wantedLedgerSection}
          />
        </Suspense>
      )}

      {/* TAB 5: OLAY YERİ & GEÇMİŞ MUM TEKRARI (ODA 05 — Event-Synchronized Candle Replay & Forensics) */}
      {activeTab === "replay" && (
        <Suspense fallback={<LazyPanelFallback label="ODA 05 — OLAY YERİ & MUM TEKRARI yükleniyor..." variant="market" />}>
          <RoomReplay
            events={events}
            fundingSnapshots={fundingSnapshots}
            liquidationBanner={liquidationBanner}
            liquidations={liquidations}
            positionRows={positionRows}
            traders={traders}
          />
        </Suspense>
      )}
      </RoomTransitionStage>
    </main>

    {/* FAZ C2 + D2 + TODO-015: Floating Real-Time AI Voice Waveform, Lip-Sync & 1-Click Dossier HUD */}
    <ActiveSpeakerHud
      onOpenDossier={(tid) => {
        playClick();
        setDossierTraderId(tid);
      }}
    />

    {/* FAZ A3 + D4: AI Voice Studio & Visual Quality Drawer (Lazy-loaded on open) */}
    {settingsSheetOpen && (
      <Suspense fallback={null}>
        <AudioVisualSettingsSheet
          open={settingsSheetOpen}
          onClose={() => setSettingsSheetOpen(false)}
          activeRoom={activeTab}
          sfxOn={sfxOn}
          ttsOn={ttsOn}
          hapticsOn={hapticsOn}
          shakeOn={shakeOn}
          crtOn={crtOn}
          btcPrice={livePrices.BTCUSDT ?? 0}
          onToggleSfx={handleToggleSfx}
          onToggleTts={handleToggleTts}
          onToggleHaptics={handleToggleHaptics}
          onToggleShake={handleToggleShake}
          onToggleCrt={handleToggleCrt}
          onNotify={(title, msg, tone) => addToast(title, msg, tone ?? "gold")}
        />
      </Suspense>
    )}

    {/* Mobile Fixed Bottom Navigation (Hayri) */}
    <BottomNav
      activeTab={activeTab}
      onSelectTab={navigateToRoom}
      openPositionCount={openPositions.length}
      overdueDebtCount={overdueCount}
      whalePanicActive={whalePanicActive}
      transitionDirection={navDirection}
    />

    {/* Mobile Bottom-Sheet DebtLedger Drawer (Hayri) */}
    <BottomSheet
      open={ledgerSheetOpen}
      title="İntikam Defteri (The Ledger)"
      subtitle={`${closedLedger.length} kapanan işlem kaydı`}
      icon={<BookOpen className="h-5 w-5 text-rose-400" />}
      accentClass="border-rose-500/40"
      maxWidthClass="sm:max-w-3xl"
      onClose={() => setLedgerSheetOpen(false)}
    >
      {ledgerSheetOpen && (
        <Suspense fallback={<LazyPanelFallback variant="debts" label="İntikam Defteri yükleniyor..." />}>
          <DebtLedger
            embedded
            entries={closedLedger}
            onExportJson={handleExportLedgerJson}
            onExportMarkdown={handleExportLedgerMd}
          />
        </Suspense>
      )}
    </BottomSheet>

    {/* TODO-007: Interactive Trader Character Dossier Sheet (Lazy-loaded on open) */}
    {Boolean(dossierTrader) && (
      <Suspense fallback={null}>
        <TraderDossierSheet
          open={Boolean(dossierTrader)}
          trader={dossierTrader}
          debts={debtRows}
          positions={positionRows}
          livePrices={livePrices}
          openPnl={dossierTrader ? openPnlByTrader[dossierTrader.id] ?? 0 : 0}
          onClose={() => setDossierTraderId(null)}
          onOpenLoanFor={(tid) => {
            playClick();
            setLoanModalTrader(tid);
            setLoanModalOpen(true);
          }}
          onSendEnforcerTo={(tid, nickname) => {
            playEnforcerKnock();
            triggerKahvehaneFx("enforcer", tid);
            recordPatronAction("send_enforcer", 1);
            speakAs("tefeci", `Çırağı ${nickname}'in kapısına saldım!`, {
              priority: 0,
              eventKind: "enforcer",
            });
            pushCommand("SEND_ENFORCER", tid, `Çırak ${nickname}'in kapısına gönderildi!`, {
              trader_id: tid,
            });
            addToast("Çırak Gönderildi", `${nickname} korku moduna geçiyor!`, "gold");
          }}
          onCollectFromTrader={handleCollectFromTrader}
          onInspectTrade={(sym, sec) => handleFocusChartTimestamp(sec, sym)}
          adaptationEvents={events}
          onOpenAdaptationLog={(traderId) => {
            setAdaptationFocusTraderId(traderId);
            setAdaptationLogOpen(true);
          }}
        />
      </Suspense>
    )}

    {/* FAZ B6: Adaptasyon Günlüğü (Lazy-loaded on open) */}
    {/* FAZ C1-C2: Tefeci Masası — maliyetli ekonomik komutlar (Lazy) */}
    {tefeciMasasiOpen && (
      <Suspense fallback={null}>
        <TefeciMasasi
          open={tefeciMasasiOpen}
          debts={debtRows}
          traders={traders}
          ledger={tefeciLedger}
          myUserId={authSession?.identity?.id ?? null}
          onClose={closeTefeciMasasi}
          onCommand={handleTefeciCommand}
        />
      </Suspense>
    )}

    {adaptationLogOpen && (
      <Suspense fallback={null}>
        <AdaptationLog
          open={adaptationLogOpen}
          events={events}
          traders={traders}
          filterTraderId={adaptationFocusTraderId}
          onClose={() => {
            setAdaptationLogOpen(false);
            setAdaptationFocusTraderId(null);
          }}
        />
      </Suspense>
    )}

    {/* Bottom-Sheet Loan Modal (Lazy-loaded on open) */}
    {loanModalOpen && (
      <Suspense fallback={null}>
        <LoanModal
          open={loanModalOpen}
          traders={traders}
          initialTraderId={loanModalTrader}
          onClose={() => setLoanModalOpen(false)}
          onSubmit={async ({ traderId, nickname, principal, interestRate, durationSec }) => {
            const ok = await pushCommand(
              "ISSUE_DEBT",
              traderId,
              `${nickname}'e $${principal} yeni senet kesildi (%${Math.round(interestRate * 100)} faiz)`,
              {
                trader_id: traderId,
                principal,
                interest_rate: interestRate,
                duration_s: durationSec,
              }
            );
            if (!ok) {
              addToast(
                "Senet Kaydedilemedi",
                "Supabase bağlantısı yanıt vermedi. Lütfen tekrar dene.",
                "danger"
              );
              return false;
            }
            playCashRegister();
            recordPatronAction("issue_senet", 1);
            speakAs(
              "tefeci",
              `${nickname}'e ${principal} dolar verdim. Vadesinde ödeyemezsen sonunu sen düşün.`
            );
            addToast(
              "Yeni Senet İmzalandı!",
              `${nickname} hesabına $${principal} aktarılıyor.`,
              "gold"
            );
            return true;
          }}
        />
      </Suspense>
    )}
  </div>
);

}
