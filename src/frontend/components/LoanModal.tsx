import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { AlertCircle, BadgePlus, CheckCircle2, Flame } from "lucide-react";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { playWaxSealStamp } from "../utils/sfx";
import { TraderRow } from "../utils/supabase";
import { TraderVoiceId } from "../utils/tts";
import { BottomSheet } from "./BottomSheet";
import { CharacterAvatar } from "./CharacterAvatar";
import { AnimatedNumber } from "./AnimatedNumber";

export interface LoanSubmitParams {
  traderId: TraderVoiceId;
  nickname: string;
  principal: number;
  interestRate: number;
  durationSec: number;
}

interface LoanModalProps {
  open: boolean;
  traders: TraderRow[];
  initialTraderId: TraderVoiceId;
  onClose: () => void;
  onSubmit: (params: LoanSubmitParams) => boolean | void | Promise<boolean | void>;
}

type LoanModalPhase = "idle" | "submitting" | "stamping" | "error";

const NORMAL_STAMP_MS = 420;
const REDUCED_STAMP_MS = 120;

function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * FAZ B4 + TODO-VIS-010: Tactile Senet Issuing Desk with Portrait Selector,
 * Custom Brass/Crimson Sliders (.tao-slider), and 420ms Wax Seal Slam Ritual.
 */
