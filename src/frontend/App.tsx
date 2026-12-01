import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowRight, BookOpen, Flame, Loader2, Radio, ScrollText, Skull, Sparkles, Users } from "lucide-react";
import { HeroGate } from "./components/HeroGate";
import { useAuthSession } from "./utils/useAuthSession";
import { PriceTick, TerminalHeader } from "./components/TerminalHeader";
import { BottomNav, NavTab } from "./components/BottomNav";
import { BottomSheet } from "./components/BottomSheet";
import { AtmosphereBackdrop } from "./components/AtmosphereBackdrop";
import { RoomHeaderBanner } from "./components/RoomHeaderBanner";
import { RoomTransitionStage } from "./components/RoomTransitionStage";
import { ActiveSpeakerHud } from "./components/ActiveSpeakerHud";
import { GameTooltip } from "./components/GameTooltip";
import { SimulationDisclaimerBanner } from "./components/SimulationDisclaimerBanner";
import type { KahvehaneFxEvent } from "./components/IsometricKahvehaneCanvas";
import type { DuelStageBanner } from "./utils/senetDuelBridge";
import { DataProvenanceBadge } from "./components/DataProvenanceBadge";
import { HistoricalCandle, ReplayInterval, ReplaySymbol } from "./utils/candleReplay";
import { KpiBar } from "./components/KpiBar";
import type { UrgentDebt } from "./components/DarkPatternAlerts";
import type { OpenPosition } from "./components/LivePnL";
import type { LedgerEntry } from "./components/DebtLedger";
import { SkeletonVariant, TerminalSkeleton } from "./components/TerminalSkeleton";
import {
  computeRoomDirection,
  isPrefersReducedMotion,
  runRoomViewTransition,
  supportsViewTransitions,
  type RoomDirection,
} from "./utils/roomTransition";
import { fireConfetti } from "./utils/confetti";
import { pwaNotifications } from "./utils/pwaNotifications";

type AmbientAudioInstance = typeof import("./utils/ambientAudio")["ambientAudio"];
let ambientAudioPromise: Promise<AmbientAudioInstance> | null = null;
let loadedAmbientAudio: AmbientAudioInstance | null = null;

function isAmbientAudioStoredOn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("tao_ambient_audio_on_v1") === "1";
  } catch {
    return false;
  }
}

function loadAmbientAudio(): Promise<AmbientAudioInstance> {
  if (!ambientAudioPromise) {
    ambientAudioPromise = import("./utils/ambientAudio").then((m) => {
      loadedAmbientAudio = m.ambientAudio;
      return m.ambientAudio;
    });
  }
  return ambientAudioPromise;
}
import { cinematicDirector } from "./utils/cinematicDirector";
import {
  loadPatronCareer,
  PatronCareerState,
  recordPatronAction,
  resolvePatronRank,
  subscribePatronCareer,
} from "./utils/patronCareer";
import {
  checkPlayerLiquidations,
  closePlayerPosition,
  computePlayerSeatTotals,
  getPlayerAvatarSrc,
  loadPlayerSeat,
  openPlayerPosition,
  PlayerAvatarId,
  PlayerSeatState,
  savePlayerSeat,
  SeatSide,
  SeatSymbol,
  STARTING_SEAT_BALANCE,
} from "./utils/playerSeat";
import {
  connectKahvehaneRoom,
  RoomReactionEvent,
  RoomReactionKind,
} from "./utils/kahvehanePresence";

// TODO-VIS-001: Room-level & modal-level React.lazy code-splitting
// Keeps HeroGate initial load completely free of lightweight-charts & off-screen rooms.
const LiveCandlestickBoard = React.lazy(() =>
  import("./components/LiveCandlestickBoard").then((mod) => ({ default: mod.LiveCandlestickBoard }))
);
const OrderbookDepthVisualizer = React.lazy(() =>
  import("./components/OrderbookDepthVisualizer").then((mod) => ({
    default: mod.OrderbookDepthVisualizer,
  }))
);
const LiquidationRadarVisualizer = React.lazy(() =>
  import("./components/LiquidationRadarVisualizer").then((mod) => ({
    default: mod.LiquidationRadarVisualizer,
  }))
);
const LiveEquityChart = React.lazy(() =>
  import("./components/LiveEquityChart").then((mod) => ({ default: mod.LiveEquityChart }))
);
const NotificationFeed = React.lazy(() =>
  import("./components/NotificationFeed").then((mod) => ({ default: mod.NotificationFeed }))
);
const LiveQuotesTicker = React.lazy(() =>
  import("./components/LiveQuotesTicker").then((mod) => ({ default: mod.LiveQuotesTicker }))
);
const LiquidationShow = React.lazy(() =>
  import("./components/LiquidationShow").then((mod) => ({ default: mod.LiquidationShow }))
);
const IsometricKahvehaneCanvas = React.lazy(() =>
  import("./components/IsometricKahvehaneCanvas").then((mod) => ({
    default: mod.IsometricKahvehaneCanvas,
  }))
);
const YeraltiKahvehaneMap = React.lazy(() =>
  import("./components/YeraltiKahvehaneMap").then((mod) => ({ default: mod.YeraltiKahvehaneMap }))
);
const PlayerSeatDesk = React.lazy(() =>
  import("./components/PlayerSeatDesk").then((mod) => ({ default: mod.PlayerSeatDesk }))
);
const KahvehaneSocialDeck = React.lazy(() =>
  import("./components/KahvehaneSocialDeck").then((mod) => ({ default: mod.KahvehaneSocialDeck }))
);
const TraderRacetrackGauge = React.lazy(() =>
  import("./components/TraderRacetrackGauge").then((mod) => ({ default: mod.TraderRacetrackGauge }))
);
const TraderRoster = React.lazy(() =>
  import("./components/TraderRoster").then((mod) => ({ default: mod.TraderRoster }))
);
const TraderIntelligenceDashboard = React.lazy(() =>
  import("./components/TraderIntelligenceDashboard").then((mod) => ({
    default: mod.TraderIntelligenceDashboard,
  }))
);
const PatronCareerPanel = React.lazy(() =>
  import("./components/PatronCareerPanel").then((mod) => ({ default: mod.PatronCareerPanel }))
);
const WeeklyLeagueBoard = React.lazy(() =>
  import("./components/WeeklyLeagueBoard").then((mod) => ({ default: mod.WeeklyLeagueBoard }))
);
const DarkPatternAlerts = React.lazy(() =>
  import("./components/DarkPatternAlerts").then((mod) => ({ default: mod.DarkPatternAlerts }))
);
const WhaleCinematicBanner = React.lazy(() =>
  import("./components/WhaleCinematicBanner").then((mod) => ({ default: mod.WhaleCinematicBanner }))
);
const LivePnL = React.lazy(() =>
  import("./components/LivePnL").then((mod) => ({ default: mod.LivePnL }))
);
const WantedLedgerCards = React.lazy(() =>
  import("./components/WantedLedgerCards").then((mod) => ({ default: mod.WantedLedgerCards }))
);
const DebtEndurancePanel = React.lazy(() =>
  import("./components/DebtEndurancePanel").then((mod) => ({ default: mod.DebtEndurancePanel }))
);
const DebtLedger = React.lazy(() =>
  import("./components/DebtLedger").then((mod) => ({ default: mod.DebtLedger }))
);
const AudioVisualSettingsSheet = React.lazy(() =>
  import("./components/AudioVisualSettingsSheet").then((mod) => ({
    default: mod.AudioVisualSettingsSheet,
  }))
);
const TraderDossierSheet = React.lazy(() =>
  import("./components/TraderDossierSheet").then((mod) => ({ default: mod.TraderDossierSheet }))
);
const LoanModal = React.lazy(() =>
  import("./components/LoanModal").then((mod) => ({ default: mod.LoanModal }))
);
const MahalleKupasi = React.lazy(() =>
  import("./components/MahalleKupasi").then((mod) => ({ default: mod.MahalleKupasi }))
);
const FitilAvi = React.lazy(() =>
  import("./components/FitilAvi").then((mod) => ({ default: mod.FitilAvi }))
);
const CandleReplay = React.lazy(() =>
  import("./components/CandleReplay").then((mod) => ({ default: mod.CandleReplay }))
);
const EconomicSimulationSuite = React.lazy(() =>
  import("./components/EconomicSimulationSuite").then((mod) => ({
    default: mod.EconomicSimulationSuite,
  }))
);
const TraderRadarChart = React.lazy(() =>
  import("./components/TraderRadarChart").then((mod) => ({
    default: mod.TraderRadarChart,
  }))
);
const DebtNetworkGraph = React.lazy(() =>
  import("./components/DebtNetworkGraph").then((mod) => ({
    default: mod.DebtNetworkGraph,
  }))
);
const LiquidationHeatmap = React.lazy(() =>
  import("./components/LiquidationHeatmap").then((mod) => ({
    default: mod.LiquidationHeatmap,
  }))
);
const MarketLiquidationMap = React.lazy(() =>
  import("./components/MarketLiquidationMap").then((mod) => ({
    default: mod.MarketLiquidationMap,
  }))
);
const FundingOIMatrix = React.lazy(() =>
  import("./components/FundingOIMatrix").then((mod) => ({
    default: mod.FundingOIMatrix,
  }))
);

