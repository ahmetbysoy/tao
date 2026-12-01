import React, { useMemo, useState } from "react";
import { m } from "framer-motion";
import {
  Coffee,
  Coins,
  Crosshair,
  FileText,
  Flame,
  Landmark,
  Skull,
  Volume2,
  Zap,
} from "lucide-react";
import { DebtRow, MarketFundingRow, TraderRow } from "../utils/supabase";
import { hapticShort } from "../utils/haptics";
import { playClick } from "../utils/sfx";
import { speakStreetEvent, StreetEventKind, TraderVoiceId } from "../utils/tts";
import { SimulationDisclaimerBanner } from "./SimulationDisclaimerBanner";
import { CharacterAvatar } from "./CharacterAvatar";
import { resolveTraderExpression } from "../utils/avatars";
import { cinematicDirector } from "../utils/cinematicDirector";
import {
  computeZonePulse,
  KAHVEHANE_ZONE_IDS,
  KahvehaneZoneId,
  pickZoneFocusTarget,
  ZoneActivityStats,
  ZoneFocusCandidate,
} from "../utils/kahvehaneZonePulse";

export type { KahvehaneZoneId } from "../utils/kahvehaneZonePulse";

interface YeraltiKahvehaneMapProps {
  traders: TraderRow[];
  openPositions: Array<{
    traderId: string;
    symbol: string;
    side: "LONG" | "SHORT";
    leverage: number;
  }>;
  debts: DebtRow[];
  livePrices: Record<string, number>;
  fundingSnapshots: MarketFundingRow[];
  binanceConnected: boolean;
  openPnlByTrader: Record<string, number>;
  recentLiqTraders: Record<string, number>;
  onOpenDossier?: (traderId: TraderVoiceId) => void;
  /** TODO-VIS-018: brings the 2.5D table stage into view when a zone is focused. */
  onFocusStage?: () => void;
}

const ZONE_META: Record<
  KahvehaneZoneId,
  {
    title: string;
    subtitle: string;
    borderClass: string;
    artSrc: string;
    titleClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  likidasyon_cukuru: {
    title: "Likidasyon Çukuru",
    subtitle: "Siren köşesi · Panik / ağır erime",
    borderClass: "border-red-500/55",
    artSrc: "/zones/likidasyon-cukuru.webp",
    titleClass: "text-red-300",
    Icon: Skull,
  },
  tefeci_masasi: {
    title: "Tefeci Masası & Senet",
    subtitle: "Geciken borç · Bileşik faiz baskısı",
    borderClass: "border-amber-500/55",
    artSrc: "/zones/tefeci-masasi.webp",
    titleClass: "text-amber-300",
    Icon: Landmark,
  },
  kaldirac_masasi: {
    title: "Kaldıraç Masası (Tahta)",
    subtitle: "Aktif açık pozisyon · Canlı PnL",
    borderClass: "border-emerald-500/45",
    artSrc: "/zones/kaldirac-masasi.webp",
    titleClass: "text-emerald-300",
    Icon: Flame,
  },
  cay_ocagi: {
    title: "Çay Ocağı & Ekran Başı",
    subtitle: "Beklemede · Gerçek sinyal taraması",
    borderClass: "border-zinc-700/80",
    artSrc: "/zones/cay-ocagi.webp",
    titleClass: "text-amber-200",
    Icon: Coffee,
  },
};

const TRADER_TAG: Record<string, { role: string; accent: string }> = {
  selo: { role: "FOMO / Tilt 75x", accent: "text-rose-300 border-rose-500/45" },
  mehmet: { role: "Fitil Avcısı", accent: "text-amber-300 border-amber-500/45" },
  nuri: { role: "Fonlama Avı", accent: "text-cyan-300 border-cyan-500/45" },
  kemal: { role: "Tahta OBI", accent: "text-emerald-300 border-emerald-500/45" },
  sevil: { role: "Madam Disiplin", accent: "text-violet-300 border-violet-500/45" },
};

