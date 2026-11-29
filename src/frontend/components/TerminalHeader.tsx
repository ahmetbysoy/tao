import React, { useEffect, useState } from "react";
import {
  Activity,
  BadgePlus,
  Database,
  Download,
  Mic,
  MicOff,
  Radio,
  Sliders,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { hapticShort } from "../utils/haptics";
import { pwaNotifications } from "../utils/pwaNotifications";
import { ROOM_ORDER, ROOM_THEMES } from "../utils/roomThemes";
import { NavTab } from "./BottomNav";
import { CharacterAvatar } from "./CharacterAvatar";

export interface PriceTick {
  price: number;
  prevPrice: number;
  updatedAtMs: number;
}

interface TerminalHeaderProps {
  ticks: Record<string, PriceTick>;
  binanceConnected: boolean;
  supabaseConnected: boolean;
  workerHealthy: boolean | null;
  sfxOn: boolean;
  ttsOn: boolean;
  hapticsOn: boolean;
  shakeOn: boolean;
  crtOn: boolean;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onToggleSfx: () => void;
  onToggleTts: () => void;
  onToggleHaptics: () => void;
  onToggleShake: () => void;
  onToggleCrt: () => void;
  onOpenSettings: () => void;
  onOpenLoanModal: () => void;
  onTriggerPulse: () => void;
  triggerBusy: boolean;
}

const SYMBOLS = [
  { key: "BTCUSDT", label: "BTC", decimals: 2 },
  { key: "ETHUSDT", label: "ETH", decimals: 2 },
  { key: "SOLUSDT", label: "SOL", decimals: 3 },
];

const STALE_HEADER_MS = 5_000;

export const TerminalHeader: React.FC<TerminalHeaderProps> = ({
  ticks,
  binanceConnected,
  supabaseConnected,
  workerHealthy,
  sfxOn,
  ttsOn,
  activeTab,
  onSelectTab,
  onToggleSfx,
  onToggleTts,
  onOpenSettings,
  onOpenLoanModal,
  onTriggerPulse,
  triggerBusy,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [canInstallPwa, setCanInstallPwa] = useState(() =>
    pwaNotifications.canPromptInstall()
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    const unsubPwa = pwaNotifications.subscribe(() => {
      setCanInstallPwa(pwaNotifications.canPromptInstall());
    });
    return () => {
      window.clearInterval(id);
      unsubPwa();
    };
  }, []);

  const activeRoomTheme = ROOM_THEMES[activeTab] ?? ROOM_THEMES.market;

  return (
    <header
      className={`sticky top-0 z-30 border-b bg-[#07080d]/92 shadow-[0_8px_30px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-colors duration-300 ${activeRoomTheme.headerBorderClass}`}
    >
      {/* Room-colored architectural HUD top beam */}
      <div
        aria-hidden="true"
        className={`pointer-events-none h-[2px] w-full bg-gradient-to-r ${activeRoomTheme.headerBeamClass}`}
      />
      <div className="mx-auto flex max-w-[1440px] flex-col gap-1.5 px-2.5 py-1.5 sm:px-4 lg:flex-row lg:flex-nowrap lg:items-center lg:justify-between lg:gap-2 lg:py-2">
        {/* Brand + Status Pills + Mobile Primary Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <CharacterAvatar
              traderId="tefeci"
              alt="Patron Tefeci Reis"
              sizeClass="h-9 w-9 lg:h-10 lg:w-10"
              roundedClass="rounded-xl"
              className="shadow-[0_0_16px_rgba(245,158,11,0.22)]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="whitespace-nowrap font-display text-sm font-black tracking-wider text-white uppercase lg:text-base">
                  TEFECİ <span className="text-amber-400">//</span>{" "}
                  <span className="text-red-500">CANLI</span>
                </h1>
                <span
                  className={`hidden shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold sm:inline-block ${activeRoomTheme.badgeClass}`}
                >
                  {activeRoomTheme.code}
                </span>
              </div>
              <div className="mt-0.5 flex flex-nowrap items-center gap-1.5 font-mono text-[9px] whitespace-nowrap text-zinc-400 lg:gap-2 lg:text-[10px]">
                <span className="inline-flex items-center gap-0.5">
                  <Radio
                    className={`h-2.5 w-2.5 lg:h-3 lg:w-3 ${
                      binanceConnected ? "text-emerald-400" : "text-red-500"
                    }`}
                  />
                  <span className="hidden sm:inline">WSS:</span>
                  {binanceConnected ? "CANLI" : "KOPUK"}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Database
                    className={`h-2.5 w-2.5 lg:h-3 lg:w-3 ${
                      supabaseConnected ? "text-emerald-400" : "text-amber-400"
                    }`}
                  />
                  {supabaseConnected ? "RT" : "SENK"}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Activity
                    className={`h-2.5 w-2.5 lg:h-3 lg:w-3 ${
                      workerHealthy === true
                        ? "text-emerald-400"
                        : workerHealthy === false
                        ? "text-red-400"
                        : "text-amber-400"
                    }`}
                  />
                  <span className="hidden sm:inline">MOTOR:</span>
                  {workerHealthy === true
                    ? "OK"
                    : workerHealthy === false
                    ? "ERR"
                    : "..."}
                </span>
              </div>
            </div>
          </div>

          {/* Mobile Compact Single-Row Actions (>=44px touch height, saves 52px vertical row) */}
          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            <button
              type="button"
              onClick={onToggleTts}
              aria-pressed={ttsOn}
              aria-label={ttsOn ? "AI Seslendirmeyi Kapat" : "AI Seslendirmeyi Aç"}
              title={ttsOn ? "AI Seslendirmeyi Kapat" : "AI Seslendirmeyi Aç"}
              className={`flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border transition active:scale-95 ${
                ttsOn
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-500"
              }`}
            >
              {ttsOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                hapticShort();
                onOpenSettings();
              }}
              aria-label="AI Ses Stüdyosu ve Ayarlar"
              title="AI Ses Stüdyosu, Kalite & Duyusal Ayarlar"
              className="flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-sky-500/45 bg-sky-500/12 text-sky-200 transition active:scale-95"
            >
              <Sliders className="h-4 w-4 text-sky-300" />
            </button>
            <button
              type="button"
              onClick={() => {
                hapticShort();
                onTriggerPulse();
              }}
              disabled={triggerBusy}
              aria-label="Kışkırt"
              title="Canlı emir defteri dengesiyle bir trader'ı tahtaya sür"
              className="flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-red-500/50 bg-red-600/20 text-red-200 transition active:scale-95 disabled:opacity-50"
            >
              <Zap className="h-4 w-4 text-red-400" />
            </button>
            <button
              type="button"
              onClick={() => {
                hapticShort();
                onOpenLoanModal();
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 px-2.5 text-xs font-black text-amber-200 transition active:scale-95"
            >
              <BadgePlus className="h-4 w-4 text-amber-400" />
              <span>Borç</span>
            </button>
          </div>
        </div>

        {/* Live Binance Futures Tickers (Ultra-slim on mobile, inline on desktop) */}
        <div className="grid grid-cols-3 gap-1 lg:flex lg:shrink-0 lg:items-center lg:gap-1">
          {SYMBOLS.map(({ key, label, decimals }) => {
            const tick = ticks[key];
            const fresh =
              binanceConnected &&
              Boolean(tick?.price) &&
              nowMs - (tick?.updatedAtMs ?? 0) <= STALE_HEADER_MS;
            const px = tick?.price ?? 0;
            const delta = tick ? tick.price - tick.prevPrice : 0;
            const up = delta >= 0;
            return (
              <div
                key={key}
                className={`flex items-center justify-between gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] tabular-nums lg:rounded-lg lg:px-1.5 lg:py-1 lg:text-[10px] 2xl:px-2 2xl:text-[11px] ${
                  fresh
                    ? "border-zinc-800 bg-zinc-950/90"
                    : "border-red-900/60 bg-red-950/25"
                }`}
              >
                <span className="font-bold text-zinc-400">{label}</span>
                {fresh ? (
                  <span
                    className={`truncate font-bold transition-colors ${
                      up ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    $
                    {px.toLocaleString("en-US", {
                      minimumFractionDigits: decimals,
                      maximumFractionDigits: decimals,
                    })}
                  </span>
                ) : (
                  <span className="font-bold text-red-400">KOPUK</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Controls Bar: Single-Row Architectural Navigation + Quick Audio + Studio */}
        <div className="hidden lg:flex lg:shrink-0 lg:items-center lg:gap-1.5">
          {/* Desktop Section Switcher (Room-colored architectural tabs + 1–5 hotkey badges) */}
          <div className="flex items-center gap-0.5 rounded-xl border border-zinc-800/90 bg-zinc-950/90 p-0.5">
            {ROOM_ORDER.map((id, idx) => {
              const roomTheme = ROOM_THEMES[id];
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={`${roomTheme.title} (Kısayol: ${idx + 1})`}
                  onClick={() => {
                    hapticShort();
                    onSelectTab(id);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-bold whitespace-nowrap transition 2xl:px-2.5 2xl:text-xs ${
                    isActive
                      ? roomTheme.navActiveDesktopClass
                      : "border border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-white"
                  }`}
                >
                  <span>{roomTheme.shortLabel}</span>
                  <kbd className="hidden rounded border border-current/25 bg-black/30 px-1 py-0.2 font-mono text-[9px] opacity-65 2xl:inline-block">
                    {idx + 1}
                  </kbd>
                </button>
              );
            })}
          </div>

          {/* Desktop Action Buttons */}
          <button
            type="button"
            onClick={() => {
              hapticShort();
              onTriggerPulse();
            }}
            disabled={triggerBusy}
            title="Canlı emir defteri dengesiyle bir trader'ı işleme sok"
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-red-500/50 bg-red-600/20 px-2.5 text-xs font-bold whitespace-nowrap text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5 text-red-400" />
            <span>Kışkırt</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticShort();
              onOpenLoanModal();
            }}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 px-2.5 text-xs font-bold whitespace-nowrap text-amber-200 transition hover:bg-amber-500/25"
          >
            <BadgePlus className="h-3.5 w-3.5 text-amber-400" />
            <span>Borç Ver</span>
          </button>

          {/* Desktop Sensory Quick Switches + Unified AI Voice Studio / Quality Drawer */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleTts}
              aria-pressed={ttsOn}
              title={ttsOn ? "AI Seslendirmeyi Kapat" : "AI Seslendirmeyi Aç"}
              className={`flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border px-2 text-[11px] font-bold transition active:scale-95 ${
                ttsOn
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-500"
              }`}
            >
              {ttsOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleSfx}
              aria-pressed={sfxOn}
              title={sfxOn ? "Ses Efektlerini Kapat" : "Ses Efektlerini Aç"}
              className={`flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border px-2 text-[11px] font-bold transition active:scale-95 ${
                sfxOn
                  ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-800 bg-zinc-900 text-zinc-500"
              }`}
            >
              {sfxOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {canInstallPwa && (
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  void pwaNotifications.promptInstall();
                }}
                title="TEFECİ Terminalini Ana Ekrana Kur (PWA)"
                className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-amber-400/55 bg-amber-500/20 px-2 text-[11px] font-black text-amber-100 transition hover:bg-amber-500/30 active:scale-95"
              >
                <Download className="h-3.5 w-3.5 text-amber-300" />
                <span>Kur</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                hapticShort();
                onOpenSettings();
              }}
              title="AI Ses Stüdyosu, Kalite & Duyusal Ayarlar"
              className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-sky-500/45 bg-sky-500/12 px-2 text-[11px] font-bold whitespace-nowrap text-sky-200 transition hover:bg-sky-500/20 active:scale-95"
            >
              <Sliders className="h-3.5 w-3.5 text-sky-300" />
              <span>Stüdyo</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
