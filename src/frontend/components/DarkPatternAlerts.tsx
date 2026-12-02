import React, { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { AlertTriangle, Banknote, Flame, ShieldAlert, Skull } from "lucide-react";
import { TraderExpression } from "../utils/avatars";
import { hapticLong, hapticMedium } from "../utils/haptics";
import { speakAs, TraderVoiceId } from "../utils/tts";
import { playCashRegister, playEnforcerKnock, playWarningAlarm } from "../utils/sfx";
import { CharacterAvatar } from "./CharacterAvatar";

export interface UrgentDebt {
  debtId: string;
  traderId: TraderVoiceId;
  nickname: string;
  owedUsdt: number;
  interestRate: number;
  dueDateMs: number;
  createdAtMs?: number;
  status: string;
  enforcerCount: number;
  traderBalance: number;
  traderMood?: string;
  fearTradesRemaining?: number;
  realizedPnl?: number;
}

interface DarkPatternAlertsProps {
  debts: UrgentDebt[];
  whalePanicActive: boolean;
  whaleBannerText: string | null;
  onDoubleInterest: (debt: UrgentDebt) => void;
  onSendEnforcer: (debt: UrgentDebt) => void;
  onCollectDebt: (debt: UrgentDebt) => void;
}

const DEFAULT_TERM_SEC = 480;
const CRITICAL_DUE_THRESHOLD_SEC = 60;

export const DarkPatternAlerts: React.FC<DarkPatternAlertsProps> = ({
  debts,
  whalePanicActive,
  whaleBannerText,
  onDoubleInterest,
  onSendEnforcer,
  onCollectDebt,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const urgent = [...debts]
    .filter((d) => d.status === "aktif" || d.status === "gecikti")
    .sort((a, b) => a.dueDateMs - b.dueDateMs);

  if (urgent.length === 0) return null;

  return (
    <section className="space-y-2.5" data-testid="dark-pattern-alerts">
      {whalePanicActive && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/80 bg-gradient-to-r from-red-950/90 via-zinc-950 to-amber-950/60 px-4 py-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Skull className="h-5 w-5 shrink-0 text-red-400" />
            <div>
              <div className="font-display text-xs font-black tracking-[0.2em] text-red-300 uppercase">
                BALİNA PATLADI // FOMO PANİK MODU AKTİF
              </div>
              <div className="text-xs font-semibold text-white">
                {whaleBannerText ||
                  "Selo Roket kan kokusunu aldı, borç faizi otomatik %50 artırıldı! Fırsatı kaçırmadan FAİZİ KATLA!"}
              </div>
            </div>
          </div>
          <span className="rounded bg-red-600 px-2.5 py-1 font-mono text-[10px] font-black text-white uppercase">
            $1M+ LİKİDASYON
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-red-400 uppercase">
          <AlertTriangle className="h-4 w-4 text-red-500" />
          Aktif Senetler &amp; Acil Tahsilat Masası ({urgent.length})
        </h2>
        <span className="font-mono text-[11px] text-zinc-500">
          Vade dolduğunda ceza faizi x1.5 otomatik işler
        </span>
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {urgent.map((debt) => {
            const remainingSec = Math.max(0, Math.floor((debt.dueDateMs - nowMs) / 1000));
            const mins = Math.floor(remainingSec / 60);
            const secs = remainingSec % 60;
            const overdue = remainingSec === 0 || debt.status === "gecikti";
            const isUnder60s = overdue || remainingSec < CRITICAL_DUE_THRESHOLD_SEC;
            const isWarmWarning = !isUnder60s && remainingSec <= 180;
            const canCollect = debt.traderBalance >= 20 && debt.owedUsdt > 1;

            // Real elapsed pressure percentage from actual createdAtMs -> dueDateMs window
            const totalDurationSec =
              debt.createdAtMs && debt.dueDateMs > debt.createdAtMs
                ? Math.max(60, Math.round((debt.dueDateMs - debt.createdAtMs) / 1000))
                : DEFAULT_TERM_SEC;
            const pressurePct = overdue
              ? 100
              : Math.min(
                  100,
                  Math.max(
                    8,
                    Math.round(((totalDurationSec - remainingSec) / totalDurationSec) * 100)
                  )
                );

            // Real debtor emotion state from live trader + debt telemetry (fear / tilt)
            const isFear =
              (debt.fearTradesRemaining ?? 0) > 0 ||
              debt.enforcerCount > 0 ||
              isUnder60s ||
              debt.traderMood === "panicked";
            const expression: TraderExpression =
              debt.traderMood === "busted" ? "liquidated" : isFear ? "fear" : "tilt";

            return (
              <m.div
                key={debt.debtId}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                data-testid="urgent-debt-card"
                data-critical-60s={isUnder60s ? "true" : "false"}
                className={`relative overflow-hidden rounded-xl border p-3.5 pt-4 transition-colors ${
                  isUnder60s
                    ? "border-red-500/90 bg-gradient-to-r from-red-950/80 via-zinc-950 to-red-950/40 shadow-[0_0_28px_rgba(220,38,38,0.35)]"
                    : isWarmWarning
                    ? "border-amber-500/60 bg-gradient-to-r from-amber-950/40 via-zinc-950 to-zinc-950"
                    : "border-zinc-800/90 bg-zinc-950/90"
                }`}
              >
                {/* TODO-VIS-010: Live Top Fire Pressure Bar (turns critical crimson under 60s) */}
                <div
                  data-testid="debt-pressure-bar"
                  data-critical={isUnder60s ? "true" : "false"}
                  data-pressure-pct={pressurePct}
                  /* D5.2 (a11y): role'süz div üzerinde aria-label yasak
                     (axe aria-prohibited-attr). Çubuk bir ölçüm göstergesi →
                     progressbar rolü hem anlamı hem değeri doğru verir. */
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pressurePct}
                  aria-label={
                    overdue
                      ? "Vade doldu baskı %100"
                      : `Vade baskısı %${pressurePct}, kalan ${remainingSec} saniye`
                  }
                  className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-zinc-900/95"
                >
                  <div
                    style={{ transform: `scaleX(${(pressurePct / 100).toFixed(3)})` }}
                    className={`h-full w-full origin-left transition-transform duration-500 ${
                      isUnder60s
                        ? "bg-gradient-to-r from-red-700 via-red-500 to-rose-400 shadow-[0_0_12px_rgba(239,68,68,0.85)]"
                        : isWarmWarning
                        ? "bg-gradient-to-r from-amber-600 via-orange-500 to-red-500"
                        : "bg-gradient-to-r from-amber-700 via-amber-500 to-orange-400"
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 xl:flex-nowrap">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <CharacterAvatar
                      traderId={debt.traderId}
                      alt={debt.nickname}
                      expression={expression}
                      fear={isFear}
                      sizeClass="h-12 w-12"
                      roundedClass="rounded-xl"
                      showExpressionBadge
                      eager
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-black uppercase ${
                            overdue
                              ? "bg-red-600 text-white"
                              : isUnder60s
                              ? "bg-red-600/90 text-white"
                              : isWarmWarning
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {overdue ? (
                            <>
                              <Skull className="h-3 w-3" /> VADE DOLDU · CEZA MODU
                            </>
                          ) : isUnder60s ? (
                            <>
                              <Flame className="h-3 w-3" /> KRİTİK VADE (&lt;60s)
                            </>
                          ) : (
                            <>
                              <Flame className="h-3 w-3" /> AKTİF SENET
                            </>
                          )}
                        </span>
                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          FAİZ %{(debt.interestRate * 100).toFixed(1)}
                        </span>
                        {debt.enforcerCount > 0 && (
                          <span className="rounded border border-fuchsia-500/30 bg-fuchsia-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-fuchsia-300">
                            Çırak x{debt.enforcerCount}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-display text-sm font-bold text-white sm:text-[15px]">
                          {debt.nickname}
                        </span>
                        <span className="font-mono text-base font-black text-amber-300 tabular-nums">
                          $
                          {debt.owedUsdt.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                          Kalan:{" "}
                          <strong
                            className={
                              isUnder60s
                                ? "text-red-400"
                                : isWarmWarning
                                ? "text-amber-300"
                                : "text-zinc-200"
                            }
                          >
                            {overdue
                              ? "00:00"
                              : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tactical Action Buttons (>= 44px touch targets) */}
                  <div className="grid w-full shrink-0 grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        hapticLong();
                        playWarningAlarm();
                        speakAs(
                          debt.traderId,
                          "Abi yapma, pozisyonum açık! Faizi katlarsan likide olacağım!"
                        );
                        onDoubleInterest(debt);
                      }}
                      className={`min-h-[44px] cursor-pointer whitespace-nowrap rounded-xl border px-2 text-[10.5px] font-black tracking-wide text-white uppercase shadow-sm transition active:scale-95 ${
                        whalePanicActive
                          ? "whale-panic-btn border-amber-300 bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:brightness-110"
                          : "border-red-500/70 bg-red-600/90 hover:bg-red-500"
                      }`}
                    >
                      FAİZİ KATLA
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        hapticMedium();
                        playEnforcerKnock();
                        speakAs(
                          "tefeci",
                          `Çırağı ${debt.nickname}'in kapısına yolladım, eli ayağı titresin!`
                        );
                        onSendEnforcer(debt);
                      }}
                      className="inline-flex min-h-[44px] cursor-pointer whitespace-nowrap items-center justify-center gap-1 rounded-xl border border-fuchsia-500/50 bg-fuchsia-950/60 px-2 text-[10.5px] font-bold text-fuchsia-200 uppercase transition hover:bg-fuchsia-900/60 active:scale-95"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      Çırak
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        hapticMedium();
                        playCashRegister();
                        speakAs("tefeci", `${debt.nickname}'den tahsilatı yaptım. Kasa büyür.`);
                        onCollectDebt(debt);
                      }}
                      disabled={!canCollect}
                      title={
                        canCollect
                          ? `Kasasından (Bakiye $${debt.traderBalance.toFixed(0)}) anlık tahsilat yap`
                          : "Trader bakiyesi tahsilat için yetersiz"
                      }
                      className="inline-flex min-h-[44px] cursor-pointer whitespace-nowrap items-center justify-center gap-1 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-2 text-[10.5px] font-bold text-emerald-200 uppercase transition hover:bg-emerald-900/60 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Banknote className="h-3.5 w-3.5 shrink-0" />
                      Tahsil Et
                    </button>
                  </div>
                </div>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
};