export const LoanModal: React.FC<LoanModalProps> = ({
  open,
  traders,
  initialTraderId,
  onClose,
  onSubmit,
}) => {
  const [traderId, setTraderId] = useState<TraderVoiceId>(initialTraderId);
  const [principal, setPrincipal] = useState<number>(1500);
  const [ratePct, setRatePct] = useState<number>(12);
  const [durationMin, setDurationMin] = useState<number>(8);
  const [phase, setPhase] = useState<LoanModalPhase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reducedMotionStamp, setReducedMotionStamp] = useState<boolean>(false);

  const submittingRef = useRef<boolean>(false);
  const closeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTraderId(initialTraderId);
      setPhase("idle");
      setErrorMsg(null);
      submittingRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    }
  }, [initialTraderId, open]);

  const isBusy = phase === "submitting" || phase === "stamping";

  const handleSafeClose = useCallback(() => {
    if (submittingRef.current || phase === "submitting" || phase === "stamping") {
      return;
    }
    onClose();
  }, [onClose, phase]);

  const selected = traders.find((t) => t.id === traderId);
  const periods = Math.max(1, Math.floor((durationMin * 60) / 120));
  const projected = principal * Math.pow(1 + ratePct / 100, periods);

  const principalPct = ((principal - 500) / (10000 - 500)) * 100;
  const rateFillPct = ((ratePct - 5) / (30 - 5)) * 100;
  const durationFillPct = ((durationMin - 3) / (30 - 3)) * 100;

  const handleSealSubmit = async () => {
    if (submittingRef.current || phase === "submitting" || phase === "stamping") {
      return;
    }

    submittingRef.current = true;
    setPhase("submitting");
    setErrorMsg(null);

    try {
      const result = await onSubmit({
        traderId,
        nickname: selected?.nickname ?? traderId,
        principal,
        interestRate: ratePct / 100,
        durationSec: durationMin * 60,
      });

      if (!mountedRef.current) return;

      if (result === false) {
        submittingRef.current = false;
        setPhase("error");
        setErrorMsg("Senet Supabase'e kaydedilemedi. Bağlantını kontrol edip tekrar dene.");
        return;
      }

      const reduced = isReducedMotionPreferred();
      setReducedMotionStamp(reduced);
      setPhase("stamping");
      hapticMedium();
      playWaxSealStamp();

      const stampMs = reduced ? REDUCED_STAMP_MS : NORMAL_STAMP_MS;
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        submittingRef.current = false;
        if (mountedRef.current) {
          onClose();
        }
      }, stampMs);
    } catch {
      if (!mountedRef.current) return;
      submittingRef.current = false;
      setPhase("error");
      setErrorMsg("Senet kaydı sırasında bir hata oluştu. Lütfen tekrar dene.");
    }
  };

  return (
    <BottomSheet
      open={open}
      title="Yeni Tefeci Senedi Kes"
      subtitle="Bileşik faiz canlı motor üzerinden anında işler"
      icon={<BadgePlus className="h-5 w-5 shrink-0 text-amber-400" />}
      accentClass="border-amber-500/50"
      maxWidthClass="sm:max-w-lg"
      onClose={handleSafeClose}
    >
      <div className="space-y-4" data-testid="loan-modal-body" data-phase={phase}>
        {/* Visual Portrait Selector for 5 Traders */}
        <div>
          <label className="mb-1.5 block text-xs font-bold tracking-wider text-zinc-400 uppercase">
            Borçlu Trader Seç
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {traders.map((t) => {
              const active = t.id === traderId;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    hapticShort();
                    setTraderId(t.id);
                    if (phase === "error") {
                      setPhase("idle");
                      setErrorMsg(null);
                    }
                  }}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${
                    active
                      ? "border-amber-400 bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <CharacterAvatar
                    traderId={t.id}
                    alt={t.nickname}
                    sizeClass="h-10 w-10"
                    roundedClass="rounded-lg"
                  />
                  <span className="w-full truncate font-mono text-[9px] font-bold">
                    {t.nickname.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-bold text-zinc-400 uppercase">Anapara (USDT)</span>
            <span className="font-mono font-black text-amber-300 tabular-nums">
              ${principal.toLocaleString("en-US")}
            </span>
          </div>
          <input
            type="range"
            aria-label="Anapara (USDT)"
            min={500}
            max={10000}
            step={250}
            disabled={isBusy}
            value={principal}
            onChange={(e) => setPrincipal(Number(e.target.value))}
            style={{ "--tao-fill-pct": `${principalPct.toFixed(1)}%` } as React.CSSProperties}
            className="tao-slider"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-zinc-400 uppercase">Faiz / Periyot</span>
              <span className="font-mono font-black text-red-400 tabular-nums">%{ratePct}</span>
            </div>
            <input
              type="range"
              aria-label="Faiz / Periyot"
              min={5}
              max={30}
              step={1}
              disabled={isBusy}
              value={ratePct}
              onChange={(e) => setRatePct(Number(e.target.value))}
              style={{ "--tao-fill-pct": `${rateFillPct.toFixed(1)}%` } as React.CSSProperties}
              className="tao-slider tao-slider-crimson"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-zinc-400 uppercase">Vade Süresi</span>
              <span className="font-mono font-black text-zinc-200 tabular-nums">
                {durationMin} dk
              </span>
            </div>
            <input
              type="range"
              aria-label="Vade Süresi"
              min={3}
              max={30}
              step={1}
              disabled={isBusy}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              style={{ "--tao-fill-pct": `${durationFillPct.toFixed(1)}%` } as React.CSSProperties}
              className="tao-slider"
            />
          </div>
        </div>

        {/* Promissory Note Preview Card with Desk Texture & 420ms Wax Seal Slam Ritual */}
        <div
          className={`relative overflow-hidden rounded-xl border bg-zinc-950 p-3.5 shadow-inner transition-colors duration-200 ${
            phase === "stamping"
              ? "border-red-500/85 shadow-[0_0_32px_rgba(220,38,38,0.45)]"
              : "border-amber-500/45"
          }`}
        >
          <picture>
            <source srcSet="/scenes/senet-desk-texture-mobile.avif" type="image/avif" />
            <img
              src="/scenes/senet-desk-texture-mobile.webp"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
          </picture>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/85 via-black/78 to-amber-950/65" />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="space-y-1 font-mono text-xs">
              <div className="text-[10px] font-bold tracking-wider text-amber-400 uppercase">
                TAHMİNİ VADE SONU SENET TUTARI ({periods} BİLEŞİK)
              </div>
              <div className="text-xl font-black text-amber-200">
                <AnimatedNumber value={projected} prefix="$" decimals={0} />
              </div>
              <div className="flex items-center gap-1 text-[10px] text-zinc-300">
                <Flame className="h-3 w-3 shrink-0 text-amber-400" />
                Para anında <strong>{selected?.nickname ?? traderId}</strong> kasasına geçer.
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <CharacterAvatar
                traderId="tefeci"
                alt="Tefeci Reis"
                expression="profit"
                sizeClass="h-14 w-14"
                roundedClass="rounded-xl"
              />
              <img
                src="/ui/senet-wax-seal.webp"
                alt="Tefeci Mührü"
                className={`h-14 w-14 shrink-0 rounded-full border-2 border-amber-500/50 bg-black object-cover shadow-[0_6px_20px_rgba(220,38,38,0.45)] transition-all duration-200 ${
                  phase === "stamping"
                    ? "opacity-25 scale-90"
                    : "hover:scale-105 hover:rotate-6"
                }`}
              />
            </div>
          </div>

          {/* TODO-VIS-010: 420ms Wax Seal Stamp Ritual Overlay (120ms clean confirm in reduced-motion) */}
          <AnimatePresence>
            {phase === "stamping" && (
              <m.div
                key="wax-seal-ritual"
                data-testid="loan-stamp-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reducedMotionStamp ? 0.08 : 0.14 }}
                className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-r from-red-950/70 via-black/65 to-amber-950/70 backdrop-blur-[1px]"
              >
                {/* Crimson & Gold Impact Shockwave Ring */}
                {!reducedMotionStamp && (
                  <m.div
                    data-testid="loan-stamp-ring"
                    initial={{ scale: 0.4, opacity: 0.92 }}
                    animate={{ scale: 2.0, opacity: 0 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="absolute h-20 w-20 rounded-full border-2 border-amber-400 shadow-[0_0_24px_rgba(239,68,68,0.9)]"
                  />
                )}

                <div className="relative flex items-center gap-3">
                  <m.img
                    src="/ui/senet-wax-seal.webp"
                    alt="Mühürlendi Balmumu Damgası"
                    data-testid="loan-wax-seal-stamp"
                    initial={
                      reducedMotionStamp
                        ? { opacity: 0, scale: 1, rotate: 0 }
                        : { scale: 2.4, rotate: -18, opacity: 0 }
                    }
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    transition={
                      reducedMotionStamp
                        ? { duration: 0.1 }
                        : { type: "spring", stiffness: 520, damping: 24, mass: 0.7 }
                    }
                    className="h-16 w-16 rounded-full border-2 border-amber-300 bg-black object-cover shadow-[0_0_28px_rgba(220,38,38,0.85)]"
                  />
                  <m.div
                    data-testid="loan-sealed-badge"
                    initial={
                      reducedMotionStamp ? { opacity: 0 } : { opacity: 0, scale: 0.85, x: -6 }
                    }
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    transition={{ duration: reducedMotionStamp ? 0.09 : 0.18, delay: reducedMotionStamp ? 0 : 0.06 }}
                    className="flex items-center gap-1.5 rounded-lg border-2 border-red-400/90 bg-red-950/90 px-3 py-1.5 font-display text-sm font-black tracking-[0.22em] text-amber-200 uppercase shadow-[0_0_20px_rgba(220,38,38,0.65)]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-amber-300" />
                    MÜHÜRLENDİ
                  </m.div>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        {/* Inline Error Feedback on Failed Supabase Save */}
        {phase === "error" && errorMsg && (
          <div
            role="alert"
            data-testid="loan-submit-error"
            className="flex items-center gap-2 rounded-xl border border-red-500/60 bg-red-950/65 px-3 py-2 text-xs font-semibold text-red-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              hapticShort();
              handleSafeClose();
            }}
            className="min-h-[48px] cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={isBusy}
            data-testid="loan-submit-btn"
            onClick={handleSealSubmit}
            className={`min-h-[48px] cursor-pointer rounded-xl border px-4 text-xs font-black tracking-wider uppercase shadow-lg transition active:scale-95 disabled:cursor-not-allowed ${
              phase === "stamping"
                ? "border-red-400 bg-gradient-to-r from-red-700 via-red-600 to-amber-600 text-amber-100"
                : phase === "submitting"
                ? "border-amber-500/60 bg-amber-600/70 text-black opacity-75"
                : "border-amber-400 bg-gradient-to-r from-amber-500 to-orange-600 text-black hover:brightness-110"
            }`}
          >
            {phase === "stamping"
              ? "MÜHÜRLENDİ ✓"
              : phase === "submitting"
              ? "KAYDEDİLİYOR..."
              : "MÜHÜRLE & İMZALAT"}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
