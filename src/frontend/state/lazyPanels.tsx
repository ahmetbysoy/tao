import React from "react";
import { SkeletonVariant, TerminalSkeleton } from "../components/TerminalSkeleton";

/**
 * D2.1 — Lazy panel kayıt defteri.
 *
 * App.tsx 3.053 satırken tüm `React.lazy` bildirimleri dosyanın başında ~130 satır
 * yer kaplıyordu. Oda modülleri (`rooms/*`) panelleri buradan import ediyor; böylece
 * hem App.tsx hem odalar aynı kod bölme sözleşmesini paylaşıyor.
 *
 * Değişmezler (testlerle korunur):
 *  - her panel `React.lazy(() => import(...))` ile ayrı chunk'a bölünür,
 *  - ağır kütüphaneler (lightweight-charts, canvas-confetti) asla eager import edilmez.
 */
export const LiveCandlestickBoard = React.lazy(() =>
  import("../components/LiveCandlestickBoard").then((mod) => ({ default: mod.LiveCandlestickBoard }))
);
export const OrderbookDepthVisualizer = React.lazy(() =>
  import("../components/OrderbookDepthVisualizer").then((mod) => ({
    default: mod.OrderbookDepthVisualizer,
  }))
);
export const LiquidationRadarVisualizer = React.lazy(() =>
  import("../components/LiquidationRadarVisualizer").then((mod) => ({
    default: mod.LiquidationRadarVisualizer,
  }))
);
export const LiveEquityChart = React.lazy(() =>
  import("../components/LiveEquityChart").then((mod) => ({ default: mod.LiveEquityChart }))
);
export const NotificationFeed = React.lazy(() =>
  import("../components/NotificationFeed").then((mod) => ({ default: mod.NotificationFeed }))
);
export const LiveQuotesTicker = React.lazy(() =>
  import("../components/LiveQuotesTicker").then((mod) => ({ default: mod.LiveQuotesTicker }))
);
export const LiquidationShow = React.lazy(() =>
  import("../components/LiquidationShow").then((mod) => ({ default: mod.LiquidationShow }))
);
export const IsometricKahvehaneCanvas = React.lazy(() =>
  import("../components/IsometricKahvehaneCanvas").then((mod) => ({
    default: mod.IsometricKahvehaneCanvas,
  }))
);
export const YeraltiKahvehaneMap = React.lazy(() =>
  import("../components/YeraltiKahvehaneMap").then((mod) => ({ default: mod.YeraltiKahvehaneMap }))
);
export const PlayerSeatDesk = React.lazy(() =>
  import("../components/PlayerSeatDesk").then((mod) => ({ default: mod.PlayerSeatDesk }))
);
export const KahvehaneSocialDeck = React.lazy(() =>
  import("../components/KahvehaneSocialDeck").then((mod) => ({ default: mod.KahvehaneSocialDeck }))
);
export const TraderRacetrackGauge = React.lazy(() =>
  import("../components/TraderRacetrackGauge").then((mod) => ({ default: mod.TraderRacetrackGauge }))
);
export const TraderRoster = React.lazy(() =>
  import("../components/TraderRoster").then((mod) => ({ default: mod.TraderRoster }))
);
export const TraderIntelligenceDashboard = React.lazy(() =>
  import("../components/TraderIntelligenceDashboard").then((mod) => ({
    default: mod.TraderIntelligenceDashboard,
  }))
);
export const PatronCareerPanel = React.lazy(() =>
  import("../components/PatronCareerPanel").then((mod) => ({ default: mod.PatronCareerPanel }))
);
export const WeeklyLeagueBoard = React.lazy(() =>
  import("../components/WeeklyLeagueBoard").then((mod) => ({ default: mod.WeeklyLeagueBoard }))
);
export const DarkPatternAlerts = React.lazy(() =>
  import("../components/DarkPatternAlerts").then((mod) => ({ default: mod.DarkPatternAlerts }))
);
export const WhaleCinematicBanner = React.lazy(() =>
  import("../components/WhaleCinematicBanner").then((mod) => ({ default: mod.WhaleCinematicBanner }))
);
export const LivePnL = React.lazy(() =>
  import("../components/LivePnL").then((mod) => ({ default: mod.LivePnL }))
);
export const WantedLedgerCards = React.lazy(() =>
  import("../components/WantedLedgerCards").then((mod) => ({ default: mod.WantedLedgerCards }))
);
export const DebtEndurancePanel = React.lazy(() =>
  import("../components/DebtEndurancePanel").then((mod) => ({ default: mod.DebtEndurancePanel }))
);
export const DebtLedger = React.lazy(() =>
  import("../components/DebtLedger").then((mod) => ({ default: mod.DebtLedger }))
);
export const AudioVisualSettingsSheet = React.lazy(() =>
  import("../components/AudioVisualSettingsSheet").then((mod) => ({
    default: mod.AudioVisualSettingsSheet,
  }))
);
export const TraderDossierSheet = React.lazy(() =>
  import("../components/TraderDossierSheet").then((mod) => ({ default: mod.TraderDossierSheet }))
);
export const LoanModal = React.lazy(() =>
  import("../components/LoanModal").then((mod) => ({ default: mod.LoanModal }))
);
export const MahalleKupasi = React.lazy(() =>
  import("../components/MahalleKupasi").then((mod) => ({ default: mod.MahalleKupasi }))
);
export const FitilAvi = React.lazy(() =>
  import("../components/FitilAvi").then((mod) => ({ default: mod.FitilAvi }))
);
export const CandleReplay = React.lazy(() =>
  import("../components/CandleReplay").then((mod) => ({ default: mod.CandleReplay }))
);
export const EconomicSimulationSuite = React.lazy(() =>
  import("../components/EconomicSimulationSuite").then((mod) => ({
    default: mod.EconomicSimulationSuite,
  }))
);
export const TraderRadarChart = React.lazy(() =>
  import("../components/TraderRadarChart").then((mod) => ({
    default: mod.TraderRadarChart,
  }))
);
export const DebtNetworkGraph = React.lazy(() =>
  import("../components/DebtNetworkGraph").then((mod) => ({
    default: mod.DebtNetworkGraph,
  }))
);
export const LiquidationHeatmap = React.lazy(() =>
  import("../components/LiquidationHeatmap").then((mod) => ({
    default: mod.LiquidationHeatmap,
  }))
);
export const MarketLiquidationMap = React.lazy(() =>
  import("../components/MarketLiquidationMap").then((mod) => ({
    default: mod.MarketLiquidationMap,
  }))
);
export const FundingOIMatrix = React.lazy(() =>
  import("../components/FundingOIMatrix").then((mod) => ({
    default: mod.FundingOIMatrix,
  }))
);

export const AdaptationLog = React.lazy(() =>
  import("../components/AdaptationLog").then((mod) => ({ default: mod.AdaptationLog }))
);
// FAZ C2.1 — Tefeci Masası (ekonomik komutlar) yalnız açıldığında yüklenir.
export const TefeciMasasi = React.lazy(() =>
  import("../components/TefeciMasasi").then((mod) => ({ default: mod.TefeciMasasi }))
);
export const GameShell = React.lazy(() => import("../components/GameShell"));
export const RoomPiyasa = React.lazy(() => import("../rooms/RoomPiyasa"));
export const RoomReplay = React.lazy(() => import("../rooms/RoomReplay"));
export const RoomBorcDefteri = React.lazy(() => import("../rooms/RoomBorcDefteri"));
export const RoomFitil = React.lazy(() => import("../rooms/RoomFitil"));
export const RoomKahvehane = React.lazy(() => import("../rooms/RoomKahvehane"));
export const LazyPanelFallback: React.FC<{
  label?: string;
  variant?: SkeletonVariant;
  heightClass?: string;
}> = ({ label = "Modül yükleniyor...", variant = "generic", heightClass }) => (
  <TerminalSkeleton label={label} variant={variant} heightClass={heightClass} />
);

