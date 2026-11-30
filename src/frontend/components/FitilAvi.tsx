import React, { useEffect, useMemo, useRef, useState } from "react";
import { m } from "framer-motion";
import {
  AlertTriangle,
  Award,
  Clock,
  Flame,
  Radio,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import { CharacterAvatar } from "./CharacterAvatar";
import { FitilFuseCanvas } from "./FitilFuseCanvas";
import { isTraderInFearVisualState, TraderExpression } from "../utils/avatars";
import { getPlayerAvatarSrc, PlayerAvatarId } from "../utils/playerSeat";
import {
  buildConsistencyLeaderboard,
  calcConsistencyScore,
  calcStreakMultiplier,
  checkRapidCooldown,
  FITIL_ROUND_DURATION_MS,
  FITIL_STAKE_OPTIONS,
  FitilDirection,
  FitilSettlement,
  FitilStats,
  FitilSymbol,
  loadFitilStats,
  saveFitilStats,
  settleFitilRound,
  STALE_FEED_LIMIT_MS,
  TILT_COOLDOWN_MS,
} from "../utils/fitilScoring";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { ambientAudio } from "../utils/ambientAudio";
import { playCashRegister, playClick, playFuseSizzle, playWarningAlarm } from "../utils/sfx";
import { speakStreetEvent } from "../utils/tts";
import { recordPatronAction } from "../utils/patronCareer";
import { TraderRow } from "../utils/supabase";
import { PriceTick } from "./TerminalHeader";

interface FitilAviProps {
  ticks: Record<string, PriceTick>;
  binanceConnected: boolean;
  traders: TraderRow[];
  playerAvatarId?: PlayerAvatarId;
  playerNickname?: string;
  onStatsChange?: (stats: FitilStats) => void;
  onRoundCancelled?: () => void;
}

interface ActiveRound {
  symbol: FitilSymbol;
  direction: FitilDirection;
  entryPrice: number;
  stake: number;
  startedAtMs: number;
  endsAtMs: number;
}

const SYMBOL_LIST: Array<{ key: FitilSymbol; label: string; decimals: number }> = [
  { key: "BTCUSDT", label: "BTC", decimals: 2 },
  { key: "ETHUSDT", label: "ETH", decimals: 2 },
  { key: "SOLUSDT", label: "SOL", decimals: 3 },
];

export const FitilAvi: React.FC<FitilAviProps> = ({
  ticks,
  binanceConnected,
  traders,
  playerAvatarId,
  playerNickname,
  onStatsChange,
  onRoundCancelled,
}) => {
  const [symbol, setSymbol] = useState<FitilSymbol>("BTCUSDT");
  const [stake, setStake] = useState<number>(100);
  const [stats, setStats] = useState<FitilStats>(() => loadFitilStats());
  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sparkPrices, setSparkPrices] = useState<number[]>([]);
  const [lockFlashUntilMs, setLockFlashUntilMs] = useState<number>(0);
  const [lastResult, setLastResult] = useState<
    | (FitilSettlement & {
        symbol: FitilSymbol;
        entryPrice: number;
        exitPrice: number | null;
        direction: FitilDirection;
      })
    | null
  >(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number>(0);

  const ticksRef = useRef(ticks);
  ticksRef.current = ticks;
  const connectedRef = useRef(binanceConnected);
  connectedRef.current = binanceConnected;
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;
  const onRoundCancelledRef = useRef(onRoundCancelled);
  onRoundCancelledRef.current = onRoundCancelled;

  useEffect(() => {
    saveFitilStats(stats);
    onStatsChangeRef.current?.(stats);
  }, [stats]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const currentTick = ticks[symbol];
  const currentPrice = currentTick?.price ?? 0;
  const currentTickAgeMs = currentTick?.updatedAtMs
    ? Math.max(0, nowMs - currentTick.updatedAtMs)
    : Number.POSITIVE_INFINITY;
  const isFeedFresh =
    binanceConnected && currentPrice > 0 && currentTickAgeMs <= STALE_FEED_LIMIT_MS;

  // Record last 25 real bookTicker ticks for live sparkline
  const activeSym = activeRound?.symbol ?? symbol;
  const activePx = ticks[activeSym]?.price ?? 0;
  useEffect(() => {
    setSparkPrices([]);
  }, [activeSym]);

  useEffect(() => {
    if (!binanceConnected || activePx <= 0) return;
    setSparkPrices((prev) => {
      if (prev.length > 0 && prev[prev.length - 1] === activePx && prev.length >= 2) {
        return prev;
      }
      return [...prev.slice(-24), activePx];
    });
  }, [activePx, binanceConnected]);

  useEffect(() => {
    if (!activeRound) return;
    const roundTick = ticks[activeRound.symbol];
    const age = roundTick?.updatedAtMs
      ? Math.max(0, nowMs - roundTick.updatedAtMs)
      : Number.POSITIVE_INFINITY;

    if (!binanceConnected || age > STALE_FEED_LIMIT_MS) {
      const cancelled = settleFitilRound({
        direction: activeRound.direction,
        entryPrice: activeRound.entryPrice,
        exitPrice: null,
        connected: false,
        lastTickAgeMs: age,
        stake: activeRound.stake,
        currentStreak: statsRef.current.streak,
      });
      setLastResult({
        ...cancelled,
        symbol: activeRound.symbol,
        entryPrice: activeRound.entryPrice,
        exitPrice: null,
        direction: activeRound.direction,
      });
      setActiveRound(null);
      onRoundCancelledRef.current?.();
      hapticShort();
      playWarningAlarm();
      return;
    }

    if (nowMs >= activeRound.endsAtMs) {
      const latest = ticksRef.current[activeRound.symbol];
      const latestAge = latest?.updatedAtMs
        ? Math.max(0, Date.now() - latest.updatedAtMs)
        : Number.POSITIVE_INFINITY;
      const settlement = settleFitilRound({
        direction: activeRound.direction,
        entryPrice: activeRound.entryPrice,
        exitPrice: latest?.price ?? null,
        connected: connectedRef.current,
        lastTickAgeMs: latestAge,
        stake: activeRound.stake,
        currentStreak: statsRef.current.streak,
      });

      setLastResult({
        ...settlement,
        symbol: activeRound.symbol,
        entryPrice: activeRound.entryPrice,
        exitPrice: settlement.status === "cancelled" ? null : latest?.price ?? null,
        direction: activeRound.direction,
      });
      setActiveRound(null);

      if (settlement.status === "won" || settlement.status === "lost") {
        const settledNow = Date.now();
        setStats((prev) => {
          const nextTimestamps = [...prev.recentRoundTimestamps, settledNow].slice(-10);
          const rapid = checkRapidCooldown(nextTimestamps, settledNow);
          if (rapid) {
            setCooldownUntilMs(settledNow + TILT_COOLDOWN_MS);
          }
          const disciplineDelta = rapid ? -0.1 : settlement.won ? 0.04 : -0.03;
          const nextDiscipline = Number(
            Math.max(0.5, Math.min(1.4, prev.disciplineMultiplier + disciplineDelta)).toFixed(2)
          );
          return {
            points: Math.max(0, prev.points + settlement.deltaPoints),
            wins: prev.wins + (settlement.won ? 1 : 0),
            losses: prev.losses + (settlement.won ? 0 : 1),
            streak: settlement.nextStreak,
            bestStreak: Math.max(prev.bestStreak, settlement.nextStreak),
            disciplineMultiplier: nextDiscipline,
            recentRoundTimestamps: nextTimestamps,
          };
        });

        if (settlement.won) {
          hapticMedium();
          playCashRegister();
          recordPatronAction("fitil_win", 1);
          speakStreetEvent("mehmet", "wick_catch", latest?.price ?? settledNow, true);
        } else {
          hapticShort();
          playWarningAlarm();
          speakStreetEvent("selo", "big_loss", latest?.price ?? settledNow, true);
        }
      } else {
        hapticShort();
      }
    }
  }, [activeRound, binanceConnected, nowMs, ticks]);

  // TODO-VIS-015: Intensify ODA 03 arena tension & spark crackle during active 10s round
  const isRoundLive = Boolean(activeRound);
  useEffect(() => {
    ambientAudio.setFitilActive(isRoundLive);
    return () => {
      ambientAudio.setFitilActive(false);
    };
  }, [isRoundLive]);

  const cooldownRemainingSec = Math.max(0, Math.ceil((cooldownUntilMs - nowMs) / 1000));
  const inCooldown = cooldownRemainingSec > 0;

  const startRound = (direction: FitilDirection) => {
    if (activeRound || inCooldown || !isFeedFresh) return;
    const effectiveStake = Math.min(stake, stats.points);
    if (effectiveStake <= 0) return;
    const lockedPrice = currentTick.price;
    const started = Date.now();
    hapticShort();
    playFuseSizzle("ignite");
    setLastResult(null);
    setLockFlashUntilMs(started + 250);
    setSparkPrices([lockedPrice]);
    setActiveRound({
      symbol,
      direction,
      entryPrice: lockedPrice,
      stake: effectiveStake,
      startedAtMs: started,
      endsAtMs: started + FITIL_ROUND_DURATION_MS,
    });
  };

  const activeRemainingMs = activeRound ? Math.max(0, activeRound.endsAtMs - nowMs) : 0;
  const activeProgressPct = activeRound
    ? Math.min(
        100,
        ((FITIL_ROUND_DURATION_MS - activeRemainingMs) / FITIL_ROUND_DURATION_MS) * 100
      )
    : 0;
  const activeDecimals =
    SYMBOL_LIST.find((s) => s.key === (activeRound?.symbol ?? symbol))?.decimals ?? 2;
  const liveDelta = activeRound && currentPrice > 0 ? currentPrice - activeRound.entryPrice : 0;
  const liveDeltaPct =
    activeRound && activeRound.entryPrice > 0
      ? (liveDelta / activeRound.entryPrice) * 100
      : 0;
  const liveWinning =
    activeRound &&
    ((activeRound.direction === "UP" && liveDelta > 0) ||
      (activeRound.direction === "DOWN" && liveDelta < 0));

  const userTotal = stats.wins + stats.losses;
  const userAccuracyPct = userTotal > 0 ? Math.round((stats.wins / userTotal) * 100) : 0;
  const userConsistency = calcConsistencyScore(
    stats.wins,
    stats.losses,
    stats.disciplineMultiplier
  );
  const nextMultiplier = calcStreakMultiplier(stats.streak + 1);

  const leaderboard = useMemo(
    () => buildConsistencyLeaderboard(stats, traders),
    [stats, traders]
  );

  const traderById = useMemo(
    () => new Map<string, TraderRow>(traders.map((t) => [t.id, t])),
    [traders]
  );

  const lockFlashActive = lockFlashUntilMs > nowMs;
  const playerAvatarSrc = getPlayerAvatarSrc(playerAvatarId);

  // Build SVG sparkline polyline + gradient area fill from real live ticks (TODO-008)
  const sparkSvg = useMemo(() => {
    if (sparkPrices.length < 2) return null;
    const values = activeRound
      ? [...sparkPrices, activeRound.entryPrice]
      : sparkPrices;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(max - min, Math.max(0.001, min * 0.0001));
    const coords = sparkPrices.map((p, i) => ({
      x: 6 + (i / Math.max(1, sparkPrices.length - 1)) * 308,
      y: 64 - ((p - min) / span) * 52,
    }));
    const points = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const areaPoints = `6,68 ${points} ${coords[coords.length - 1].x.toFixed(1)},68`;
    const lastPt = coords[coords.length - 1];
    const entryY = activeRound
      ? 64 - ((activeRound.entryPrice - min) / span) * 52
      : null;
    return { points, areaPoints, lastPt, entryY };
  }, [sparkPrices, activeRound]);

  // Circular radial fuse gauge math (r=22, circumference ≈ 138.23)
  const fuseRadius = 22;
  const fuseCircumference = 2 * Math.PI * fuseRadius;
  const fuseDashOffset =
    fuseCircumference * (1 - Math.max(0, Math.min(1, activeRemainingMs / FITIL_ROUND_DURATION_MS)));

  // Arcade streak fever tier (TODO-008)
  const feverBadge =
    stats.streak >= 5
      ? { label: "FİTİL USTASI · ATEŞ HATTI", cls: "border-orange-400/80 bg-orange-500/20 text-orange-200" }
      : stats.streak >= 3
      ? { label: "ATEŞ HATTI SERİSİ", cls: "border-amber-400/75 bg-amber-500/20 text-amber-200" }
      : stats.streak >= 2
      ? { label: "ISINIYOR · SERİ AKTİF", cls: "border-yellow-400/60 bg-yellow-500/15 text-yellow-200" }
      : null;

  return (
    <section className="space-y-4">
      {/* Main Fitil Avı 10s Game Arena Card with bespoke arena artwork */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/45 bg-zinc-950 shadow-2xl">
        <img
          src="/fitil/arena-backdrop.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-[#09090d]/88 to-[#07080c]/96" />

        <div className="relative z-10 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-amber-300 uppercase sm:text-base">
                  <Flame className="h-4 w-4 text-amber-400" />
                  Fitil Avı · 10 Sn Canlı Arena
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                    isFeedFresh
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-red-600/25 text-red-300"
                  }`}
                >
                  {isFeedFresh ? (
                    <>
                      <Radio className="h-3 w-3" /> CANLI bookTicker
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3 w-3" /> KOPUK / BAYAT
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 hidden text-xs text-zinc-300 sm:block">
                Giriş fiyatı gerçek tahtadan kilitlenir, 10. saniyedeki gerçek fiyat sonucu belirler.
              </p>
              {feverBadge && (
                <div
                  className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-black tracking-wider uppercase ${feverBadge.cls}`}
                >
                  <Flame className="h-3 w-3 text-amber-300" />
                  {feverBadge.label} ({stats.streak}x SERİ · {nextMultiplier.toFixed(2)}x)
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums sm:gap-2">
              <div className="rounded-lg border border-zinc-800 bg-black/75 px-2.5 py-1 text-right backdrop-blur-sm sm:rounded-xl sm:px-3 sm:py-1.5">
                <div className="text-[8.5px] text-zinc-500 uppercase sm:text-[9px]">Sanal Puan</div>
                <div className="text-sm font-black text-white sm:text-base">
                  {stats.points.toLocaleString("tr-TR")}
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-right backdrop-blur-sm sm:rounded-xl sm:px-3 sm:py-1.5">
                <div className="text-[8.5px] text-amber-300/80 uppercase sm:text-[9px]">
                  Seri / Çarpan
                </div>
                <div className="text-sm font-black text-amber-300 sm:text-base">
                  {stats.streak} · {nextMultiplier.toFixed(2)}x
                </div>
              </div>
            </div>
          </div>

          {/* Symbol Selector */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:mt-3.5 sm:gap-2">
            {SYMBOL_LIST.map(({ key, label, decimals }) => {
              const tk = ticks[key];
              const selected = (activeRound?.symbol ?? symbol) === key;
              const fresh =
                binanceConnected &&
                tk?.price > 0 &&
                nowMs - (tk.updatedAtMs ?? 0) <= STALE_FEED_LIMIT_MS;

              return (
                <button
                  key={key}
                  type="button"
                  disabled={Boolean(activeRound)}
                  onClick={() => {
                    hapticShort();
                    setSymbol(key);
                  }}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 font-mono tabular-nums transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[50px] sm:py-2 ${
                    selected
                      ? "border-amber-400 bg-amber-500/20 text-white shadow-[0_0_18px_rgba(245,158,11,0.18)]"
                      : "border-zinc-800 bg-black/65 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <span className="text-xs font-black">{label}</span>
                  <span
                    className={`text-[10.5px] font-bold sm:text-[11px] ${
                      fresh ? "text-emerald-300" : "text-red-400"
                    }`}
                  >
                    {fresh
                      ? `$${tk.price.toLocaleString("en-US", {
                          minimumFractionDigits: decimals,
                          maximumFractionDigits: decimals,
                        })}`
                      : "KOPUK"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Live Price Arena + Live Sparking FitilFuseCanvas + 25-Tick Real Sparkline */}
          <div className="mt-2.5 rounded-xl border border-zinc-800/90 bg-black/75 p-2.5 backdrop-blur-sm sm:mt-3.5 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[9.5px] text-zinc-500 uppercase sm:text-[10px]">
                  {activeRound ? "Kilitli Giriş → Canlı Fiyat" : `${symbol} Canlı Binance Fiyatı`}
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums sm:gap-2">
                  {activeRound && (
                    <span className="text-xs font-bold text-zinc-400 sm:text-sm">
                      ${activeRound.entryPrice.toFixed(activeDecimals)} →
                    </span>
                  )}
                  <span
                    className={`text-xl font-black sm:text-3xl ${
                      !isFeedFresh
                        ? "text-red-400"
                        : activeRound
                        ? liveWinning
                          ? "text-emerald-400"
                          : "text-red-400"
                        : "text-white"
                    }`}
                  >
                    {isFeedFresh ? `$${currentPrice.toFixed(activeDecimals)}` : "BAĞLANTI KOPUK"}
                  </span>
                </div>
              </div>

              {activeRound ? (
                <div className="flex items-center gap-2.5 font-mono tabular-nums">
                  {/* TODO-008: Circular Arcade Fuse Countdown Ring */}
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center sm:h-14 sm:w-14">
                    <svg viewBox="0 0 56 56" className="h-12 w-12 -rotate-90 sm:h-14 sm:w-14">
                      <circle
                        cx="28"
                        cy="28"
                        r={fuseRadius}
                        fill="none"
                        stroke="#27272a"
                        strokeWidth="4.5"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r={fuseRadius}
                        fill="none"
                        stroke={
                          activeRemainingMs <= 3000
                            ? "#ef4444"
                            : liveWinning
                            ? "#34d399"
                            : "#fbbf24"
                        }
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={fuseCircumference}
                        strokeDashoffset={fuseDashOffset}
                      />
                    </svg>
                    <span className="absolute font-mono text-[11px] font-black text-amber-200 sm:text-xs">
                      {(activeRemainingMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-300 uppercase">
                      <Clock className="h-3 w-3" />
                      FİTİL YANIYOR
                    </div>
                    <div
                      className={`mt-1 text-xs font-bold ${
                        liveDelta >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {liveDelta >= 0 ? "+" : ""}
                      {liveDelta.toFixed(activeDecimals)} ({liveDeltaPct >= 0 ? "+" : ""}
                      {liveDeltaPct.toFixed(3)}%)
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {FITIL_STAKE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        hapticShort();
                        setStake(opt);
                      }}
                      className={`min-h-[38px] min-w-[44px] cursor-pointer rounded-lg border px-2 font-mono text-xs font-black transition active:scale-95 sm:min-h-[44px] sm:min-w-[52px] ${
                        stake === opt
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      {opt}p
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* TODO-VIS-007: Live Burning Sparking Rope Fuse Canvas (useCanvasLifecycle + AmbientParticlePool) */}
            <div className="mt-2">
              <FitilFuseCanvas
                active={Boolean(activeRound)}
                progress01={activeProgressPct / 100}
                remainingMs={activeRemainingMs}
                direction={activeRound?.direction ?? null}
                entryPrice={activeRound?.entryPrice ?? currentPrice}
                currentPrice={currentPrice}
                liveWinning={Boolean(liveWinning)}
                sparkPrices={sparkPrices}
                isFeedFresh={isFeedFresh}
                streak={stats.streak}
                lockFlashUntilMs={lockFlashUntilMs}
              />
            </div>

            {/* TODO-008: Compact Real-Time 25-Tick Gradient Area Sparkline */}
            {sparkSvg && (
              <div className="mt-2 rounded-lg border border-zinc-800/80 bg-zinc-950/90 px-2 py-1.5 sm:px-2.5 sm:py-2">
                <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] text-zinc-400 uppercase">
                  <span>Canlı Fitil İzi ({sparkPrices.length} gerçek tick)</span>
                  {activeRound ? (
                    <span className="font-bold text-amber-300">
                      Kilitli Giriş: ${activeRound.entryPrice.toFixed(activeDecimals)}
                    </span>
                  ) : (
                    <span className="text-sky-300/80">Gerçek Binance bookTicker</span>
                  )}
                </div>
                <svg viewBox="0 0 320 72" className="h-[46px] w-full sm:h-[58px]">
                  <defs>
                    <linearGradient id="fitilSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={
                          activeRound
                            ? liveWinning
                              ? "#34d399"
                              : "#f87171"
                            : "#38bdf8"
                        }
                        stopOpacity="0.34"
                      />
                      <stop
                        offset="100%"
                        stopColor={
                          activeRound
                            ? liveWinning
                              ? "#34d399"
                              : "#f87171"
                            : "#38bdf8"
                        }
                        stopOpacity="0.02"
                      />
                    </linearGradient>
                  </defs>
                  <polygon points={sparkSvg.areaPoints} fill="url(#fitilSparkFill)" />
                  {sparkSvg.entryY !== null && (
                    <line
                      x1="4"
                      y1={sparkSvg.entryY}
                      x2="316"
                      y2={sparkSvg.entryY}
                      stroke="#fbbf24"
                      strokeWidth="1.3"
                      strokeDasharray="4 3"
                    />
                  )}
                  <polyline
                    fill="none"
                    stroke={
                      activeRound
                        ? liveWinning
                          ? "#34d399"
                          : "#f87171"
                        : "#38bdf8"
                    }
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={sparkSvg.points}
                  />
                  {/* Live rightmost tick beacon */}
                  <circle
                    cx={sparkSvg.lastPt.x}
                    cy={sparkSvg.lastPt.y}
                    r="5.5"
                    fill={
                      activeRound
                        ? liveWinning
                          ? "rgba(52,211,153,0.28)"
                          : "rgba(248,113,113,0.28)"
                        : "rgba(56,189,248,0.28)"
                    }
                  />
                  <circle
                    cx={sparkSvg.lastPt.x}
                    cy={sparkSvg.lastPt.y}
                    r="2.8"
                    fill={
                      activeRound
                        ? liveWinning
                          ? "#34d399"
                          : "#f87171"
                        : "#38bdf8"
                    }
                  />
                </svg>
              </div>
            )}

            {activeRound && (
              <div className="mt-3 space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-zinc-400">
                  <span>
                    Tahmin:{" "}
                    <strong
                      className={
                        activeRound.direction === "UP" ? "text-emerald-400" : "text-red-400"
                      }
                    >
                      {activeRound.direction === "UP" ? "YUKARI ▲" : "AŞAĞI ▼"}
                    </strong>{" "}
                    ({activeRound.stake} puan)
                  </span>
                  <span>{Math.round(activeProgressPct)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
                  <div
                    className={`h-full rounded-full transition-all duration-100 ${
                      liveWinning
                        ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                        : "bg-gradient-to-r from-red-600 to-orange-500"
                    }`}
                    style={{ width: `${activeProgressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {inCooldown && (
            <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-amber-500/60 bg-amber-950/55 px-3.5 py-2.5 text-xs text-amber-100">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <div className="font-display font-black uppercase">
                  Nefes Al · Disiplin Soğuması ({cooldownRemainingSec} sn)
                </div>
                <p className="text-[11px] text-amber-200/85">
                  Üst üste çok hızlı tur açtın. Acele kararlar risk algısını bozar ve tutarlılık
                  çarpanını düşürür — kısa mola ver.
                </p>
              </div>
            </div>
          )}

          {!isFeedFresh && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-950/55 px-3.5 py-2.5 text-xs text-red-200">
              <WifiOff className="h-4 w-4 shrink-0 text-red-400" />
              <span>
                Canlı Binance bağlantısı koptu veya fiyat güncellenmiyor. Eski fiyatla tur başlatılmaz
                ve sonuç üretilmez.
              </span>
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:mt-3.5 sm:gap-3">
            <button
              type="button"
              disabled={Boolean(activeRound) || inCooldown || !isFeedFresh || stats.points <= 0}
              onClick={() => startRound("UP")}
              className={`flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 font-display text-sm font-black tracking-wider uppercase shadow-lg transition duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[56px] sm:py-3 ${
                lockFlashActive && activeRound?.direction === "UP"
                  ? "border-emerald-300 bg-emerald-400/35 text-white shadow-[0_0_28px_rgba(52,211,153,0.6)]"
                  : "border-emerald-500/80 bg-gradient-to-b from-emerald-500/25 to-emerald-700/25 text-emerald-200 hover:bg-emerald-500/35"
              }`}
            >
              <TrendingUp className="h-5 w-5 text-emerald-400" />
              YUKARI ▲
            </button>
            <button
              type="button"
              disabled={Boolean(activeRound) || inCooldown || !isFeedFresh || stats.points <= 0}
              onClick={() => startRound("DOWN")}
              className={`flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 font-display text-sm font-black tracking-wider uppercase shadow-lg transition duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[56px] sm:py-3 ${
                lockFlashActive && activeRound?.direction === "DOWN"
                  ? "border-red-300 bg-red-500/40 text-white shadow-[0_0_28px_rgba(248,113,113,0.6)]"
                  : "border-red-500/80 bg-gradient-to-b from-red-500/25 to-red-800/25 text-red-200 hover:bg-red-500/35"
              }`}
            >
              <TrendingDown className="h-5 w-5 text-red-400" />
              AŞAĞI ▼
            </button>
          </div>

          {stats.points <= 0 && !activeRound && (
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setStats((prev) => ({ ...prev, points: 1000, streak: 0 }));
              }}
              className="mt-3 min-h-[44px] w-full cursor-pointer rounded-xl border border-amber-500/50 bg-amber-500/15 text-xs font-black text-amber-200 uppercase"
            >
              Sanal Puanı 1.000 Puanla Yenile
            </button>
          )}

          {/* FAZ B4: Bespoke Win/Loss Emblem + Living Lip-Sync Character Reaction Banner */}
          {lastResult && (
            <m.div
              key={`${lastResult.status}-${lastResult.entryPrice}-${lastResult.exitPrice}`}
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className={`mt-3 flex items-center gap-3 rounded-xl border p-3 font-mono text-xs ${
                lastResult.status === "won"
                  ? "border-emerald-500/55 bg-emerald-950/50 text-emerald-200"
                  : lastResult.status === "lost"
                  ? "border-red-500/55 bg-red-950/50 text-red-200"
                  : "border-amber-500/55 bg-amber-950/45 text-amber-200"
              }`}
            >
              {(lastResult.status === "won" || lastResult.status === "lost") && (
                <div className="flex shrink-0 items-center gap-2">
                  <img
                    src={
                      lastResult.status === "won"
                        ? "/fitil/wick-win-emblem.webp"
                        : "/fitil/wick-loss-emblem.webp"
                    }
                    alt={lastResult.status === "won" ? "İsabetli Fitil" : "Fitil Kaçtı"}
                    className="h-12 w-12 shrink-0 rounded-xl border border-white/20 object-cover shadow-md"
                  />
                  <CharacterAvatar
                    traderId={lastResult.status === "won" ? "mehmet" : "selo"}
                    alt={lastResult.status === "won" ? "Fitilci Mehmet" : "Selo Roket"}
                    expression={lastResult.status === "won" ? "profit" : "liquidated"}
                    sizeClass="h-12 w-12"
                    roundedClass="rounded-xl"
                    showExpressionBadge
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                  <span>
                    {lastResult.symbol} · {lastResult.direction === "UP" ? "YUKARI" : "AŞAĞI"} —{" "}
                    {lastResult.reason}
                  </span>
                  {lastResult.deltaPoints !== 0 && (
                    <span className="text-sm font-black">
                      {lastResult.deltaPoints > 0 ? "+" : ""}
                      {lastResult.deltaPoints} puan
                    </span>
                  )}
                </div>
                {lastResult.exitPrice !== null && (
                  <div className="mt-1 text-[11px] opacity-85 tabular-nums">
                    Giriş: ${lastResult.entryPrice.toFixed(activeDecimals)} → 10. sn Gerçek Fiyat: $
                    {lastResult.exitPrice.toFixed(activeDecimals)} (Fark:{" "}
                    {lastResult.priceDiff >= 0 ? "+" : ""}
                    {lastResult.priceDiff.toFixed(activeDecimals)} /{" "}
                    {lastResult.priceDiffPct >= 0 ? "+" : ""}
                    {lastResult.priceDiffPct.toFixed(3)}%)
                  </div>
                )}
              </div>
            </m.div>
          )}
        </div>
      </div>

      {/* TODO-VIS-007: Portrait-Rich Consistency Score Breakdown & Consistency Leaderboard (6/6 Avatars) */}
      <div
        data-testid="fitil-consistency-leaderboard"
        className="rounded-2xl border border-zinc-800/90 bg-zinc-950/92 p-4 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-cyan-300 uppercase">
              <Award className="h-4 w-4 text-cyan-400" />
              Tutarlılık Skor Panosu
            </h3>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Sıralama ham kâra göre değil, <strong>İsabet Oranı × Disiplin Çarpanı</strong> ile
              belirlenir.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-3 py-1.5 font-mono text-xs tabular-nums">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span className="text-zinc-300">
              Senin Puanın: <strong className="text-cyan-300">{userConsistency}</strong>
            </span>
            <span className="text-[10px] text-zinc-500">
              (%{userAccuracyPct} × {stats.disciplineMultiplier.toFixed(2)}x)
            </span>
          </div>
        </div>

        <div className="mt-3 divide-y divide-zinc-900">
          {leaderboard.map((row, idx) => {
            const tr = !row.isUser ? traderById.get(row.id) : undefined;
            const fear = isTraderInFearVisualState(tr);
            const realized = Number(tr?.realized_pnl ?? 0);
            const expression: TraderExpression = fear
              ? "fear"
              : tr?.mood === "busted"
              ? "liquidated"
              : tr?.mood === "euphoric" || realized >= 45
              ? "profit"
              : tr?.mood === "angry" || tr?.mood === "panicked" || realized <= -45
              ? "tilt"
              : "idle";
            const displayName =
              row.isUser && playerNickname?.trim()
                ? `${playerNickname.trim()} (Sen)`
                : row.name;

            return (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-3 py-2.5 ${
                  row.isUser
                    ? "rounded-xl border border-cyan-500/25 bg-cyan-950/25 px-2.5"
                    : "px-1"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-black ${
                      idx === 0
                        ? "bg-amber-500/25 text-amber-300"
                        : idx === 1
                        ? "bg-zinc-700/60 text-zinc-200"
                        : "bg-zinc-900 text-zinc-500"
                    }`}
                  >
                    {idx + 1}
                  </span>

                  {row.isUser ? (
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border-2 border-cyan-400/80 bg-zinc-950 shadow">
                      <img
                        src={playerAvatarSrc}
                        alt={displayName}
                        loading="eager"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <CharacterAvatar
                      traderId={row.id}
                      alt={row.name}
                      expression={expression}
                      fear={fear}
                      sizeClass="h-9 w-9"
                      roundedClass="rounded-xl"
                      eager
                    />
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-display text-sm font-bold text-white">
                        {displayName}
                      </span>
                      {row.isUser && (
                        <span className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-cyan-200 uppercase">
                          6. KOLTUK
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[10px] text-zinc-400">
                      İsabet %{row.accuracyPct} · Disiplin {row.disciplineMultiplier.toFixed(2)}x ·{" "}
                      {row.note}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <div className="text-sm font-black text-cyan-300">{row.consistencyScore}</div>
                  <div className="text-[9px] text-zinc-500 uppercase">{row.rounds} tur</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
