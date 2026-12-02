import { buildTradingViewUrl } from "../utils/tradingView";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  Activity,
  BadgePlus,
  Brain,
  Banknote,
  Crosshair,
  FileText,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  ShieldAlert,
  Skull,
  Square,
  TrendingDown,
  TrendingUp,
  Volume2,
  Zap,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { CharacterAvatar } from "./CharacterAvatar";
import { AnimatedNumber } from "./AnimatedNumber";
import { GameTooltipInfo } from "./GameTooltip";
import { DebtRow, EventRow, PositionRow, TraderRow } from "../utils/supabase";
import { AdaptationLogItem, parseAdaptationEvents } from "./AdaptationLog";
import {
  previewCharacterVoice,
  stopSpeaking,
  TraderVoiceId,
} from "../utils/tts";
import {
  getTraderAvatarSrc,
  isTraderInFearVisualState,
  resolveTraderExpression,
  TraderExpression,
} from "../utils/avatars";
import { findStaticAiClip } from "../utils/voiceManifest";
import {
  computeTraderDnaMetrics,
  DOSSIER_EXPRESSION_GALLERY,
  DossierExpressionOption,
} from "../utils/traderDnaMetrics";
import { voiceBus } from "../utils/voiceBus";
import { hapticMedium, hapticShort } from "../utils/haptics";
import {
  listItemEnter,
  listItemTransition,
  TAO_EASE_OUT,
  tactileTap,
  tactileTapSubtle,
} from "../utils/motion";
import { ReplaySymbol } from "../utils/candleReplay";

interface TraderDossierSheetProps {
  open: boolean;
  trader: TraderRow | null;
  debts: DebtRow[];
  positions: PositionRow[];
  livePrices: Record<string, number>;
  openPnl: number;
  onClose: () => void;
  onOpenLoanFor: (traderId: TraderVoiceId) => void;
  onSendEnforcerTo: (traderId: TraderVoiceId, nickname: string) => void;
  onCollectFromTrader: (trader: TraderRow, debt: DebtRow) => void;
  onInspectTrade?: (symbol: ReplaySymbol, timeSec: number) => void;
  /** FAZ B6: bu trader'ın STRATEGY_ADAPTATION geçmişi (aynı `events` aboneliği). */
  adaptationEvents?: EventRow[];
  onOpenAdaptationLog?: (traderId: string) => void;
}

const TRADER_DNA: Record<
  string,
  {
    accentClass: string;
    badgeClass: string;
    strategy: string;
    humanFlaw: string;
    signatureLine: string;
  }
> = {
  selo: {
    accentClass: "border-rose-500/45",
    badgeClass: "border-rose-500/45 bg-rose-500/15 text-rose-200",
    strategy: "Yüksek kaldıraçlı momentum avcısı (75x). Ani trend kırılımlarında agresif girer.",
    humanFlaw: "FOMO & Tilt İntikamı — Üst üste zarar sonrası kaldıracı artırıp stop koymayı reddeder.",
    signatureLine: "Stop koyan korkaktır reis, ya köşk ya likidasyon çukuru!",
  },
  mehmet: {
    accentClass: "border-amber-500/45",
    badgeClass: "border-amber-500/45 bg-amber-500/15 text-amber-200",
    strategy: "Likidasyon iğnesi & fitil tersine sıçrama uzmanı (50x).",
    humanFlaw: "Düşen Bıçak Tuzağı — Keskin düşüşlerde erken tepki long'u deneyip ikinci fitilde sıkışabilir.",
    signatureLine: "İğne fitili nerede patlarsa ben orada pusudayım.",
  },
  nuri: {
    accentClass: "border-cyan-500/45",
    badgeClass: "border-cyan-500/45 bg-cyan-500/15 text-cyan-200",
    strategy: "Gerçek Funding Rate & kalabalık karşıtı pozisyonlama (25x).",
    humanFlaw: "Erken Kontraryen Sıkışması — Trend devam ederken aşırı fonlamaya karşı çok erken ters pozisyon açar.",
    signatureLine: "Kalabalık aynı tarafa dolduysa fonlama onları kurutur.",
  },
  kemal: {
    accentClass: "border-emerald-500/45",
    badgeClass: "border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
    strategy: "Binance depth20 Emir Defteri (OBI) & duvar kırılımı okuyucusu (20x).",
    humanFlaw: "Spoof Duvar Yanılgısı — Sahte alım/satım duvarları aniden çekildiğinde ters rüzgâr yiyebilir.",
    signatureLine: "Tahta yalan söylemez, hacim nereye akarsa ben oradayım.",
  },
  sevil: {
    accentClass: "border-violet-500/45",
    badgeClass: "border-violet-500/45 bg-violet-500/15 text-violet-200",
    strategy: "Disiplinli Bollinger ortalamaya dönüş & dar risk yönetimi (10x).",
    humanFlaw: "Nadir Aşırı Güven — Uzun galibiyet serisinde pozisyon büyüklüğünü bir tık esnetebilir.",
    signatureLine: "Disiplinli bekleyen kazanır; masada panik yapan öder.",
  },
};