const LazyPanelFallback: React.FC<{
  label?: string;
  variant?: SkeletonVariant;
  heightClass?: string;
}> = ({ label = "Modül yükleniyor...", variant = "generic", heightClass }) => (
  <TerminalSkeleton label={label} variant={variant} heightClass={heightClass} />
);
import { computeDebtEndurance } from "./utils/debtEndurance";
import { FitilStats, loadFitilStats } from "./utils/fitilScoring";
import {
  evaluateDebtPressureQuote,
  evaluateLiquidationQuote,
  evaluateMomentumQuote,
  LiveMarketQuote,
} from "./utils/liveQuotes";
import {
  ActiveCupSession,
  loadSavedCupSession,
  readCupCodeFromUrl,
  syncCupParticipantStats,
} from "./utils/mahalleKupasi";
import {
  DebtRow,
  EquitySnapshotRow,
  EventRow,
  getCloudWorkerHealthUrl,
  isSupabaseConfigured,
  MarketFundingRow,
  PositionRow,
  pushCommand,
  subscribeTable,
  TraderRow,
} from "./utils/supabase";
import {
  hapticLong,
  hapticMedium,
  hapticShort,
  isHapticsEnabled,
  setHapticsEnabled,
} from "./utils/haptics";
import { isShakeEnabled, setShakeEnabled } from "./utils/motion";
import {
  formatCompactUsd,
  LiveLiquidationItem,
  parseForceOrderFrame,
  SHAKE_COOLDOWN_MS,
} from "./utils/liquidation";
import { binanceStreamHub } from "./utils/binanceStreamHub";
import { TickHistoryRing } from "./utils/tickHistoryRing";
import {
  isSfxEnabled,
  playCashRegister,
  playClick,
  playEnforcerKnock,
  playLiquidationSiren,
  playRoomTransition,
  playTradeOpen,
  playWhaleAlertSiren,
  setSfxEnabled,
  unlockSfx,
} from "./utils/sfx";
import {
  isTtsEnabled,
  setTtsEnabled,
  speakAs,
  speakStreetEvent,
  TraderVoiceId,
  unlockAudio,
} from "./utils/tts";

const TRADER_NAMES: Record<string, string> = {
  mehmet: "Fitilci Mehmet",
  kemal: "Tahta Kemal",
  nuri: "Fonlama Nuri",
  selo: "Selo Roket",
  sevil: "Madam Sevil",
};

interface ToastItem {
  id: number;
  title: string;
  message: string;
  tone: "danger" | "gold" | "success" | "info";
}

interface LiqStats {
  cumulativeUsdt: number;
  eventCount: number;
  impactCount: number;
  whaleCount: number;
}

const BINANCE_MARKET_WSS =
  "wss://fstream.binance.com/market/stream?streams=!forceOrder@arr";

