import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckSquare,
  Coffee,
  Flame,
  Play,
  ShieldAlert,
  Square,
  Volume2,
  Zap,
} from "lucide-react";
import { m } from "framer-motion";
import { HeroAmbientCanvas } from "./HeroAmbientCanvas";
import { CharacterAvatar } from "./CharacterAvatar";
import {
  previewCharacterVoice,
  stopSpeaking,
  TraderVoiceId,
} from "../utils/tts";
import { voiceBus } from "../utils/voiceBus";
import { cinematicDirector } from "../utils/cinematicDirector";
import { hapticShort } from "../utils/haptics";
import type { AuthIdentity, AuthSettings } from "../utils/authTypes";

// TODO-AUTH-001: hesap şeridi + giriş paneli ayrı chunk'ta yüklenir (ilk açılış bütçesi).
const HeroAccountStripLazy = React.lazy(() =>
  import("./HeroAccountStrip").then((mod) => ({ default: mod.HeroAccountStripLazy }))
);

interface HeroGateProps {
  livePrices: Record<string, number>;
  binanceConnected: boolean;
  supabaseReady: boolean;
  inviteCupCode?: string | null;
  onEnter: () => void;
  authIdentity?: AuthIdentity | null;
  authSettings?: AuthSettings | null;
  authConfigured?: boolean;
  authStatus?: "loading" | "ready";
  /** Panel açılışında sağlayıcı durumunu tazele (AUTH-001). */
  onRefreshAuthSettings?: () => void | Promise<unknown>;
  onSignOut?: () => void;
}

const PREVIEW_TRADERS: Array<{
  id: TraderVoiceId;
  name: string;
  tag: string;
  motto: string;
  color: string;
  accentText: string;
  ambientGlow: string;
}> = [
  {
    id: "selo",
    name: "Selo Roket",
    tag: "75x Tilt · AI Ses",
    motto: "Stop korkakların işidir, bas 75x'i ya köşk ya çukur!",
    color: "text-rose-300 border-rose-500/45 bg-rose-950/45",
    accentText: "text-rose-300",
    ambientGlow: "rgba(244, 63, 94, 0.22)",
  },
  {
    id: "mehmet",
    name: "Fitilci Mehmet",
    tag: "50x Fitil · AI Ses",
    motto: "İğne fitili nerede patlarsa ben tersinden orada avlarım.",
    color: "text-amber-300 border-amber-500/45 bg-amber-950/45",
    accentText: "text-amber-300",
    ambientGlow: "rgba(245, 158, 11, 0.22)",
  },
  {
    id: "nuri",
    name: "Fonlama Nuri",
    tag: "25x Funding · AI Ses",
    motto: "Kalabalık aynı yöne yığılırsa fonlama onları kurutur.",
    color: "text-cyan-300 border-cyan-500/45 bg-cyan-950/45",
    accentText: "text-cyan-300",
    ambientGlow: "rgba(34, 211, 238, 0.20)",
  },
  {
    id: "kemal",
    name: "Tahta Kemal",
    tag: "20x OBI · AI Ses",
    motto: "Sahte duvarı saniyesinde okurum, tahta yalan söylemez.",
    color: "text-emerald-300 border-emerald-500/45 bg-emerald-950/45",
    accentText: "text-emerald-300",
    ambientGlow: "rgba(16, 185, 129, 0.20)",
  },
  {
    id: "sevil",
    name: "Madam Sevil",
    tag: "10x Disiplin · AI Ses",
    motto: "Disiplinli bekleyen kazanır; acele eden masada kalır.",
    color: "text-violet-300 border-violet-500/45 bg-violet-950/45",
    accentText: "text-violet-300",
    ambientGlow: "rgba(167, 139, 250, 0.22)",
  },
  {
    id: "tefeci",
    name: "Tefeci Reis",
    tag: "Senet Patronu · AI Ses",
    motto: "Yeraltı kahvehanesine hoş geldin reis, senetler masada hazır.",
    color: "text-orange-300 border-orange-500/45 bg-orange-950/45",
    accentText: "text-orange-300",
    ambientGlow: "rgba(249, 115, 22, 0.22)",
  },
];