function assignKahvehaneZone(params: {
  mood: string;
  openPositionsCount: number;
  openPnl: number;
  overdueDebtCount: number;
  recentLiqCount: number;
}): KahvehaneZoneId {
  if (
    params.mood === "panicked" ||
    params.mood === "busted" ||
    (params.recentLiqCount > 0 && params.openPnl <= -120)
  ) {
    return "likidasyon_cukuru";
  }
  if (params.overdueDebtCount > 0) {
    return "tefeci_masasi";
  }
  if (params.openPositionsCount > 0) {
    return "kaldirac_masasi";
  }
  return "cay_ocagi";
}

function formatFundingCountdown(nextFundingMs: number): string {
  if (!nextFundingMs || nextFundingMs <= Date.now()) return "Canlı";
  const sec = Math.max(0, Math.floor((nextFundingMs - Date.now()) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}s ${String(m).padStart(2, "0")}d`;
}

/**
 * FAZ B2: Yeraltı Kahvehanesi & Döviz Bürosu Canlı Mekan Haritası
 * Upgraded with 4 bespoke zone diorama artworks + living lip-sync CharacterAvatars.
 */
export const YeraltiKahvehaneMap: React.FC<YeraltiKahvehaneMapProps> = ({
  traders,
  openPositions,
  debts,
  livePrices,
  fundingSnapshots,
  binanceConnected,
  openPnlByTrader,
  recentLiqTraders,
  onOpenDossier,
  onFocusStage,
}) => {
  const [lastShout, setLastShout] = useState<{
    speakerId: TraderVoiceId;
    speaker: string;
    text: string;
  } | null>(null);

  const fundingBySym = useMemo(() => {
    const m: Record<string, MarketFundingRow> = {};
    for (const row of fundingSnapshots) {
      m[row.symbol] = row;
    }
    return m;
  }, [fundingSnapshots]);

  const placedTraders = useMemo(() => {
    const now = Date.now();
    const byZone: Record<
      KahvehaneZoneId,
      Array<{
        trader: TraderRow;
        zone: KahvehaneZoneId;
        openPnl: number;
        posCount: number;
        overdueCount: number;
        topPos?: { symbol: string; side: "LONG" | "SHORT"; leverage: number };
      }>
    > = {
      likidasyon_cukuru: [],
      tefeci_masasi: [],
      kaldirac_masasi: [],
      cay_ocagi: [],
    };

    for (const tr of traders) {
      const trPositions = openPositions.filter((p) => p.traderId === tr.id);
      const openPnl = openPnlByTrader[tr.id] ?? 0;
      const overdueCount = debts.filter(
        (d) =>
          d.trader_id === tr.id &&
          (d.status === "gecikti" ||
            (d.status === "aktif" && Number(d.due_date_ms) <= now))
      ).length;
      const recentLiq = (recentLiqTraders[tr.id] ?? 0) > now - 120_000 ? 1 : 0;

      const zone = assignKahvehaneZone({
        mood: tr.mood || "focused",
        openPositionsCount: trPositions.length,
        openPnl,
        overdueDebtCount: overdueCount,
        recentLiqCount: recentLiq,
      });

      byZone[zone].push({
        trader: tr,
        zone,
        openPnl,
        posCount: trPositions.length,
        overdueCount,
        topPos: trPositions[0],
      });
    }

    return byZone;
  }, [traders, openPositions, debts, openPnlByTrader, recentLiqTraders]);

  // TODO-VIS-018: real per-zone activity density → warm edge glow + focus target resolution
  const zoneActivity = useMemo(() => {
    const now = Date.now();
    const out = {} as Record<KahvehaneZoneId, ZoneActivityStats>;
    for (const zoneId of KAHVEHANE_ZONE_IDS) {
      const occupants = placedTraders[zoneId];
      out[zoneId] = {
        occupantCount: occupants.length,
        openPositions: occupants.reduce((sum, o) => sum + o.posCount, 0),
        overdueDebts: occupants.reduce((sum, o) => sum + o.overdueCount, 0),
        recentLiquidations: occupants.filter(
          (o) => (recentLiqTraders[o.trader.id] ?? 0) > now - 120_000
        ).length,
        netPnlUsd: occupants.reduce((sum, o) => sum + o.openPnl, 0),
        maxLeverage: occupants.reduce((max, o) => Math.max(max, o.topPos?.leverage ?? 0), 0),
      };
    }
    return out;
  }, [placedTraders, recentLiqTraders]);

  const zonePulses = useMemo(() => {
    const out = {} as Record<KahvehaneZoneId, ReturnType<typeof computeZonePulse>>;
    for (const zoneId of KAHVEHANE_ZONE_IDS) {
      out[zoneId] = computeZonePulse(zoneActivity[zoneId]);
    }
    return out;
  }, [zoneActivity]);

  // Zone-level bridge: pick the genuinely busiest occupant, then hand the camera to it.
  const handleFocusZone = (zoneId: KahvehaneZoneId) => {
    const occupants = placedTraders[zoneId];
    const candidates: ZoneFocusCandidate[] = occupants.map((o) => ({
      traderId: o.trader.id,
      positions: o.posCount,
      absPnlUsd: Math.abs(o.openPnl),
      overdueDebts: o.overdueCount,
      maxLeverage: o.topPos?.leverage ?? 0,
    }));
    const focusTraderId = pickZoneFocusTarget(candidates);
    if (!focusTraderId) return; // Boş bölgede sahte odak yok — masa temiz kalır.
    const target = occupants.find((o) => o.trader.id === focusTraderId);
    if (!target) return;

    hapticShort();
    playClick();
    cinematicDirector.emit({
      kind: "focus_seat",
      traderId: focusTraderId,
      label: zoneId,
    });
    onFocusStage?.();
  };

  const handleTapTrader = (
    tr: TraderRow,
    zone: KahvehaneZoneId,
    openPnl: number
  ) => {
    hapticShort();
    playClick();
    const voiceId = (["selo", "mehmet", "nuri", "kemal", "sevil"].includes(tr.id)
      ? tr.id
      : "tefeci") as TraderVoiceId;

    let kind: StreetEventKind = "wick_catch";
    if (zone === "likidasyon_cukuru") {
      kind = "liquidation";
    } else if (zone === "tefeci_masasi") {
      kind = "debt_pressure";
    } else if (
      tr.last_signal?.toLowerCase().includes("tilt") ||
      tr.last_signal?.toLowerCase().includes("hata")
    ) {
      kind = "tilt_revenge";
    } else if (tr.id === "nuri") {
      kind = "funding_squeeze";
    } else if (openPnl >= 10) {
      kind = "big_profit";
    } else if (openPnl <= -10) {
      kind = "big_loss";
    }

    const seed =
      (livePrices.BTCUSDT || 60000) +
      Math.abs(openPnl) * 10 +
      Number(tr.balance || 0);
    const delivery = speakStreetEvent(voiceId, kind, seed, true);
    // TODO-005: Bridge 4-Zone Command Strip directly to 2.5D Kahvehane Camera Rig
    cinematicDirector.emit({
      kind: "focus_seat",
      traderId: voiceId,
      label: zone,
    });
    onFocusStage?.();
    setLastShout({
      speakerId: voiceId,
      speaker: tr.nickname,
      text: delivery.text,
    });
  };

  return (
    <section className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#120d08]/95 via-[#09090d]/95 to-[#0a0c12]/95 p-3.5 shadow-2xl sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-amber-300 uppercase sm:text-base">
              <Coffee className="h-4 w-4 text-amber-400" />
              Yeraltı Kahvehanesi &amp; Döviz Bürosu
            </h2>
            <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              4 CANLI BÖLGE · 2.5D SENKRON
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Beş karakter gerçek piyasa verisine göre masalar arasında kayar — dokun: 2.5D kamerayı odakla &amp; AI sesle konuştur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-950/30 px-2 py-1 font-bold text-cyan-300">
            <Coins className="h-3 w-3" />
            DÖVİZ &amp; FONLAMA PANOSU
          </span>
        </div>
      </div>

      {/* Real Exchange Funding Rate LED Board */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(["BTCUSDT", "ETHUSDT", "SOLUSDT"] as const).map((sym) => {
          const snap = fundingBySym[sym];
          const px = livePrices[sym] || snap?.mark_price || 0;
          const ratePct = snap ? snap.funding_rate * 100 : null;
          const hot = ratePct !== null && Math.abs(ratePct) >= 0.008;
          const decimals = sym === "SOLUSDT" ? 3 : 2;
          return (
            <div
              key={sym}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 font-mono text-xs tabular-nums ${
                hot
                  ? "border-amber-500/50 bg-amber-950/25"
                  : "border-zinc-800/90 bg-black/55"
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-white">{sym.replace("USDT", "")}</span>
                  <span className="text-[10px] text-zinc-400">
                    {px > 0
                      ? `$${px.toLocaleString("en-US", {
                          minimumFractionDigits: decimals,
                          maximumFractionDigits: decimals,
                        })}`
                      : binanceConnected
                      ? "Yükleniyor"
                      : "KOPUK"}
                  </span>
                </div>
                <div className="mt-0.5 text-[9px] text-zinc-500 uppercase">
                  {snap
                    ? `${snap.source === "binance_futures" ? "BINANCE" : "OKX SWAP"} · ${formatFundingCountdown(
                        snap.next_funding_ms
                      )}`
                    : "Gerçek fonlama bekleniyor"}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] text-zinc-500 uppercase">Funding</div>
                <div
                  className={`font-black ${
                    ratePct === null
                      ? "text-zinc-500"
                      : ratePct > 0
                      ? "text-emerald-400"
                      : ratePct < 0
                      ? "text-rose-400"
                      : "text-zinc-300"
                  }`}
                >
                  {ratePct !== null
                    ? `${ratePct >= 0 ? "+" : ""}${ratePct.toFixed(4)}%`
                    : "—"}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Illustrated Interactive Kahvehane Zones */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {KAHVEHANE_ZONE_IDS.map((zoneId) => {
          const meta = ZONE_META[zoneId];
          const Icon = meta.Icon;
          const occupants = placedTraders[zoneId];
          const pulse = zonePulses[zoneId];
          const activity = zoneActivity[zoneId];

          return (
            <div
              key={zoneId}
              data-testid={`kahvehane-zone-${zoneId}`}
              data-zone-tier={pulse.tier}
              data-zone-intensity={pulse.intensity01.toFixed(3)}
              data-zone-live-events={String(pulse.liveEvents)}
              style={{ boxShadow: pulse.glowShadow }}
              className={`relative overflow-hidden rounded-xl border bg-zinc-950 ${meta.borderClass}`}
            >
              {/* Bespoke illustrated zone diorama backdrop */}
              <img
                src={meta.artSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/78 to-[#07080c]/95" />

              <div className="relative z-10 p-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    data-testid={`kahvehane-zone-focus-${zoneId}`}
                    onClick={() => handleFocusZone(zoneId)}
                    disabled={occupants.length === 0}
                    aria-label={`${meta.title} bölgesini 2.5D masada odakla`}
                    className={`group flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg px-1 text-left transition hover:bg-white/5 active:scale-95 disabled:cursor-default disabled:opacity-80`}
                  >
                    <Icon className={`h-4 w-4 ${meta.titleClass}`} />
                    <span
                      className={`font-display text-xs font-black tracking-wide uppercase ${meta.titleClass}`}
                    >
                      {meta.title}
                    </span>
                    <Crosshair className="h-3 w-3 text-zinc-400 transition group-hover:text-amber-300" />
                  </button>
                  <span className="rounded-full border border-white/10 bg-black/65 px-2 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur-sm">
                    {occupants.length} kişi
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] text-zinc-300/85">{meta.subtitle}</p>

                {/* TODO-VIS-018: gerçek pozisyon/olay yoğunluğuna bağlı sıcak kenar nabzı */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    data-testid={`kahvehane-zone-density-${zoneId}`}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"
                  >
                    <div
                      className="h-full rounded-full transition-[width,background-color] duration-500 ease-out"
                      style={{
                        width: `${Math.max(4, Math.round(pulse.intensity01 * 100))}%`,
                        backgroundColor: pulse.ringColor,
                      }}
                    />
                  </div>
                  <span
                    className="shrink-0 font-mono text-[9px] font-black uppercase tabular-nums"
                    style={{ color: pulse.ringColor }}
                  >
                    {pulse.label} · {activity.maxLeverage > 0 ? `${activity.maxLeverage}x` : pulse.tier}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {occupants.length === 0 ? (
                    <span className="rounded-lg bg-black/45 px-2.5 py-1.5 font-mono text-[10px] text-zinc-400 italic">
                      Masa şu an sakin...
                    </span>
                  ) : (
                    occupants.map(({ trader, openPnl, topPos }) => {
                      const metaTag = TRADER_TAG[trader.id] ?? {
                        role: "Trader",
                        accent: "text-zinc-200 border-zinc-700",
                      };
                      const exp = resolveTraderExpression({
                        trader,
                        openPnl,
                        recentlyLiquidated:
                          (recentLiqTraders[trader.id] ?? 0) > Date.now() - 90_000,
                      });

                      return (
                        <m.button
                          key={trader.id}
                          layout
                          layoutId={`zone-trader-${trader.id}`}
                          transition={{ type: "spring", stiffness: 360, damping: 28 }}
                          type="button"
                          onClick={() => handleTapTrader(trader, zoneId, openPnl)}
                          className={`group flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border bg-black/80 px-2.5 py-1.5 text-left backdrop-blur-md transition hover:bg-zinc-900/95 active:scale-95 ${metaTag.accent}`}
                        >
                          <CharacterAvatar
                            traderId={trader.id}
                            alt={trader.nickname}
                            expression={exp}
                            sizeClass="h-8 w-8"
                            roundedClass="rounded-lg"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-black text-white">
                              <span className="truncate">{trader.nickname}</span>
                              <Crosshair className="h-3 w-3 text-amber-300/75 transition group-hover:text-amber-300" />
                              <Volume2 className="h-3 w-3 text-amber-400 opacity-80 transition group-hover:opacity-100" />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
                              {topPos ? (
                                <span
                                  className={
                                    topPos.side === "LONG" ? "text-emerald-400" : "text-rose-400"
                                  }
                                >
                                  {topPos.symbol.replace("USDT", "")} {topPos.side} {topPos.leverage}x
                                </span>
                              ) : (
                                <span className="text-zinc-400">{metaTag.role}</span>
                              )}
                              {openPnl !== 0 && (
                                <span
                                  className={`font-black ${
                                    openPnl >= 0 ? "text-emerald-300" : "text-red-400"
                                  }`}
                                >
                                  {openPnl >= 0 ? "+" : ""}${openPnl.toFixed(1)}
                                </span>
                              )}
                            </div>
                          </div>
                        </m.button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Latest Spoken AI Shout Bubble + Compliance Strip */}
      <div className="mt-3 space-y-2">
        {lastShout && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/45 bg-amber-950/35 px-3 py-2.5 text-xs">
            <CharacterAvatar
              traderId={lastShout.speakerId}
              alt={lastShout.speaker}
              sizeClass="h-9 w-9"
              roundedClass="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold text-amber-300 uppercase">
                <Zap className="h-3 w-3 text-amber-400" />
                <span>{lastShout.speaker}</span>
                <span className="rounded bg-black/55 px-1.5 py-0.5 text-[9px] text-emerald-300">
                  AI SES · TEKRARLAMAZ
                </span>
              </div>
              <p className="mt-0.5 font-semibold text-amber-50">&ldquo;{lastShout.text}&rdquo;</p>
            </div>
            {onOpenDossier && lastShout.speakerId !== "tefeci" && (
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  onOpenDossier(lastShout.speakerId);
                }}
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/55 bg-amber-500/20 px-2.5 font-mono text-[10px] font-black text-amber-100 uppercase hover:bg-amber-500/30 active:scale-95"
              >
                <FileText className="h-3.5 w-3.5" />
                Dosya
              </button>
            )}
          </div>
        )}
        <SimulationDisclaimerBanner compact />
      </div>
    </section>
  );
};