/**
 * TODO-007: Interactive Character Dossier Sheet.
 * 128px live 3-frame lip-sync portrait, instant Turkish AI voice preview,
 * strategy DNA / human-flaw breakdown, live & recent positions, and 1-click Patron levers.
 */
export const TraderDossierSheet: React.FC<TraderDossierSheetProps> = ({
  open,
  trader,
  debts,
  positions,
  livePrices,
  openPnl,
  onClose,
  onOpenLoanFor,
  onSendEnforcerTo,
  onCollectFromTrader,
  onInspectTrade,
  adaptationEvents = [],
  onOpenAdaptationLog,
}) => {
  const traderAdaptations = useMemo(
    () =>
      trader
        ? parseAdaptationEvents(adaptationEvents, [trader]).filter((e) => e.traderId === trader.id)
        : [],
    [adaptationEvents, trader]
  );
  const [speakingId, setSpeakingId] = useState<TraderVoiceId | null>(null);
  const [previewExpression, setPreviewExpression] =
    useState<DossierExpressionOption["expression"] | null>(null);
  const voiceGlowRef = useRef<HTMLDivElement | null>(null);
  const voiceWaveRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPreviewExpression(null);
  }, [open, trader?.id]);

  useEffect(() => {
    const unsubState = voiceBus.subscribe((st) =>
      setSpeakingId(st.speaking ? st.speaker : null)
    );
    const unsubAmp = voiceBus.subscribeAmplitude((amp, speaker) => {
      const active = Boolean(trader && speaker === trader.id && amp > 0.02);
      if (voiceGlowRef.current) {
        voiceGlowRef.current.style.boxShadow = active
          ? `0 0 ${Math.round(18 + amp * 26)}px rgba(245, 158, 11, ${(0.22 + amp * 0.34).toFixed(2)}), inset 0 0 ${Math.round(12 + amp * 14)}px rgba(251, 191, 36, ${(0.08 + amp * 0.14).toFixed(2)})`
          : "";
      }
      if (voiceWaveRef.current) {
        voiceWaveRef.current.style.opacity = active ? "1" : "0";
        const bars = voiceWaveRef.current.children;
        const weights = [0.55, 0.9, 1.15, 0.85, 0.5];
        for (let i = 0; i < bars.length; i++) {
          const el = bars[i] as HTMLElement;
          const scale = Math.min(1, 0.22 + amp * (weights[i] ?? 0.7));
          el.style.transform = `scaleY(${scale.toFixed(2)})`;
        }
      }
    });
    return () => {
      unsubState();
      unsubAmp();
    };
  }, [trader]);

  const dnaMetrics = useMemo(() => {
    if (!trader) return [];
    return computeTraderDnaMetrics({
      trader,
      positions,
      debts,
      openPnl,
    });
  }, [trader, positions, debts, openPnl]);

  const traderDebts = useMemo(() => {
    if (!trader) return [];
    return debts.filter(
      (d) =>
        d.trader_id === trader.id &&
        (d.status === "aktif" || d.status === "gecikti")
    );
  }, [debts, trader]);

  const activeDebtAmount = useMemo(
    () =>
      traderDebts.reduce(
        (sum, d) => sum + Math.max(0, d.principal - d.total_repaid),
        0
      ),
    [traderDebts]
  );

  const openPositions = useMemo(() => {
    if (!trader) return [];
    return positions.filter(
      (p) => p.trader_id === trader.id && p.status === "open"
    );
  }, [positions, trader]);

  const recentClosed = useMemo(() => {
    if (!trader) return [];
    return positions
      .filter((p) => p.trader_id === trader.id && p.status !== "open")
      .sort((a, b) => (b.closed_at_ms ?? b.opened_at_ms) - (a.closed_at_ms ?? a.opened_at_ms))
      .slice(0, 5);
  }, [positions, trader]);

  if (!trader) {
    return (
      <BottomSheet
        open={false}
        title="Karakter Dosyası"
        onClose={onClose}
      >
        <div />
      </BottomSheet>
    );
  }

  const dna = TRADER_DNA[trader.id] ?? TRADER_DNA.selo;
  const isSpeaking = speakingId === trader.id;
  const isFearVisual = isTraderInFearVisualState(trader);
  const liveExpression: TraderExpression = resolveTraderExpression({
    trader,
    openPnl,
  });
  const activeExpression: TraderExpression = previewExpression ?? liveExpression;
  const selectedGalleryOption = previewExpression
    ? DOSSIER_EXPRESSION_GALLERY.find((g) => g.expression === previewExpression) ?? null
    : null;
  const activePreviewClip = selectedGalleryOption
    ? findStaticAiClip(trader.id, selectedGalleryOption.voiceEvent, 0)
    : null;
  const totalTrades = trader.win_count + trader.loss_count;
  const winRate =
    totalTrades > 0 ? Math.round((trader.win_count / totalTrades) * 100) : 0;
  const primaryDebt = traderDebts[0];
  const canCollect =
    Boolean(primaryDebt) && trader.balance >= 20 && activeDebtAmount > 1;

  const handleVoiceToggle = () => {
    hapticShort();
    if (isSpeaking) {
      stopSpeaking();
    } else {
      previewCharacterVoice(
        trader.id,
        selectedGalleryOption ? selectedGalleryOption.voiceEvent : "intro"
      );
    }
  };

  const handleSelectExpression = (option: DossierExpressionOption) => {
    hapticShort();
    setPreviewExpression(option.expression);
    previewCharacterVoice(trader.id, option.voiceEvent);
  };

  return (
    <BottomSheet
      open={open}
      title={`${trader.nickname} — İstihbarat Dosyası`}
      subtitle={`${trader.archetype} · Maks ${trader.max_leverage}x Kaldıraç`}
      icon={<FileText className="h-5 w-5 text-amber-400" />}
      accentClass={dna.accentClass}
      maxWidthClass="sm:max-w-2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Hero Portrait + Subtle Live Speech-Wave Glow + Interactive Expression Gallery */}
        <div
          ref={voiceGlowRef}
          data-testid="dossier-voice-glow"
          data-speaking={isSpeaking ? "true" : "false"}
          data-active-expression={activeExpression}
          className={`relative rounded-2xl border bg-gradient-to-br from-[#140e0a] via-zinc-950 to-black p-4 transition-colors duration-200 ${
            isSpeaking
              ? "border-amber-400/80 ring-1 ring-amber-400/35"
              : "border-zinc-800/90"
          }`}
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div className="flex shrink-0 flex-col items-center gap-2">
              <div className="relative">
                <CharacterAvatar
                  traderId={trader.id}
                  alt={trader.nickname}
                  expression={activeExpression}
                  fear={
                    previewExpression !== null
                      ? previewExpression === "fear"
                      : isFearVisual
                  }
                  sizeClass="h-28 w-28 sm:h-32 sm:w-32"
                  roundedClass="rounded-2xl"
                  showExpressionBadge
                  className="shadow-[0_0_28px_rgba(245,158,11,0.22)]"
                />
                {/* Subtle speech-wave equalizer ribbon on the hero frame */}
                <div
                  ref={voiceWaveRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 left-1/2 flex h-3 -translate-x-1/2 items-end gap-0.5 rounded-full border border-amber-400/60 bg-black/90 px-2 py-0.5 opacity-0 transition-opacity duration-150"
                >
                  <span className="h-full w-0.5 origin-bottom rounded-full bg-amber-300" />
                  <span className="h-full w-0.5 origin-bottom rounded-full bg-amber-400" />
                  <span className="h-full w-1 origin-bottom rounded-full bg-yellow-300" />
                  <span className="h-full w-0.5 origin-bottom rounded-full bg-amber-400" />
                  <span className="h-full w-0.5 origin-bottom rounded-full bg-amber-300" />
                </div>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-black uppercase ${dna.badgeClass}`}
                >
                  {trader.archetype}
                </span>
                <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-200 uppercase">
                  RUH HALİ: {trader.mood}
                </span>
                {trader.fear_trades_remaining > 0 && (
                  <span className="rounded border border-yellow-400/70 bg-yellow-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-yellow-200 uppercase">
                    KORKU MODU ({trader.fear_trades_remaining} İŞLEM 1/2x)
                  </span>
                )}
              </div>

              <p
                data-testid="dossier-active-quote"
                className="text-xs leading-relaxed text-amber-100/90 italic"
              >
                &ldquo;{activePreviewClip?.text ?? dna.signatureLine}&rdquo;
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 sm:justify-start">
                <m.button
                  type="button"
                  data-testid="dossier-voice-btn"
                  {...tactileTap}
                  onClick={handleVoiceToggle}
                  className={`min-h-[40px] gap-2 rounded-xl px-3.5 font-mono text-[11px] font-black uppercase ${
                    isSpeaking ? "tao-btn-danger" : "tao-btn-primary"
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Sesi Durdur (Lip-Sync Aktif)
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <Volume2 className="h-3.5 w-3.5" />
                      AI Sesini Dinle
                    </>
                  )}
                </m.button>
                <span className="font-mono text-[10px] text-zinc-400">
                  Son Sinyal:{" "}
                  <strong className="text-zinc-200">
                    {trader.last_signal || "Beklemede"}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* TODO-VIS-017: Interactive 5-Expression Gallery (Real WebP portraits + matching AI voice clips) */}
          <div
            data-testid="dossier-expression-gallery"
            className="mt-3.5 border-t border-zinc-800/80 pt-3"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <span className="inline-flex items-center gap-1.5 font-bold tracking-wider text-zinc-400 uppercase">
                <Volume2 className="h-3 w-3 text-amber-400" />
                İfade &amp; Replik Galerisi
                <span className="text-zinc-500">
                  ({previewExpression ? "Önizleme" : "Canlı Durum"})
                </span>
              </span>
              {previewExpression !== null && (
                <button
                  type="button"
                  data-testid="dossier-expression-reset-btn"
                  onClick={() => {
                    hapticShort();
                    setPreviewExpression(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900/90 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:border-amber-400/60"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Canlıya Dön
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {DOSSIER_EXPRESSION_GALLERY.map((option) => {
                const isSelected = activeExpression === option.expression;
                const thumbSrc = getTraderAvatarSrc(
                  trader.id,
                  option.expression === "fear",
                  option.expression
                );
                return (
                  <m.button
                    key={option.expression}
                    type="button"
                    data-testid={`dossier-expression-btn-${option.expression}`}
                    aria-pressed={isSelected}
                    {...tactileTapSubtle}
                    onClick={() => handleSelectExpression(option)}
                    className={`flex min-h-[44px] cursor-pointer flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition ${
                      isSelected
                        ? `${option.accentClass} ring-1 ring-amber-400/50`
                        : "border-zinc-800/90 bg-zinc-950/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                    }`}
                  >
                    <img
                      src={thumbSrc}
                      alt={`${trader.nickname} — ${option.labelTr}`}
                      loading="lazy"
                      decoding="async"
                      className="h-9 w-9 rounded-lg object-cover"
                    />
                    <span className="font-mono text-[9px] font-black tracking-wide uppercase">
                      {option.labelTr}
                    </span>
                  </m.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4 Telemetry Metrics */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-black/60 p-3 font-mono">
            <div className="text-[9px] text-zinc-500 uppercase">Serbest Bakiye</div>
            <div className="mt-0.5 text-base font-black text-white">
              <AnimatedNumber value={trader.balance} prefix="$" decimals={0} />
            </div>
            <div
              className={`mt-0.5 text-[10px] font-bold ${
                openPnl >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              Açık: {openPnl >= 0 ? "+" : ""}${openPnl.toFixed(1)}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/60 p-3 font-mono">
            <div className="text-[9px] text-zinc-500 uppercase">Win Rate &amp; Liq</div>
            <div className="mt-0.5 text-base font-black text-emerald-300">%{winRate}</div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {trader.win_count}W / {trader.loss_count}L ·{" "}
              <span className="text-red-400">{trader.liquidation_count} Liq</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/60 p-3 font-mono">
            <div className="text-[9px] text-zinc-500 uppercase">Aktif Senet Borcu</div>
            <div className="mt-0.5 text-base font-black text-amber-400">
              ${Math.round(activeDebtAmount).toLocaleString("en-US")}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {traderDebts.length} aktif senet
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/60 p-3 font-mono">
            <div className="text-[9px] text-zinc-500 uppercase">Realized PnL</div>
            <div
              className={`mt-0.5 text-base font-black ${
                trader.realized_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {trader.realized_pnl >= 0 ? "+" : ""}${trader.realized_pnl.toFixed(0)}
            </div>
            <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-zinc-400">
              <Gauge className="h-3 w-3 text-amber-400" />
              Maks {trader.max_leverage}x
            </div>
          </div>
        </div>

        {/* TODO-VIS-017: Live Real-Data Character DNA Bars (GPU scaleX 320ms ease-out) */}
        <div
          data-testid="dossier-dna-bars"
          className="rounded-xl border border-zinc-800/90 bg-black/55 p-3.5"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-wider text-amber-300 uppercase">
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              Canlı Karakter DNA Ölçeği
            </span>
            <span className="font-mono text-[9px] text-zinc-500 uppercase">
              %100 Canlı Veri · 0 Sabit Skor
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {dnaMetrics.map((metric) => (
              <div
                key={`${trader.id}-${metric.id}`}
                data-testid={`dossier-dna-bar-${metric.id}`}
                data-score={metric.score}
                className="space-y-1.5 rounded-lg border border-zinc-800/80 bg-zinc-950/75 p-2.5"
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1 font-bold text-zinc-200">
                    {metric.label}
                    <GameTooltipInfo
                      accent="amber"
                      align="start"
                      label={`${metric.label} formülü`}
                      content={metric.formulaTooltip}
                    />
                  </span>
                  <span className={`font-black tabular-nums ${metric.textClass}`}>
                    {metric.score}
                    <span className="text-[9px] text-zinc-500">/100</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900 ring-1 ring-zinc-800">
                  <m.div
                    key={`${trader.id}-${metric.id}-fill-${open ? "open" : "closed"}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.max(0.02, metric.score / 100) }}
                    transition={{ duration: 0.32, ease: TAO_EASE_OUT }}
                    style={{ transformOrigin: "left center" }}
                    className={`h-full w-full rounded-full bg-gradient-to-r ${metric.barClass}`}
                  />
                </div>
                <div className="truncate font-mono text-[9px] text-zinc-400">
                  {metric.evidence}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Strategy DNA & Human Flaw */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/45 p-3">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-black text-cyan-300 uppercase">
              <Crosshair className="h-3.5 w-3.5" />
              Strateji DNA
            </div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">
              {dna.strategy}
            </p>
          </div>
          <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-3">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-black text-rose-300 uppercase">
              <Flame className="h-3.5 w-3.5" />
              İnsan Kusuru (Psikolojik Zafiyet)
            </div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">
              {dna.humanFlaw}
            </p>
          </div>
        </div>

        {/* Live Open Positions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] font-black text-zinc-400 uppercase">
            <span>Açık Pozisyonlar ({openPositions.length})</span>
            <span>Gerçek Binance Mark Fiyatı</span>
          </div>
          {openPositions.length === 0 ? (
            <div className="rounded-xl border border-zinc-800/80 bg-black/40 px-3 py-2.5 font-mono text-xs text-zinc-500">
              Şu an açık pozisyonu yok — Çay Ocağında yeni sinyal bekliyor.
            </div>
          ) : (
            <div className="space-y-1.5">
              <AnimatePresence initial={false}>
                {openPositions.map((pos, idx) => {
                  const mark = livePrices[pos.symbol] || pos.entry_price;
                  const delta =
                    pos.side === "LONG"
                      ? (mark - pos.entry_price) * pos.qty
                      : (pos.entry_price - mark) * pos.qty;
                  const dec = pos.symbol === "SOLUSDT" ? 3 : 2;
                  return (
                    <m.div
                      key={pos.id}
                      initial={listItemEnter.initial}
                      animate={listItemEnter.animate}
                      exit={listItemEnter.exit}
                      transition={listItemTransition(idx)}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black/60 px-3 py-2 font-mono text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {pos.side === "LONG" ? (
                          <TrendingUp className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <TrendingDown className="h-4 w-4 text-rose-400" />
                        )}
                        <span className="font-black text-white">
                          {pos.symbol.replace("USDT", "")} {pos.side} {pos.leverage}x
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          Giriş ${pos.entry_price.toFixed(dec)} · Liq ${pos.liquidation_price.toFixed(dec)}
                        </span>
                      </div>
                      <span
                        className={`font-black tabular-nums ${
                          delta >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {delta >= 0 ? "+" : ""}${delta.toFixed(2)}
                      </span>
                    </m.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Recent Closed Trades */}
        {recentClosed.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] font-black text-zinc-400 uppercase">
              Son {recentClosed.length} Kapanan İşlem
            </div>
            <div className="space-y-1">
              {recentClosed.map((pos) => {
                const isLiq = pos.status === "liquidated";
                const sym = (["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(pos.symbol)
                  ? pos.symbol
                  : "BTCUSDT") as ReplaySymbol;
                return (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-1.5 font-mono text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {isLiq && <Skull className="h-3.5 w-3.5 shrink-0 text-red-400" />}
                      <span className="font-bold text-zinc-200">
                        {pos.symbol.replace("USDT", "")} {pos.side} {pos.leverage}x
                      </span>
                      <span className="truncate text-[10px] text-zinc-500">
                        {pos.reason_entry || pos.log_reason}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-black tabular-nums ${
                          pos.pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {pos.pnl >= 0 ? "+" : ""}${pos.pnl.toFixed(1)}
                      </span>
                      {buildTradingViewUrl(pos.symbol) && (
                        <a
                          href={buildTradingViewUrl(pos.symbol) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${pos.symbol} grafiğini TradingView'de yeni sekmede aç`}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded border border-amber-500/40 bg-amber-500/10 px-2 font-mono text-[9px] font-bold text-amber-300 hover:bg-amber-500/20"
                        >
                          TV
                        </a>
                      )}
                      {onInspectTrade && (
                        <m.button
                          type="button"
                          {...tactileTapSubtle}
                          onClick={() => {
                            hapticShort();
                            onClose();
                            onInspectTrade(sym, Math.floor(pos.opened_at_ms / 1000));
                          }}
                          className="tao-btn-ghost rounded border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-bold text-sky-300 hover:bg-sky-500/20"
                        >
                          Grafik
                        </m.button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* FAZ B6: Adaptasyon Geçmişi — aynı `events` aboneliği, yeni veri hattı yok */}
        <section aria-label="Adaptasyon geçmişi" className="space-y-2 border-t border-zinc-800 pt-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-violet-200 uppercase">
              <Brain className="h-3.5 w-3.5" /> Adaptasyon Geçmişi
              <span className="ml-1 rounded border border-violet-500/40 bg-violet-500/10 px-1 py-0.5 text-[10px] text-violet-200">
                {traderAdaptations.length}
              </span>
            </h4>
            {onOpenAdaptationLog && traderAdaptations.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  onOpenAdaptationLog(trader.id);
                }}
                className="cursor-pointer rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 transition hover:text-zinc-100"
              >
                Tüm günlük
              </button>
            ) : null}
          </div>
          {traderAdaptations.length === 0 ? (
            <p className="rounded-lg border border-zinc-900 bg-black/40 p-2.5 text-[11px] text-zinc-400">
              Bu trader rejim/borç baskısı değişimi görmedi; henüz kalibrasyon kaydı yok.
            </p>
          ) : (
            <ul className="space-y-2">
              {traderAdaptations.slice(0, 3).map((entry) => (
                <AdaptationLogItem key={entry.id} entry={entry} compact />
              ))}
            </ul>
          )}
        </section>

        {/* 1-Click Patron Action Dock */}
        <div className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-3 sm:grid-cols-4">
          <m.button
            type="button"
            {...tactileTapSubtle}
            onClick={() => {
              hapticShort();
              onClose();
              onOpenLoanFor(trader.id);
            }}
            className="tao-btn-primary min-h-[44px] gap-1.5 rounded-xl px-3 text-xs font-black"
          >
            <BadgePlus className="h-4 w-4 text-amber-300" /> Borç Ver
          </m.button>
          <m.button
            type="button"
            {...tactileTapSubtle}
            onClick={() => {
              hapticMedium();
              onSendEnforcerTo(trader.id, trader.nickname);
            }}
            className="tao-btn-danger min-h-[44px] gap-1.5 rounded-xl px-3 text-xs font-black"
          >
            <ShieldAlert className="h-4 w-4 text-rose-200" /> Çırak Sal
          </m.button>
          <m.button
            type="button"
            {...tactileTapSubtle}
            disabled={!canCollect}
            onClick={() => {
              if (!primaryDebt || !canCollect) return;
              hapticMedium();
              onCollectFromTrader(trader, primaryDebt);
            }}
            className="tao-btn-ghost min-h-[44px] gap-1.5 rounded-xl border-emerald-500/45 bg-emerald-500/15 px-3 text-xs font-black text-emerald-200 hover:bg-emerald-500/25"
          >
            <Banknote className="h-4 w-4 text-emerald-300" /> Tahsil Et
          </m.button>
        </div>
      </div>
    </BottomSheet>
  );
};