export default function App() {
  const initialInviteCupCode = useMemo(() => readCupCodeFromUrl(), []);
  const [entered, setEntered] = useState(false);
  // TODO-AUTH-001: gerçek Supabase oturumu (yoksa misafir). Tek abonelik, polling yok.
  const authSession = useAuthSession();
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    initialInviteCupCode ? "fitil" : "market"
  );
  // TODO-VIS-013: Spatial directional room transition state & View Transitions stage ref
  const prevTabRef = useRef<NavTab>(initialInviteCupCode ? "fitil" : "market");
  const roomStageRef = useRef<HTMLDivElement>(null);
  const [navDirection, setNavDirection] = useState<RoomDirection>(1);
  const [transitionSeq, setTransitionSeq] = useState<number>(0);
  const [lastTransitionUsedVt, setLastTransitionUsedVt] = useState<boolean>(() =>
    supportsViewTransitions()
  );

  const navigateToRoom = useCallback((tab: NavTab) => {
    if (tab === prevTabRef.current) {
      window.scrollTo({
        top: 0,
        behavior: isPrefersReducedMotion() ? "auto" : "smooth",
      });
      return;
    }
    const dir = computeRoomDirection(prevTabRef.current, tab);
    prevTabRef.current = tab;
    const reduced = isPrefersReducedMotion();
    playRoomTransition(dir);
    if (loadedAmbientAudio) {
      loadedAmbientAudio.setRoom(tab);
    } else if (isAmbientAudioStoredOn()) {
      void loadAmbientAudio().then((ambientAudio) => ambientAudio.setRoom(tab));
    }

    runRoomViewTransition({
      direction: dir,
      stageEl: roomStageRef.current,
      reducedMotion: reduced,
      commit: (viaVt) => {
        const apply = () => {
          setNavDirection(dir);
          setLastTransitionUsedVt(viaVt);
          setTransitionSeq((seq) => seq + 1);
          setActiveTab(tab);
        };
        if (viaVt) {
          flushSync(apply);
          window.scrollTo({ top: 0, behavior: "auto" });
        } else {
          apply();
          window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
        }
      },
    });
    cinematicDirector.emit({ kind: "tab_change", label: tab });
  }, []);

  // TODO-VIS-015: Preload lazy ambient chunk only when user previously enabled ambient sound
  useEffect(() => {
    if (isAmbientAudioStoredOn()) {
      void loadAmbientAudio().then((ambientAudio) => ambientAudio.setRoom(activeTab));
    }
  }, []);

  // TODO-VIS-015: Keep 5-room adaptive procedural ambient soundscape synced to active room
  useEffect(() => {
    if (loadedAmbientAudio) {
      loadedAmbientAudio.setRoom(activeTab);
    } else if (isAmbientAudioStoredOn()) {
      void loadAmbientAudio().then((ambientAudio) => ambientAudio.setRoom(activeTab));
    }
  }, [activeTab]);

  // FAZ 1 + FAZ 7: Master Shared Visualization State (Symbol, Timeframe, Shared Candles & Cross-Panel Event Sync)
  const [activeSymbol, setActiveSymbol] = useState<ReplaySymbol>("BTCUSDT");
  const [activeInterval, setActiveInterval] = useState<ReplayInterval>("1m");
  const [activeCandles, setActiveCandles] = useState<HistoricalCandle[]>([]);
  const [focusedTimeSec, setFocusedTimeSec] = useState<number | null>(null);
  const [crosshairTimeSec, setCrosshairTimeSec] = useState<number | null>(null);
  const [chartSplitMode, setChartSplitMode] = useState<"65" | "75" | "100">("65");
  const [telemetryOpen, setTelemetryOpen] = useState<boolean>(false);
  const [wsMsgsPerSec, setWsMsgsPerSec] = useState<number>(0);
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setClockNowMs(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  const handleFocusChartTimestamp = useCallback(
    (timeSec: number, targetSymbol?: ReplaySymbol) => {
      if (targetSymbol) setActiveSymbol(targetSymbol);
      setFocusedTimeSec(timeSec);
      if (activeTab !== "market") {
        navigateToRoom("market");
      }
    },
    [activeTab, navigateToRoom]
  );

  const [ticks, setTicks] = useState<Record<string, PriceTick>>({});
  const [binanceConnected, setBinanceConnected] = useState(false);
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [workerHealthy, setWorkerHealthy] = useState<boolean | null>(null);

  const [traders, setTraders] = useState<TraderRow[]>([]);
  const [debtRows, setDebtRows] = useState<DebtRow[]>([]);
  const [positionRows, setPositionRows] = useState<PositionRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [snapshots, setSnapshots] = useState<EquitySnapshotRow[]>([]);
  const [fundingSnapshots, setFundingSnapshots] = useState<MarketFundingRow[]>([]);

  // Real Binance !forceOrder@arr Liquidation Show state (Ece)
  const [liquidations, setLiquidations] = useState<LiveLiquidationItem[]>([]);
  const [liqStats, setLiqStats] = useState<LiqStats>({
    cumulativeUsdt: 0,
    eventCount: 0,
    impactCount: 0,
    whaleCount: 0,
  });
  const [microShakeActive, setMicroShakeActive] = useState(false);
  const [flashingTraderIds, setFlashingTraderIds] = useState<Record<string, number>>({});

  // Tur 2: Tuncay Live Quotes + Bülent Mahalle Kupası state
  const [liveQuotes, setLiveQuotes] = useState<LiveMarketQuote[]>([]);
  const [cupSession, setCupSession] = useState<ActiveCupSession | null>(() =>
    loadSavedCupSession()
  );
  const [fitilStats, setFitilStats] = useState<FitilStats>(() => loadFitilStats());
  const cancelledRoundsRef = useRef<number>(0);

  // Wave 4B & 4C: Patron Career, 6th Seat Live Arena & Realtime Kahvehane Presence
  const [patronCareer, setPatronCareer] = useState<PatronCareerState>(() => loadPatronCareer());
  const [playerSeat, setPlayerSeat] = useState<PlayerSeatState>(() => loadPlayerSeat());
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [roomReactions, setRoomReactions] = useState<RoomReactionEvent[]>([]);
  const roomCtrlRef = useRef<ReturnType<typeof connectKahvehaneRoom> | null>(null);
  const tickHistoryRef = useRef<TickHistoryRing | null>(null);
  if (!tickHistoryRef.current) {
    tickHistoryRef.current = new TickHistoryRing();
  }
  const clientIdRef = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `k-${crypto.randomUUID().slice(0, 12)}`
      : `k-${Date.now().toString(36)}`
  );

  // Controls & settings (Hayri + Ece + Visual Revolution CRT & Command FX Matrix)
  const [sfxOn, setSfxOn] = useState<boolean>(() => isSfxEnabled());
  const [ttsOn, setTtsOn] = useState<boolean>(() => isTtsEnabled());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const [shakeOn, setShakeOn] = useState<boolean>(() => isShakeEnabled());
  const [crtOn, setCrtOn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("tefeci_crt_scanlines") === "1";
    } catch {
      return false;
    }
  });
  const [goldShockwaveKey, setGoldShockwaveKey] = useState<number>(0);
  const [crimsonOverdriveActive, setCrimsonOverdriveActive] = useState<boolean>(false);
  const [slotFlashKey, setSlotFlashKey] = useState<number>(0);
  const [cyberGlitchKey, setCyberGlitchKey] = useState<number>(0);
  const [cyberGlitchActive, setCyberGlitchActive] = useState<boolean>(false);
  const [kahvehaneFxEvents, setKahvehaneFxEvents] = useState<KahvehaneFxEvent[]>([]);
  const fxIdRef = useRef<number>(0);
  const glitchTimerRef = useRef<number | null>(null);

  const triggerCyberGlitch = useCallback(() => {
    if (!shakeOnRef.current) return;
    setCyberGlitchKey((k) => k + 1);
    setCyberGlitchActive(true);
    if (glitchTimerRef.current) window.clearTimeout(glitchTimerRef.current);
    glitchTimerRef.current = window.setTimeout(() => {
      setCyberGlitchActive(false);
    }, 640);
  }, []);

  const triggerKahvehaneFx = useCallback(
    (type: "enforcer" | "collect", traderId: string, amount?: number) => {
      fxIdRef.current += 1;
      const ev: KahvehaneFxEvent = {
        id: fxIdRef.current,
        type,
        traderId,
        amount,
        createdAtMs: Date.now(),
      };
      setKahvehaneFxEvents((prev) => [...prev.slice(-6), ev]);
      cinematicDirector.emit({
        kind: type === "enforcer" ? "enforcer_dispatch" : "debt_collect",
        traderId,
        amountUsd: amount,
      });
    },
    []
  );

  // Drawers & overlays
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanModalTrader, setLoanModalTrader] = useState<TraderVoiceId>("selo");
  const [ledgerSheetOpen, setLedgerSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  // TODO-VIS-006: ODA 01 modular 3-tab intelligence deck & right-rail liquidation view
  const [marketSubTab, setMarketSubTab] = useState<"flow" | "positions" | "radar">("flow");
  const [liqPanelTab, setLiqPanelTab] = useState<"market" | "sim">("market");
  // TODO-VIS-005: ODA 04 3-drawer vault switcher (eliminates 9,900px vertical stack)
  const [vaultDrawer, setVaultDrawer] = useState<"wanted" | "career" | "ledger">("wanted");

  const [triggerBusy, setTriggerBusy] = useState(false);
  const [liqFlashKey, setLiqFlashKey] = useState<number>(0);
  const [whaleFlashKey, setWhaleFlashKey] = useState<number>(0);
  const [whalePanicActive, setWhalePanicActive] = useState<boolean>(false);
  const [whaleBannerText, setWhaleBannerText] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Refs that prevent WebSocket teardown on state updates & eliminate Math.random()
  const toastIdRef = useRef<number>(0);
  const enteredRef = useRef<boolean>(entered);
  enteredRef.current = entered;
  const shakeOnRef = useRef<boolean>(shakeOn);
  shakeOnRef.current = shakeOn;
  const openPositionsRef = useRef<OpenPosition[]>([]);
  const lastQuoteMsRef = useRef<number>(0);
  const lastDebtQuoteByTraderRef = useRef<Record<string, number>>({});
  const momentumAnchorRef = useRef<Record<string, { price: number; tsMs: number }>>({});
  const cupSessionRef = useRef<ActiveCupSession | null>(cupSession);
  cupSessionRef.current = cupSession;

  const lastSeenEventIdRef = useRef<number>(0);
  const initializedEventsRef = useRef<boolean>(false);
  const lastWhaleAlertMsRef = useRef<number>(0);
  const lastShakeMsRef = useRef<number>(0);
  const lastImpactToastMsRef = useRef<number>(0);
  const whalePanicTimerRef = useRef<number | null>(null);
  const microShakeTimerRef = useRef<number | null>(null);

  const addToast = useCallback(
    (title: string, message: string, tone: ToastItem["tone"] = "info") => {
      toastIdRef.current += 1;
      const id = toastIdRef.current;
      setToasts((prev) => [...prev.slice(-2), { id, title, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Real $1M+ Whale Liquidation Manipulator (only triggered by real !forceOrder@arr or backend WHALE_ALERT)
  const triggerWhaleManipulator = useCallback(
    (symbol: string, notionalUsdt: number, customMsg?: string) => {
      const now = Date.now();
      if (now - lastWhaleAlertMsRef.current < 8000) return;
      lastWhaleAlertMsRef.current = now;

      const notionalM = (notionalUsdt / 1_000_000).toFixed(2);
      const banner =
        customMsg ||
        `${symbol} üzerinde $${notionalM}M tek seferde likide oldu! Selo Roket kan kokusunu aldı, faiz baskısı zirvede!`;

      setWhaleFlashKey(now);
      cinematicDirector.emit({ kind: "whale_hit", traderId: "tefeci", symbol, amountUsd: notionalUsdt });
      hapticLong();
      playWhaleAlertSiren();
      speakAs(
        "tefeci",
        "Balina emir tahtasını yardı geçti! Faizleri yukarı çekin, bu gece kahvehanede hesaplar kabarıyor!",
        { priority: 0, eventKind: "whale_alert" }
      );

      setWhaleBannerText(banner);
      setWhalePanicActive(true);
      if (whalePanicTimerRef.current) {
        window.clearTimeout(whalePanicTimerRef.current);
      }
      whalePanicTimerRef.current = window.setTimeout(() => {
        setWhalePanicActive(false);
      }, 15_000);

      fireConfetti({
        particleCount: 110,
        spread: 100,
        origin: { y: 0.45 },
        colors: ["#dc2626", "#ef4444", "#f59e0b"],
      });
      addToast(`BALİNA PATLADI! ($${notionalM}M ${symbol})`, banner, "danger");
    },
    [addToast]
  );

  // FAZ 7: Consolidated Real Binance Futures WebSockets:
  //   1) Shared binanceStreamHub -> multiplexed bookTicker + depth20@500ms (BTC/ETH/SOL)
  //   2) /market/stream -> live all-market !forceOrder@arr liquidations
  useEffect(() => {
    let closed = false;
    let marketWs: WebSocket | null = null;
    let marketRetryTimer: number | null = null;

    const unsubStatus = binanceStreamHub.subscribeStatus((tel) => {
      setBinanceConnected(tel.connected);
      setWsMsgsPerSec(tel.msgsPerSec);
    });

    const unsubBook = binanceStreamHub.subscribeBookTicker((tick) => {
      const { symbol: sym, mid, tsMs: now } = tick;
      tickHistoryRef.current?.push(sym, mid);
      setTicks((prev) => ({
        ...prev,
        [sym]: {
          price: mid,
          prevPrice: prev[sym]?.price ?? mid,
          updatedAtMs: now,
        },
      }));

      // Tuncay: 15-second live bookTicker momentum quote detector (zero randomness)
      const anchor = momentumAnchorRef.current[sym];
      if (!anchor) {
        momentumAnchorRef.current[sym] = { price: mid, tsMs: now };
      } else {
        const pctChange = ((mid - anchor.price) / anchor.price) * 100;
        if (Math.abs(pctChange) >= 0.12) {
          const quote = evaluateMomentumQuote({
            symbol: sym,
            livePrice: mid,
            pctChange15s: pctChange,
            connected: true,
            lastTickAgeMs: 0,
            nowMs: now,
            lastQuoteMs: lastQuoteMsRef.current,
          });
          if (quote) {
            lastQuoteMsRef.current = now;
            setLiveQuotes((prev) => [quote, ...prev].slice(0, 15));
          }
          momentumAnchorRef.current[sym] = { price: mid, tsMs: now };
        } else if (now - anchor.tsMs >= 15_000) {
          momentumAnchorRef.current[sym] = { price: mid, tsMs: now };
        }
      }
    });

    const connectMarket = () => {
      if (closed) return;
      marketWs = new WebSocket(BINANCE_MARKET_WSS);

      marketWs.onclose = () => {
        if (!closed) {
          marketRetryTimer = window.setTimeout(connectMarket, 2500);
        }
      };

      marketWs.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const stream: string = msg.stream ?? "";
          const d = msg.data ?? msg;

          if (
            stream === "!forceOrder@arr" ||
            stream.endsWith("@forceOrder") ||
            d?.e === "forceOrder"
          ) {
            const item = parseForceOrderFrame(d?.o);
            if (!item) return;

            setLiquidations((prev) => [item, ...prev].slice(0, 32));
            setLiqStats((prev) => ({
              cumulativeUsdt: prev.cumulativeUsdt + item.notionalUsdt,
              eventCount: prev.eventCount + 1,
              impactCount:
                prev.impactCount + (item.tier === "impact" || item.tier === "whale" ? 1 : 0),
              whaleCount: prev.whaleCount + (item.tier === "whale" ? 1 : 0),
            }));

            // Tuncay: Real !forceOrder@arr liquidation quote trigger
            const liqNow = Date.now();
            const liqQuote = evaluateLiquidationQuote({
              symbol: item.symbol,
              liquidatedSide: item.liquidatedSide,
              notionalUsdt: item.notionalUsdt,
              price: item.price,
              nowMs: liqNow,
              lastQuoteMs: lastQuoteMsRef.current,
            });
            if (liqQuote) {
              lastQuoteMsRef.current = liqNow;
              setLiveQuotes((prev) => [liqQuote, ...prev].slice(0, 15));
            }

            if (!enteredRef.current) return;

            const now = Date.now();

            // Tier 2 ($100K+) & Tier 3 ($1M+): micro-shake + affected trader red flash + haptic + Wave 6B local alert
            if (item.tier === "impact" || item.tier === "whale") {
              pwaNotifications.sendLocalAlert(
                "whale",
                `Balina Likidasyonu: ${item.symbol.replace("USDT", "")} ${item.liquidatedSide}`,
                `$${Math.round(item.notionalUsdt).toLocaleString("en-US")} tutarında pozisyon $${item.price.toFixed(2)} seviyesinde patladı!`,
                { usdAmount: item.notionalUsdt }
              );
              if (shakeOnRef.current && now - lastShakeMsRef.current >= SHAKE_COOLDOWN_MS) {
                lastShakeMsRef.current = now;
                setMicroShakeActive(true);
                if (microShakeTimerRef.current) {
                  window.clearTimeout(microShakeTimerRef.current);
                }
                microShakeTimerRef.current = window.setTimeout(() => {
                  setMicroShakeActive(false);
                }, 220);
              }

              // Flash trader cards currently holding an open position on this liquidated symbol
              const affectedTraderIds = Array.from(
                new Set(
                  openPositionsRef.current
                    .filter((p) => p.symbol.toUpperCase() === item.symbol)
                    .map((p) => p.traderId)
                )
              );
              if (affectedTraderIds.length > 0) {
                setFlashingTraderIds((prev) => {
                  const next = { ...prev };
                  affectedTraderIds.forEach((tid) => {
                    next[tid] = now;
                  });
                  return next;
                });
                window.setTimeout(() => {
                  setFlashingTraderIds((prev) => {
                    const next = { ...prev };
                    affectedTraderIds.forEach((tid) => {
                      if (next[tid] === now) delete next[tid];
                    });
                    return next;
                  });
                }, 950);
              }

              if (item.tier === "impact") {
                hapticShort();
                if (now - lastImpactToastMsRef.current >= 4500) {
                  lastImpactToastMsRef.current = now;
                  addToast(
                    `Sert Likidasyon (${formatCompactUsd(item.notionalUsdt)})`,
                    `${item.symbol} ${item.liquidatedSide} pozisyonu $${item.price.toFixed(item.price < 10 ? 4 : 2)} seviyesinde patladı.`,
                    "danger"
                  );
                }
              } else {
                triggerWhaleManipulator(item.symbol, item.notionalUsdt);
              }
            }
          }
        } catch {
          // Ignore malformed WS frame
        }
      };
    };

    connectMarket();
    return () => {
      closed = true;
      unsubStatus();
      unsubBook();
      tickHistoryRef.current?.dispose();
      if (marketRetryTimer) window.clearTimeout(marketRetryTimer);
      if (microShakeTimerRef.current) window.clearTimeout(microShakeTimerRef.current);
      if (whalePanicTimerRef.current) window.clearTimeout(whalePanicTimerRef.current);
      marketWs?.close();
    };
  }, [addToast, triggerWhaleManipulator]);

  // Sinan: Poll real Frankfurt Cloud Worker /health (fallback to relative /health in local dev)
  useEffect(() => {
    if (!entered) return;
    let active = true;
    const healthUrl = getCloudWorkerHealthUrl() ?? "/health";

    const pollHealth = async () => {
      try {
        const res = await fetch(healthUrl, { cache: "no-store" });
        if (!active) return;
        if (!res.ok) {
          setWorkerHealthy(false);
          return;
        }
        const payload = await res.json().catch(() => null);
        if (!active) return;
        setWorkerHealthy(payload?.status === "ok" || res.ok);
      } catch {
        if (active) setWorkerHealthy(false);
      }
    };

    pollHealth();
    const timer = window.setInterval(pollHealth, 12_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [entered]);

  // Supabase Realtime subscriptions for all 5 tables
  useEffect(() => {
    if (!entered) return;

    const unsubTraders = subscribeTable<TraderRow>("traders", setTraders, {
      orderBy: { column: "id", ascending: true },
      onStatusChange: setSupabaseConnected,
    });

    const unsubDebts = subscribeTable<DebtRow>("debts", setDebtRows, {
      orderBy: { column: "due_date_ms", ascending: true },
    });

    const unsubPositions = subscribeTable<PositionRow>("positions", setPositionRows, {
      orderBy: { column: "created_at", ascending: false },
      limit: 150,
    });

    const unsubSnapshots = subscribeTable<EquitySnapshotRow>(
      "equity_snapshots",
      setSnapshots,
      {
        orderBy: { column: "ts_ms", ascending: false },
        limit: 90,
        pollMs: 6000,
      }
    );

    const unsubFunding = subscribeTable<MarketFundingRow>(
      "market_funding_snapshots",
      setFundingSnapshots,
      {
        orderBy: { column: "symbol", ascending: true },
        pollMs: 10_000,
      }
    );

    const unsubEvents = subscribeTable<EventRow>(
      "events",
      (rows) => {
        setEvents(rows);
        if (rows.length === 0) return;

        const maxId = Math.max(...rows.map((r) => r.id));
        if (!initializedEventsRef.current) {
          initializedEventsRef.current = true;
          lastSeenEventIdRef.current = maxId;
          return;
        }

        const fresh = rows
          .filter((r) => r.id > lastSeenEventIdRef.current)
          .sort((a, b) => a.id - b.id);
        if (fresh.length === 0) return;
        lastSeenEventIdRef.current = maxId;

        fresh.forEach((ev) => {
          const speakerId = (
            ["selo", "mehmet", "nuri", "kemal", "sevil"].includes(ev.trader_id ?? "")
              ? ev.trader_id
              : "tefeci"
          ) as TraderVoiceId;

          if (ev.type === "WHALE_ALERT") {
            const sym = String(ev.payload?.symbol ?? "BTCUSDT");
            const notional = Number(ev.payload?.notional_usdt ?? 1_000_000);
            triggerCyberGlitch();
            triggerWhaleManipulator(sym, notional, ev.message);
          } else if (ev.type === "LIQUIDATION") {
            setLiqFlashKey(Date.now());
            cinematicDirector.emit({ kind: "liquidation", traderId: speakerId });
            // High-leverage (Selo Roket / Fitilci Mehmet / >=50x) Cyberpunk Glitch FX!
            const lev = Number(ev.payload?.leverage ?? 0);
            if (speakerId === "selo" || speakerId === "mehmet" || lev >= 50) {
              triggerCyberGlitch();
            }
            hapticLong();
            playLiquidationSiren();
            fireConfetti({
              particleCount: 100,
              spread: 90,
              origin: { y: 0.55 },
              colors: ["#ef4444", "#f59e0b", "#10b981"],
            });
            speakStreetEvent(
              speakerId,
              "liquidation",
              Math.abs(Number(ev.payload?.pnl ?? ev.id)),
              true
            );
            addToast("LİKİDASYON!", ev.message, "danger");
          } else if (ev.type === "OPEN_POSITION") {
            playTradeOpen();
            if (ev.message.toLowerCase().includes("tilt") || ev.message.toLowerCase().includes("hata")) {
              speakStreetEvent(speakerId, "tilt_revenge", ev.id + Number(ev.payload?.entry_price ?? 0));
            }
            addToast("Yeni Canlı Pozisyon", ev.message, "info");
          } else if (ev.type === "CLOSE_POSITION") {
            const pnl = Number(ev.payload?.pnl ?? 0);
            if (pnl >= 0) {
              playCashRegister();
              if ((speakerId === "selo" && pnl >= 40) || pnl >= 120) {
                triggerCyberGlitch();
              }
              if (pnl >= 15) {
                speakStreetEvent(speakerId, "big_profit", ev.id + pnl, true);
              }
            } else if (pnl <= -15) {
              if (speakerId === "selo" && pnl <= -60) {
                triggerCyberGlitch();
              }
              speakStreetEvent(speakerId, "big_loss", ev.id + Math.abs(pnl), true);
            }
            addToast("Pozisyon Kapandı", ev.message, pnl >= 0 ? "success" : "danger");
          } else if (ev.type === "COMPOUND") {
            speakStreetEvent("tefeci", "debt_pressure", ev.id + Number(ev.payload?.principal ?? 0));
            addToast("Bileşik Faiz İşledi", ev.message, "gold");
          } else if (ev.type === "SYSTEM" && ev.trader_id !== "tefeci") {
            addToast("Tahsilat Güncellemesi", ev.message, "gold");
          }
        });
      },
      {
        orderBy: { column: "id", ascending: false },
        limit: 60,
        pollMs: 3000,
      }
    );

    return () => {
      unsubTraders();
      unsubDebts();
      unsubPositions();
      unsubSnapshots();
      unsubFunding();
      unsubEvents();
    };
  }, [entered, addToast, triggerWhaleManipulator, triggerCyberGlitch]);

  const livePrices = useMemo(() => {
    const out: Record<string, number> = {};
    Object.entries(ticks).forEach(([k, v]) => {
      out[k] = v.price;
    });
    return out;
  }, [ticks]);

  const traderMap = useMemo(() => {
    const m: Record<string, TraderRow> = {};
    traders.forEach((t) => {
      m[t.id] = t;
    });
    return m;
  }, [traders]);

  const {
    openPositions,
    closedLedger,
    openPnlByTrader,
    openCountByTrader,
    lockedMarginByTrader,
    totalUnrealizedPnl,
    lockedMargin,
  } = useMemo(() => {
    const openList: OpenPosition[] = [];
    const closedList: LedgerEntry[] = [];
    const pnlMap: Record<string, number> = {};
    const countMap: Record<string, number> = {};
    const lockedMap: Record<string, number> = {};
    let sumUnrealized = 0;
    let sumLocked = 0;

    positionRows.forEach((row) => {
      const nickname =
        traderMap[row.trader_id]?.nickname ?? TRADER_NAMES[row.trader_id] ?? row.trader_id;
      if (row.status === "open") {
        const pos: OpenPosition = {
          positionId: row.id,
          traderId: row.trader_id,
          nickname,
          symbol: row.symbol,
          side: row.side,
          entryPrice: Number(row.entry_price),
          qty: Number(row.qty),
          leverage: Number(row.leverage),
          isolatedMargin: Number(row.isolated_margin),
          liquidationPrice: Number(row.liquidation_price),
          stopLoss: row.stop_loss !== null ? Number(row.stop_loss) : null,
          takeProfit: row.take_profit !== null ? Number(row.take_profit) : null,
          reasonEntry: row.reason_entry ?? "",
        };
        openList.push(pos);
        const cur = livePrices[pos.symbol] ?? pos.entryPrice;
        const upnl =
          pos.side === "LONG"
            ? (cur - pos.entryPrice) * pos.qty
            : (pos.entryPrice - cur) * pos.qty;
        sumUnrealized += upnl;
        sumLocked += pos.isolatedMargin;
        pnlMap[pos.traderId] = (pnlMap[pos.traderId] ?? 0) + upnl;
        countMap[pos.traderId] = (countMap[pos.traderId] ?? 0) + 1;
        lockedMap[pos.traderId] = (lockedMap[pos.traderId] ?? 0) + pos.isolatedMargin;
      } else {
        closedList.push({
          positionId: row.id,
          traderId: row.trader_id,
          nickname,
          symbol: row.symbol,
          side: row.side,
          leverage: Number(row.leverage),
          entryPrice: Number(row.entry_price),
          exitPrice: row.exit_price !== null ? Number(row.exit_price) : null,
          netPnl: Number(row.pnl ?? 0),
          reasonEntry: row.reason_entry ?? "",
          reasonExit: row.log_reason || "Kapatıldı",
          mood: row.mood || "focused",
          closedAtMs: row.closed_at_ms ? Number(row.closed_at_ms) : null,
        });
      }
    });

    return {
      openPositions: openList,
      closedLedger: closedList,
      openPnlByTrader: pnlMap,
      openCountByTrader: countMap,
      lockedMarginByTrader: lockedMap,
      totalUnrealizedPnl: sumUnrealized,
      lockedMargin: sumLocked,
    };
  }, [positionRows, traderMap, livePrices]);

  openPositionsRef.current = openPositions;

  const urgentDebts: UrgentDebt[] = useMemo(
    () =>
      debtRows
        .filter((d) => d.status === "aktif" || d.status === "gecikti")
        .map((d) => {
          const tr = traderMap[d.trader_id];
          const parsedCreated = d.created_at ? Date.parse(d.created_at) : NaN;
          return {
            debtId: d.id,
            traderId: d.trader_id,
            nickname: tr?.nickname ?? TRADER_NAMES[d.trader_id] ?? d.trader_id,
            owedUsdt: Math.max(0, Number(d.principal) - Number(d.total_repaid ?? 0)),
            interestRate: Number(d.interest_rate ?? 0.08),
            dueDateMs: Number(d.due_date_ms),
            createdAtMs: Number.isFinite(parsedCreated) ? parsedCreated : undefined,
            status: d.status,
            enforcerCount: Number(d.enforcer_count ?? 0),
            traderBalance: Number(tr?.balance ?? 0),
            traderMood: tr?.mood,
            fearTradesRemaining: Number(tr?.fear_trades_remaining ?? 0),
            realizedPnl: Number(tr?.realized_pnl ?? 0),
          };
        }),
    [debtRows, traderMap]
  );

  // Live aggregate metrics
  const totalOwed = urgentDebts.reduce((acc, d) => acc + d.owedUsdt, 0);
  const overdueCount = urgentDebts.filter(
    (d) => d.status === "gecikti" || d.dueDateMs <= Date.now()
  ).length;
  const totalCollected = debtRows.reduce((acc, d) => acc + Number(d.total_repaid ?? 0), 0);
  const totalAccruedInterest = debtRows.reduce(
    (acc, d) =>
      acc + Math.max(0, Number(d.principal) - Number(d.initial_principal ?? d.principal)),
    0
  );
  const totalLiquidations = traders.reduce((acc, t) => acc + Number(t.liquidation_count ?? 0), 0);
  const tefeciProfit = totalAccruedInterest + totalCollected * 0.25 + totalLiquidations * 62.5;
  const totalTraderEquity =
    traders.reduce((acc, t) => acc + Number(t.balance ?? 0), 0) +
    lockedMargin +
    totalUnrealizedPnl;

  const handleSignOutAccount = useCallback(async () => {
    const result = await authSession.signOut();
    if (result.ok) {
      addToast(
        "Hesaptan çıkıldı",
        "Artık misafir olarak oynuyorsun — ilerleme yalnızca bu cihazda kalır.",
        "info"
      );
      setEntered(false);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }
    addToast("Çıkış yapılamadı", result.error, "danger");
  }, [authSession, addToast]);

  const handleEnterNeighborhood = async () => {
    unlockSfx();
    unlockAudio();
    if (loadedAmbientAudio) {
      loadedAmbientAudio.resumeIfEnabled();
    } else if (isAmbientAudioStoredOn()) {
      void loadAmbientAudio().then((ambientAudio) => ambientAudio.resumeIfEnabled());
    }
    hapticMedium();
    playCashRegister();
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore denial
      }
    }
    setEntered(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    speakStreetEvent("tefeci", "enter_neighborhood", Date.now());
  };

  const handleTriggerPulse = async (traderId?: TraderVoiceId, nickname?: string) => {
    if (triggerBusy) return;
    setTriggerBusy(true);
    hapticShort();
    playClick();
    if (shakeOnRef.current) {
      setCrimsonOverdriveActive(true);
      window.setTimeout(() => setCrimsonOverdriveActive(false), 520);
    }
    await pushCommand(
      "TRIGGER_TEST_TRADE",
      traderId ?? "",
      nickname
        ? `${nickname} için canlı orderbook piyasa girişi kışkırtıldı!`
        : "Mahalle piyasası kışkırtıldı — canlı orderbook sinyaliyle işlem açılıyor!",
      traderId ? { trader_id: traderId } : {}
    );
    addToast(
      "Kışkırtma Emri Gönderildi",
      nickname
        ? `${nickname} canlı orderbook yönüyle tahtaya sürülüyor...`
        : "Bir bot canlı Binance orderbook dengesiyle işleme giriyor...",
      "info"
    );
    window.setTimeout(() => setTriggerBusy(false), 1400);
  };

  const handleCollectFromTrader = (trader: TraderRow, debt: DebtRow) => {
    const owed = Math.max(0, Number(debt.principal) - Number(debt.total_repaid ?? 0));
    const bal = Number(trader.balance ?? 0);
    const amount = Math.round(Math.min(bal * 0.5, owed) * 100) / 100;
    if (amount <= 0) {
      addToast("Bakiye Yetersiz", `${trader.nickname} kasasında tahsil edilecek nakit yok.`, "danger");
      return;
    }
    hapticMedium();
    playCashRegister();
    setSlotFlashKey((k) => k + 1);
    triggerKahvehaneFx("collect", trader.id, amount);
    recordPatronAction("collect_debt", 1);
    speakStreetEvent("tefeci", "debt_pressure", amount + bal);
    pushCommand(
      "COLLECT_DEBT",
      trader.id,
      `${trader.nickname} hesabından $${amount.toFixed(2)} hızlı tahsilat emri!`,
      { debt_id: debt.id, amount }
    );
    addToast(
      "Tahsilat Emri Gönderildi",
      `${trader.nickname} kasasından $${amount.toFixed(2)} çekiliyor.`,
      "success"
    );
  };

  const handleToggleCrt = () => {
    const next = !crtOn;
    setCrtOn(next);
    try {
      window.localStorage.setItem("tefeci_crt_scanlines", next ? "1" : "0");
    } catch {
      // Ignore storage failures
    }
    hapticShort();
    playClick();
  };

  const handleToggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    setSfxEnabled(next);
    hapticShort();
    if (next) playClick();
  };

  const handleToggleTts = () => {
    const next = !ttsOn;
    setTtsOn(next);
    setTtsEnabled(next);
    hapticShort();
    playClick();
  };

  const handleToggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next) hapticShort();
    playClick();
  };

  const handleToggleShake = () => {
    const next = !shakeOn;
    setShakeOn(next);
    setShakeEnabled(next);
    hapticShort();
    playClick();
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportLedgerJson = (rows: LedgerEntry[]) => {
    playClick();
    downloadFile(
      "tefeci-intikam-defteri.json",
      JSON.stringify(rows, null, 2),
      "application/json"
    );
  };

  const handleExportLedgerMd = (rows: LedgerEntry[]) => {
    playClick();
    const md = [
      "# TEFECİ İNTİKAM DEFTERİ — CANLI RAPOR",
      "",
      `Toplam Kayıt: **${rows.length}**`,
      "",
      "| Trader | Coin | Giriş → Çıkış | Net PnL | Giriş Nedeni | Çıkış / Batış Nedeni |",
      "|---|---|---|---:|---|---|",
      ...rows.map(
        (l) =>
          `| ${l.nickname} | ${l.symbol} ${l.side} ${l.leverage}x | $${l.entryPrice.toFixed(2)} → ${l.exitPrice ? `$${l.exitPrice.toFixed(2)}` : "-"} | ${l.netPnl >= 0 ? "+" : ""}${l.netPnl.toFixed(2)}$ | ${l.reasonEntry} | ${l.reasonExit} |`
      ),
    ].join("\n");
    downloadFile("tefeci-zarar-raporu.md", md, "text/markdown");
  };

  // Tuncay + Rıza: Real active debt-pressure quote check every 20s (zero randomness)
  useEffect(() => {
    if (!entered) return;
    const checkDebtQuotes = () => {
      const now = Date.now();
      for (const d of debtRows) {
        if (d.status !== "aktif" && d.status !== "gecikti") continue;
        const lastForTrader = lastDebtQuoteByTraderRef.current[d.trader_id] ?? 0;
        if (now - lastForTrader < 60_000) continue;

        const trader = traderMap[d.trader_id];
        const createdAtMs = d.created_at
          ? Date.parse(d.created_at) || d.due_date_ms - 600_000
          : d.due_date_ms - 600_000;
        const traderEquity = Math.max(
          0,
          Number(trader?.balance ?? 0) + Number(openPnlByTrader[d.trader_id] ?? 0)
        );
        const endurance = computeDebtEndurance({
          principal: Number(d.principal),
          totalRepaid: Number(d.total_repaid ?? 0),
          interestRate: Number(d.interest_rate ?? 0.08),
          compoundingPeriodS: Number(d.compounding_period_s ?? 300),
          createdAtMs,
          dueDateMs: Number(d.due_date_ms),
          nowMs: now,
          traderEquity,
          enforcerCount: Number(d.enforcer_count ?? 0),
          status: d.status,
        });
        const q = evaluateDebtPressureQuote({
          nickname: trader?.nickname ?? TRADER_NAMES[d.trader_id] ?? d.trader_id,
          endurance,
          nowMs: now,
          lastQuoteMs: lastQuoteMsRef.current,
        });
        if (q) {
          lastQuoteMsRef.current = now;
          lastDebtQuoteByTraderRef.current[d.trader_id] = now;
          setLiveQuotes((prev) => [q, ...prev].slice(0, 15));
          break;
        }
      }
    };
    const timer = window.setInterval(checkDebtQuotes, 20_000);
    return () => window.clearInterval(timer);
  }, [entered, debtRows, traderMap, openPnlByTrader]);

  // Bülent: Automatically sync Fitil Avı settled stats into active Mahalle Kupası
  const handleFitilStatsChange = useCallback((nextStats: FitilStats) => {
    setFitilStats(nextStats);
    const activeCup = cupSessionRef.current;
    if (activeCup) {
      syncCupParticipantStats({
        cupCode: activeCup.code,
        nickname: activeCup.nickname,
        stats: nextStats,
        cancelledCount: cancelledRoundsRef.current,
      });
    }
  }, []);

  const handleFitilRoundCancelled = useCallback(() => {
    cancelledRoundsRef.current += 1;
  }, []);

  // All hooks MUST execute unconditionally BEFORE any early return (prevents React error #310)
  const kahvehanePositions = useMemo(
    () =>
      openPositions.map((p) => ({
        traderId: p.traderId,
        symbol: p.symbol,
        side: p.side,
        leverage: p.leverage,
        marginUsdt: p.isolatedMargin,
      })),
    [openPositions]
  );

  const liveEquityPoint = useMemo(
    () => ({
      tefeci_profit: tefeciProfit,
      total_debt_owed: totalOwed,
      total_trader_equity: totalTraderEquity,
      total_unrealized_pnl: totalUnrealizedPnl,
    }),
    [tefeciProfit, totalOwed, totalTraderEquity, totalUnrealizedPnl]
  );

  // Wave 4B: Subscribe to Patron Career updates & celebrate mission / rank unlocks
  useEffect(() => {
    return subscribePatronCareer((res) => {
      setPatronCareer(res.state);
      if (res.rankedUpTo) {
        playCashRegister();
        fireConfetti({ particleCount: 55, spread: 68, origin: { y: 0.7 } });
        addToast(
          `Rütbe Atladın: ${res.rankedUpTo.title}!`,
          `Tefeci kariyerin ${res.state.xp} XP'ye ulaştı. Yeni rütbe mührün açıldı!`,
          "gold"
        );
      } else if (res.completedMissionTitle) {
        addToast(
          "Günlük Görev Tamamlandı!",
          `${res.completedMissionTitle} (+${res.xpEarned} XP)`,
          "success"
        );
      }
    });
  }, [addToast]);

  // Wave 4C: Connect to real Supabase Realtime Kahvehane Presence & Reactions room
  useEffect(() => {
    if (!entered) return;
    const ctrl = connectKahvehaneRoom({
      clientId: clientIdRef.current,
      nickname: playerSeat.nickname || "Misafir Reis",
      onPresence: (snap) => setOnlineCount(snap.onlineCount),
      onReaction: (ev) => {
        setRoomReactions((prev) => [ev, ...prev].slice(0, 6));
      },
    });
    roomCtrlRef.current = ctrl;
    const prune = window.setInterval(() => {
      const cutoff = Date.now() - 4500;
      setRoomReactions((prev) => prev.filter((r) => r.createdAtMs > cutoff));
    }, 1000);
    return () => {
      window.clearInterval(prune);
      ctrl.disconnect();
      roomCtrlRef.current = null;
    };
  }, [entered]);

  // Wave 4C: Real-price isolated liquidation monitor for 6th Seat player positions
  useEffect(() => {
    if (playerSeat.positions.length === 0) return;
    const { next, liquidated } = checkPlayerLiquidations(playerSeat, livePrices);
    if (liquidated.length > 0) {
      savePlayerSeat(next);
      setPlayerSeat(next);
      playLiquidationSiren();
      hapticLong();
      speakStreetEvent("tefeci", "liquidation", livePrices.BTCUSDT || 60000, true);
      liquidated.forEach((pos) => {
        addToast(
          `6. Koltuk LİKİT! (${pos.symbol})`,
          `${pos.side} ${pos.leverage}x pozisyonun $${pos.liquidationPrice.toFixed(2)} seviyesinde patladı.`,
          "danger"
        );
      });
    }
  }, [livePrices, playerSeat, addToast]);

  const playerSeatTotals = useMemo(
    () => computePlayerSeatTotals(playerSeat, livePrices),
    [playerSeat, livePrices]
  );

  const [dossierTraderId, setDossierTraderId] = useState<TraderVoiceId | null>(null);

  const dossierTrader = useMemo(
    () => (dossierTraderId ? traders.find((t) => t.id === dossierTraderId) ?? null : null),
    [dossierTraderId, traders]
  );

  const playerSeatSummary = useMemo(
    () => ({
      seated: playerSeat.seated,
      nickname: playerSeat.nickname,
      avatarId: playerSeat.avatarId,
      totalEquity: playerSeatTotals.totalEquity,
      openPnl: playerSeatTotals.openPnl,
      openCount: playerSeat.positions.length,
    }),
    [
      playerSeat.seated,
      playerSeat.nickname,
      playerSeat.avatarId,
      playerSeat.positions.length,
      playerSeatTotals,
    ]
  );

  const handleChangePlayerAvatar = useCallback(
    (avatarId: PlayerAvatarId) => {
      const next: PlayerSeatState = {
        ...playerSeat,
        avatarId,
      };
      savePlayerSeat(next);
      setPlayerSeat(next);
      playClick();
    },
    [playerSeat]
  );

  // TODO-VIS-018: single shared scroll bridge into the 2.5D kahvehane stage
  const scrollKahvehaneStageIntoView = useCallback(() => {
    if (typeof document === "undefined") return;
    const stage = document.querySelector<HTMLElement>(
      '[data-testid="isometric-kahvehane-stage"]'
    );
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.top < 64 || rect.bottom > window.innerHeight) {
      const reduced =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      stage.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
    }
  }, []);

  const handleFocusKahvehaneStage = useCallback(() => {
    scrollKahvehaneStageIntoView();
  }, [scrollKahvehaneStageIntoView]);

  const handleFocusPlayerSeatCanvas = useCallback(
    (label?: string) => {
      cinematicDirector.emit({
        kind: "focus_seat",
        traderId: "player",
        label: label ?? playerSeat.nickname,
      });
      scrollKahvehaneStageIntoView();
    },
    [playerSeat.nickname, scrollKahvehaneStageIntoView]
  );

  // TODO-VIS-018: the single live Senet Düellosu projected onto the table (null = clean table)
  const [activeDuelBanner, setActiveDuelBanner] = useState<DuelStageBanner | null>(null);
  const handleActiveDuelChange = useCallback((banner: DuelStageBanner | null) => {
    setActiveDuelBanner(banner);
  }, []);

  const handleSitAtTable = useCallback(
    (nickname: string) => {
      const cleanNick = nickname.trim().slice(0, 18) || "Misafir Reis";
      const next: PlayerSeatState = {
        ...playerSeat,
        seated: true,
        nickname: cleanNick,
      };
      savePlayerSeat(next);
      setPlayerSeat(next);
      roomCtrlRef.current?.updateNickname(cleanNick);
      playCashRegister();
      speakStreetEvent("tefeci", "enter_neighborhood", Date.now());
      addToast(
        "6. Koltuğa Oturdun!",
        `${cleanNick}, $${next.balance.toFixed(0)} ile 5 AI botla canlı Binance fiyatında yarışıyorsun.`,
        "gold"
      );
    },
    [playerSeat, addToast]
  );

  const handleOpenPlayerTrade = useCallback(
    (params: { symbol: SeatSymbol; side: SeatSide; leverage: number; marginUsdt: number }) => {
      const livePrice = livePrices[params.symbol] ?? 0;
      const res = openPlayerPosition(playerSeat, { ...params, livePrice });
      if (res.error || !res.opened) {
        addToast("İşlem Açılamadı", res.error ?? "Geçersiz emir.", "danger");
        return;
      }
      savePlayerSeat(res.next);
      setPlayerSeat(res.next);
      playTradeOpen();
      addToast(
        `6. Koltuk: ${params.side} ${params.leverage}x Açıldı`,
        `${params.symbol} @ $${livePrice.toFixed(params.symbol === "SOLUSDT" ? 3 : 2)} · Liq: $${res.opened.liquidationPrice.toFixed(2)}`,
        "info"
      );
    },
    [playerSeat, livePrices, addToast]
  );

  const handleClosePlayerPosition = useCallback(
    (positionId: string) => {
      const pos = playerSeat.positions.find((p) => p.id === positionId);
      if (!pos) return;
      const mark = livePrices[pos.symbol] ?? pos.entryPrice;
      const res = closePlayerPosition(playerSeat, positionId, mark);
      savePlayerSeat(res.next);
      setPlayerSeat(res.next);
      if (res.closedPnl > 0) {
        playCashRegister();
        recordPatronAction("player_profit", 1);
      } else {
        playClick();
      }
      addToast(
        res.closedPnl >= 0 ? "6. Koltuk Kârla Kapandı!" : "6. Koltuk Pozisyon Kapandı",
        `${pos.symbol} ${pos.side} · Net: ${res.closedPnl >= 0 ? "+" : ""}$${res.closedPnl.toFixed(2)}`,
        res.closedPnl >= 0 ? "success" : "danger"
      );
    },
    [playerSeat, livePrices, addToast]
  );

  const handleResetPlayerSeat = useCallback(() => {
    const next: PlayerSeatState = {
      ...playerSeat,
      balance: STARTING_SEAT_BALANCE,
      positions: [],
    };
    savePlayerSeat(next);
    setPlayerSeat(next);
    playCashRegister();
    addToast(
      "Koltuk Bakiyesi Yenilendi",
      `6. koltuk kasana yeniden $${STARTING_SEAT_BALANCE} sanal bakiye yüklendi.`,
      "gold"
    );
  }, [playerSeat, addToast]);

  const handleSendRoomReaction = useCallback(
    (kind: RoomReactionKind) => {
      playClick();
      roomCtrlRef.current?.sendReaction(kind, playerSeat.nickname || "Misafir");
    },
    [playerSeat.nickname]
  );

  const patronRank = useMemo(
    () => resolvePatronRank(patronCareer.xp).current,
    [patronCareer.xp]
  );

  // TODO-014: Global terminal keyboard shortcuts (1-5 rooms, M mute voice, S studio) — strictly above early return
  useEffect(() => {
    if (!entered) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "1") navigateToRoom("market");
      else if (key === "2") navigateToRoom("traders");
      else if (key === "3") navigateToRoom("fitil");
      else if (key === "4") navigateToRoom("debts");
      else if (key === "5") navigateToRoom("replay");
      else if (key === "m") handleToggleTts();
      else if (key === "s") setSettingsSheetOpen((o) => !o);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entered, navigateToRoom, handleToggleTts]);

  if (!entered) {
    return (
      <>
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
        <ActiveSpeakerHud />
      </>
    );
  }

  const darkPatternDesk = (
    <Suspense fallback={null}>
      <DarkPatternAlerts
      debts={urgentDebts}
      whalePanicActive={whalePanicActive}
      whaleBannerText={whaleBannerText}
      onDoubleInterest={(debt) => {
        setGoldShockwaveKey((k) => k + 1);
        pushCommand(
          "DOUBLE_INTEREST",
          debt.traderId,
          `${debt.nickname} senet faizi 2'ye katlandı!`,
          { debt_id: debt.debtId }
        );
        addToast("Faiz Katlandı!", `${debt.nickname} artık 2 katı faiz ödeyecek.`, "danger");
      }}
      onSendEnforcer={(debt) => {
        triggerKahvehaneFx("enforcer", debt.traderId);
        recordPatronAction("send_enforcer", 1);
        pushCommand(
          "SEND_ENFORCER",
          debt.traderId,
          `Çırak ${debt.nickname}'in kapısına gönderildi!`,
          { debt_id: debt.debtId, trader_id: debt.traderId }
        );
        addToast(
          "Çırak Yola Çıktı",
          `${debt.nickname} korku moduna girdi (3 işlem 1/2 kaldıraç).`,
          "gold"
        );
      }}
      onCollectDebt={(debt) => {
        setSlotFlashKey((k) => k + 1);
        const amount =
          Math.round(Math.min(debt.traderBalance * 0.5, debt.owedUsdt) * 100) / 100;
        triggerKahvehaneFx("collect", debt.traderId, amount);
        recordPatronAction("collect_debt", 1);
        pushCommand(
          "COLLECT_DEBT",
          debt.traderId,
          `${debt.nickname} hesabından $${amount.toFixed(2)} tahsilat emri!`,
          { debt_id: debt.debtId, amount }
        );
        addToast(
          "Tahsilat Emri",
          `${debt.nickname} kasasından $${amount.toFixed(2)} çekiliyor.`,
          "success"
        );
      }}
    />
    </Suspense>
  );

  const liquidationBanner = (
    <Suspense fallback={<LazyPanelFallback variant={activeTab} label="Likidasyon şovu yükleniyor..." heightClass="min-h-[180px]" />}>
      <LiquidationShow
        items={liquidations}
        cumulativeUsdt={liqStats.cumulativeUsdt}
        eventCount={liqStats.eventCount}
        impactCount={liqStats.impactCount}
        whaleCount={liqStats.whaleCount}
        binanceConnected={binanceConnected}
        shakeOn={shakeOn}
        sfxOn={sfxOn}
        onToggleShake={handleToggleShake}
        onToggleSfx={handleToggleSfx}
      />
    </Suspense>
  );

  const livePnlSection = (
    <Suspense
      fallback={<LazyPanelFallback variant="market" label="Canlı pozisyon kartları yükleniyor..." />}
    >
      <LivePnL
        positions={openPositions}
        livePrices={livePrices}
        binanceConnected={binanceConnected}
        priceHistory={tickHistoryRef.current}
        onForceClose={(pos) => {
          playClick();
          setSlotFlashKey((k) => k + 1);
          recordPatronAction("force_close", 1);
          pushCommand(
            "FORCE_CLOSE",
            pos.traderId,
            `${pos.nickname} ${pos.symbol} pozisyonu Tefeci emriyle kapatılıyor!`,
            { position_id: pos.positionId }
          );
          addToast(
            "Zorla Kapatma",
            `${pos.nickname} · ${pos.symbol} canlı piyasa fiyatından kapatılıyor.`,
            "gold"
          );
        }}
        onTriggerPulse={() => handleTriggerPulse()}
      />
    </Suspense>
  );

  const debtNetworkGraphSection = (
    <Suspense fallback={<LazyPanelFallback variant="debts" label="Borç Ağı Grafiği yükleniyor..." />}>
      <DebtNetworkGraph
        traders={traders}
        debts={debtRows}
        openPnlByTrader={openPnlByTrader}
        tefeciProfit={tefeciProfit}
        shockwaveKey={goldShockwaveKey}
        onDoubleInterest={(debtId, traderId, nickname) => {
          setGoldShockwaveKey((k) => k + 1);
          playClick();
          pushCommand(
            "DOUBLE_INTEREST",
            traderId,
          `${nickname} senet faizi 2'ye katlandı!`,
          { debt_id: debtId }
        );
        addToast("Faiz Katlandı!", `${nickname} borç ağı lazeri 2 katına çıktı!`, "danger");
      }}
      onSendEnforcer={(debtId, traderId, nickname) => {
        playEnforcerKnock();
        triggerKahvehaneFx("enforcer", traderId);
        recordPatronAction("send_enforcer", 1);
        speakAs("tefeci", `Çırağı ${nickname}'in kapısına saldım!`, {
          priority: 0,
          eventKind: "enforcer",
        });
        pushCommand(
          "SEND_ENFORCER",
          traderId,
          `Çırak ${nickname}'in kapısına gönderildi!`,
          { trader_id: traderId, ...(debtId ? { debt_id: debtId } : {}) }
        );
        addToast("Çırak Yola Çıktı", `${nickname} korku moduna girdi!`, "gold");
      }}
      onCollectDebt={(trader, debt) => handleCollectFromTrader(trader, debt)}
      onOpenDossier={(tid) => {
        playClick();
        setDossierTraderId(tid);
      }}
      />
    </Suspense>
  );

  const wantedLedgerSection = (
    <Suspense fallback={<LazyPanelFallback variant="debts" label="Arananlar panosu yükleniyor..." />}>
      <WantedLedgerCards
        traders={traders}
        debts={debtRows}
        openPnlByTrader={openPnlByTrader}
        onDoubleInterest={(debtId, traderId, nickname) => {
          setGoldShockwaveKey((k) => k + 1);
          playClick();
          pushCommand(
            "DOUBLE_INTEREST",
            traderId,
            `${nickname} senet faizi 2'ye katlandı!`,
            { debt_id: debtId }
          );
          addToast("Faiz Katlandı!", `${nickname} ARANIYOR ödülü 2x faizle katlandı!`, "danger");
        }}
        onSendEnforcer={(debtId, traderId, nickname) => {
          playEnforcerKnock();
          triggerKahvehaneFx("enforcer", traderId);
          recordPatronAction("send_enforcer", 1);
          speakAs("tefeci", `Çırağı ${nickname}'in kapısına saldım!`, {
            priority: 0,
            eventKind: "enforcer",
          });
          pushCommand(
            "SEND_ENFORCER",
            traderId,
            `Çırak ${nickname}'in kapısına gönderildi!`,
            { trader_id: traderId, debt_id: debtId }
          );
          addToast("Çırak Yola Çıktı", `${nickname} korku moduna girdi!`, "gold");
        }}
        onCollectDebt={(trader, debt) => handleCollectFromTrader(trader, debt)}
        onOpenDossier={(tid) => {
          playClick();
          setDossierTraderId(tid);
        }}
      />
    </Suspense>
  );

  const traderRosterSection = (
    <Suspense fallback={<LazyPanelFallback variant="traders" label="Mahalle kadrosu yükleniyor..." />}>
      <TraderRoster
      traders={traders}
      debts={debtRows}
      openPnlByTrader={openPnlByTrader}
      openCountByTrader={openCountByTrader}
      flashingTraderIds={flashingTraderIds}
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
      onTriggerTradeFor={(tid, nickname) => handleTriggerPulse(tid, nickname)}
      onCollectFromTrader={handleCollectFromTrader}
      onOpenDossier={(tid) => {
        playClick();
        setDossierTraderId(tid);
      }}
    />
    </Suspense>
  );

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
      <div className="pointer-events-none fixed right-3 bottom-20 z-40 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 lg:right-4 lg:bottom-4">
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
      </div>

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
        onTriggerPulse={() => handleTriggerPulse()}
        triggerBusy={triggerBusy}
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
                        <NotificationFeed events={events} />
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
        )}

        {/* TAB 2: YERALTI KAHVEHANESİ (ODA 02 — Living 2.5D World + 6th Seat + 5 Traders, 1 Custom Canvas) */}
        {activeTab === "traders" && (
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
        )}

        {/* TAB 3: FİTİL AVI & MAHALLE KUPASI (ODA 03 — Competitive Arena, TODO-VIS-007) */}
        {activeTab === "fitil" && (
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
        )}

        {/* TAB 4: TEFECİ MASASI & SENETLER (ODA 04 — 3-Drawer Crimson Vault + Paginated Revenge Ledger) */}
        {activeTab === "debts" && (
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
        )}

        {/* TAB 5: OLAY YERİ & GEÇMİŞ MUM TEKRARI (ODA 05 — Event-Synchronized Candle Replay & Forensics) */}
        {activeTab === "replay" && (
          <>
            <RoomHeaderBanner
              room="replay"
              metrics={[
                { label: "Olay Kaydı", value: String(events.length) },
                { label: "Kayıtlı Poz", value: String(positionRows.length) },
                { label: "Canlı Lik.", value: String(liquidations.length), tone: "danger" },
              ]}
            />
            <Suspense fallback={<LazyPanelFallback variant="replay" label="Mum Tekrarı laboratuvarı yükleniyor..." />}>
              <CandleReplay
                events={events}
                fundingSnapshots={fundingSnapshots}
                positions={positionRows}
                liveLiquidations={liquidations}
                traders={traders}
              />
            </Suspense>
            {liquidationBanner}
          </>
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
            onTriggerTradeFor={(tid, nickname) => handleTriggerPulse(tid, nickname)}
            onCollectFromTrader={handleCollectFromTrader}
            onInspectTrade={(sym, sec) => handleFocusChartTimestamp(sec, sym)}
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