export const HeroGate: React.FC<HeroGateProps> = ({
  livePrices,
  binanceConnected,
  supabaseReady,
  inviteCupCode,
  onEnter,
  authIdentity = null,
  authSettings = null,
  authConfigured = false,
  authStatus = "ready",
  onRefreshAuthSettings,
  onSignOut,
}) => {
  // Efe BANNER: Mandatory hard confirmation gate before entering the simulation
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [speakingId, setSpeakingId] = useState<TraderVoiceId | null>(null);
  const [featuredId, setFeaturedId] = useState<TraderVoiceId>("tefeci");
  const [entering, setEntering] = useState(false);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    return voiceBus.subscribe((s) => {
      const sp = s.speaking ? s.speaker : null;
      setSpeakingId(sp);
      if (sp) setFeaturedId(sp);
    });
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || cinematicDirector.getQuality() === "low") return;
    const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    setParallax({ x: nx * -16, y: ny * -10 });
  };

  // TODO-004: 420ms cinematic door-dive entry into the underground terminal
  const handleEnterDive = () => {
    if (!riskAccepted || entering) return;
    stopSpeaking();
    hapticShort();
    if (cinematicDirector.getQuality() === "low") {
      onEnter();
      return;
    }
    setEntering(true);
    window.setTimeout(() => {
      onEnter();
    }, 420);
  };

  const handleAuditionClick = (id: TraderVoiceId) => {
    hapticShort();
    setFeaturedId(id);
    if (speakingId === id) {
      stopSpeaking();
    } else {
      previewCharacterVoice(id);
    }
  };

  const featuredTrader =
    PREVIEW_TRADERS.find((t) => t.id === featuredId) ?? PREVIEW_TRADERS[5];
  const featuredSpeaking = speakingId === featuredTrader.id;

  return (
    <div
      onPointerMove={handlePointerMove}
      className={`relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050608] px-3 py-3 text-center transition-all duration-[420ms] ease-out sm:px-4 sm:py-3.5 ${
        entering ? "scale-[1.12] opacity-0 brightness-125" : "scale-100 opacity-100"
      }`}
    >
      {/* TODO-004 Plane 1 (Far 0.65x): Full-Bleed Istanbul Underground Kahvehane Backdrop */}
      <picture
        className="pointer-events-none absolute -inset-6 transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: `translate3d(${(parallax.x * 0.65).toFixed(1)}px, ${(parallax.y * 0.65).toFixed(1)}px, 0) scale(1.05)`,
        }}
      >
        <source
          media="(max-width: 767px)"
          srcSet="/scenes/hero-kahvehane-bg-mobile.avif"
          type="image/avif"
        />
        <source srcSet="/scenes/hero-kahvehane-bg.avif" type="image/avif" />
        <source
          media="(max-width: 767px)"
          srcSet="/scenes/hero-kahvehane-bg-mobile.webp"
          type="image/webp"
        />
        <img
          src="/scenes/hero-kahvehane-bg.webp"
          alt=""
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover opacity-58"
        />
      </picture>

      {/* TODO-004 + TODO-VIS-012 Plane 2 (Mid 1.05x): Character-Reactive 400ms Lantern Warmth & Rain Haze */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: `translate3d(${(parallax.x * 1.05).toFixed(1)}px, ${(parallax.y * 1.05).toFixed(1)}px, 0)`,
        }}
      >
        <div
          data-testid="hero-accent-glow"
          data-accent-id={featuredTrader.id}
          className="absolute inset-0 transition-colors duration-[400ms] ease-out"
          style={{ backgroundColor: featuredTrader.ambientGlow }}
        />
        <div className="hidden sm:block absolute top-[4%] left-[12%] h-64 w-64 rounded-full bg-amber-500/18 blur-[80px]" />
        <div className="hidden sm:block absolute top-[14%] right-[10%] h-72 w-72 rounded-full bg-red-600/14 blur-[90px]" />
      </div>

      {/* Atmospheric vignette + dark readability veil */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(5,6,8,0.34)_0%,rgba(5,6,8,0.82)_64%,rgba(5,6,8,0.96)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-black/38 to-[#050608]/95" />

      {/* TODO-004 + TODO-VIS-012 Plane 3 (Near 1.35x): Warm Lantern Cone + Rain + Motes + Tea Steam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: `translate3d(${(parallax.x * 1.35).toFixed(1)}px, ${(parallax.y * 1.35).toFixed(1)}px, 0)`,
        }}
      >
        <HeroAmbientCanvas rain accentId={featuredId} />
      </div>

      {/* Golden door-dive light bloom flash on terminal entry */}
      {entering && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.45)_0%,rgba(220,38,38,0.22)_45%,transparent_80%)] transition-opacity duration-300"
        />
      )}

      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative z-10 mx-auto w-full max-w-3xl space-y-2.5 sm:space-y-3"
      >
        {/* Live telemetry pill */}
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-amber-500/35 bg-black/80 px-3.5 py-1 font-mono text-[11px] text-zinc-200 shadow-2xl backdrop-blur-md tabular-nums">
          <span
            className={`inline-flex items-center gap-1.5 font-bold ${
              binanceConnected ? "text-emerald-400" : "text-amber-400"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                binanceConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {binanceConnected ? "GERÇEK BORSA AKIŞI CANLI" : "GERÇEK VERİ BAĞLANIYOR..."}
          </span>
          <span className="text-zinc-700">|</span>
          <span>
            BTC{" "}
            <strong className="text-white">
              {binanceConnected && livePrices.BTCUSDT
                ? `$${livePrices.BTCUSDT.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : "—"}
            </strong>
          </span>
          <span>
            ETH{" "}
            <strong className="text-white">
              {binanceConnected && livePrices.ETHUSDT
                ? `$${livePrices.ETHUSDT.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : "—"}
            </strong>
          </span>
          <span>
            SOL{" "}
            <strong className="text-white">
              {binanceConnected && livePrices.SOLUSDT
                ? `$${livePrices.SOLUSDT.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : "—"}
            </strong>
          </span>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-md border border-amber-500/45 bg-black/65 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.18em] text-amber-300 uppercase backdrop-blur-sm">
            <Coffee className="h-3 w-3" />
            YERALTI KAHVEHANESİ &amp; DÖVİZ BÜROSU // %100 GERÇEK VERİ
          </div>
          {inviteCupCode && (
            <div className="mx-auto max-w-md rounded-xl border border-cyan-500/50 bg-cyan-950/70 px-3.5 py-1.5 text-xs text-cyan-100 shadow-lg backdrop-blur-sm">
              Davet Kodu Algılandı:{" "}
              <strong className="font-mono tracking-widest text-cyan-300">
                {inviteCupCode}
              </strong>{" "}
              — Onaylayıp girdiğinde Mahalle Kupası ekranı otomatik açılır (üyelik gerekmez).
            </div>
          )}
          <h1 className="font-display text-4xl leading-none font-black tracking-tight text-white uppercase drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] sm:text-5xl lg:text-[3.35rem]">
            TEFECİ{" "}
            <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-red-500 bg-clip-text text-transparent">
              TERMİNALİ
            </span>
          </h1>
          <p className="mx-auto max-w-xl text-xs leading-snug text-zinc-200 drop-shadow sm:text-sm">
            Sıfır mock veri! Gerçek Binance/OKX fiyat, fonlama ve geçmiş mum kayıtları üstünde çalışan
            5 mahalle trader&apos;ı, patron Tefeci Reis ve her karaktere özel Türkçe AI seslendirme.
          </p>
        </div>

        {/* TODO-004 + TODO-VIS-012: Compact Selected Character Live 3-Frame Lip-Sync Spotlight Stage */}
        <div className="mx-auto max-w-2xl space-y-2">
          <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-black/80 via-[#160d07]/85 to-black/80 p-2.5 text-left shadow-2xl backdrop-blur-md sm:flex-row sm:px-3.5 sm:py-2.5">
            <div className="relative shrink-0">
              <CharacterAvatar
                traderId={featuredTrader.id}
                alt={featuredTrader.name}
                sizeClass="h-14 w-14 sm:h-16 sm:w-16"
                roundedClass="rounded-2xl"
                className="shadow-[0_0_24px_rgba(245,158,11,0.3)]"
              />
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <span className="font-display text-sm font-black tracking-wider text-white uppercase sm:text-base">
                  {featuredTrader.name}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${featuredTrader.color}`}
                >
                  {featuredTrader.tag}
                </span>
                {featuredSpeaking && (
                  <span className="rounded bg-amber-500/25 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200 uppercase">
                    LIP-SYNC CANLI
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs leading-snug text-zinc-200 italic">
                &ldquo;{featuredTrader.motto}&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAuditionClick(featuredTrader.id)}
              className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 font-mono text-[11px] font-black uppercase transition active:scale-95 ${
                featuredSpeaking
                  ? "border-amber-300 bg-amber-500/25 text-amber-100"
                  : "border-amber-500/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
              }`}
            >
              {featuredSpeaking ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Durdur
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Sesi Dinle
                </>
              )}
            </button>
          </div>

          <div className="font-mono text-[10px] font-bold tracking-widest text-amber-300/90 uppercase">
            Karakterin üstüne tıkla — Sahneye al &amp; Türkçe AI sesini anında dinle
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
            {PREVIEW_TRADERS.map((t) => {
              const playing = speakingId === t.id;
              const selected = featuredId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`hero-trader-${t.id}`}
                  aria-pressed={selected}
                  onClick={() => handleAuditionClick(t.id)}
                  className={`group flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-left text-[11px] shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 active:scale-[0.98] ${
                    playing
                      ? "border-amber-300 bg-amber-950/75 ring-1 ring-amber-400/70"
                      : selected
                      ? `${t.color} ring-1 ring-white/30`
                      : t.color
                  }`}
                >
                  <CharacterAvatar
                    traderId={t.id}
                    alt={t.name}
                    sizeClass="h-9 w-9"
                    roundedClass="rounded-lg"
                  />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate font-display text-xs font-black text-white">
                      {t.name}
                    </div>
                    <div className="truncate font-mono text-[9px] opacity-85">{t.tag}</div>
                  </div>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                      playing
                        ? "border-amber-300/70 bg-amber-400/20 text-amber-200"
                        : "border-white/15 bg-black/40 text-zinc-200 group-hover:border-amber-400/50"
                    }`}
                  >
                    {playing ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Play className="h-2.5 w-2.5 fill-current" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Efe BANNER: Mandatory Hard Game & Simulation Risk Gate */}
        <div
          data-testid="efe-risk-banner"
          className="mx-auto max-w-2xl rounded-2xl border-2 border-amber-500/65 bg-gradient-to-b from-[#1e1209]/92 via-[#19090b]/92 to-[#090a0e]/95 px-3.5 py-2.5 text-left shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center gap-2 text-[11px] font-black tracking-wider text-amber-300 uppercase">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            ZORUNLU SİMÜLASYON &amp; RİSK ONAYI (EFE BANNER)
          </div>
          <p className="mt-1 text-[11px] leading-snug text-zinc-200 sm:text-xs">
            <strong className="text-white">BU BİR OYUN &amp; SİMÜLASYONDUR!</strong> Gerçek borsa
            hesabına emir gönderilmez, gerçek para riski yoktur ve burada geçen sokak jargonu
            diyaloglar kesinlikle <strong className="text-amber-300">yatırım tavsiyesi değildir</strong>.
            Ekrandaki tüm fiyat, fonlama ve mum verileri gerçek borsa kayıtlarıdır; hiçbir kazanç
            garantisi sunmaz.
          </p>

          <button
            type="button"
            role="checkbox"
            aria-checked={riskAccepted}
            onClick={() => {
              hapticShort();
              setRiskAccepted((prev) => !prev);
            }}
            className={`mt-2 flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[11px] font-bold transition active:scale-[0.99] sm:text-xs ${
              riskAccepted
                ? "border-emerald-500/75 bg-emerald-950/55 text-emerald-100"
                : "border-amber-500/50 bg-black/65 text-amber-100 hover:bg-black/80"
            }`}
          >
            {riskAccepted ? (
              <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <Square className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span>
              OKUDUM VE ONAYLIYORUM: Bu uygulamanın %100 kurgusal bir oyun/simülasyon olduğunu, gerçek
              para riski ve yatırım tavsiyesi içermediğini kabul ediyorum.
            </span>
          </button>
        </div>

        {/* TODO-AUTH-001: hesap şeridi (lazy chunk) — Google birincil, e-posta alternatif, misafir açık */}
        <HeroAccountStripLazy
          identity={authIdentity}
          settings={authSettings}
          configured={authConfigured}
          status={authStatus}
          onRefreshSettings={onRefreshAuthSettings}
          onSignOut={onSignOut}
        />

        {/* Enter CTA (locked until mandatory confirmation is checked) */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            data-testid="hero-enter-btn"
            disabled={!riskAccepted || entering}
            onClick={handleEnterDive}
            className={`group relative inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl border-2 px-8 py-2.5 font-display text-base font-black tracking-[0.14em] uppercase transition-all duration-200 sm:min-h-[50px] sm:px-11 sm:py-3 sm:text-lg ${
              riskAccepted
                ? "cursor-pointer border-amber-400/80 bg-gradient-to-r from-red-700 via-red-600 to-amber-600 text-white shadow-[0_10px_42px_rgba(220,38,38,0.45)] hover:scale-[1.02] hover:brightness-110 active:scale-[0.99]"
                : "cursor-not-allowed border-zinc-800 bg-zinc-900/85 text-zinc-500 opacity-75"
            }`}
          >
            <Zap
              className={`h-5 w-5 transition-transform ${
                riskAccepted ? "fill-amber-300 text-amber-300 group-hover:rotate-12" : "text-zinc-600"
              }`}
            />
            {entering
              ? "KAPI AÇILIYOR..."
              : riskAccepted
                ? "KAHVEHANEYE GİR"
                : "ÖNCE YUKARIDAKİ ONAYI İŞARETLE"}
          </button>

          <div
            data-testid="hero-trust-strip"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full bg-black/55 px-4 py-1 text-[11px] text-zinc-300 backdrop-blur-sm"
          >
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              6 Benzersiz Türkçe AI Ses &amp; Lip-Sync
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Supabase Frankfurt: {supabaseReady ? "Hazır (v7)" : "Yapılandırılmadı"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-red-400" />
              Sıfır Mock · %100 Gerçek Borsa Verisi
            </span>
          </div>
        </div>
      </m.div>
    </div>
  );
};
