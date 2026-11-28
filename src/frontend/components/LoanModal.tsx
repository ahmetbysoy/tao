import React, { useState } from "react";
import { BadgePlus, Flame } from "lucide-react";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { TraderRow } from "../utils/supabase";
import { TraderVoiceId } from "../utils/tts";
import { BottomSheet } from "./BottomSheet";
import { CharacterAvatar } from "./CharacterAvatar";
import { AnimatedNumber } from "./AnimatedNumber";

interface LoanModalProps {
  open: boolean;
  traders: TraderRow[];
  initialTraderId: TraderVoiceId;
  onClose: () => void;
  onSubmit: (params: {
    traderId: TraderVoiceId;
    nickname: string;
    principal: number;
    interestRate: number;
    durationSec: number;
  }) => void;
}

/**
 * FAZ B4: Tactile Senet Issuing Desk with Portrait Selector, Desk Texture & Wax Seal Stamp.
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

  React.useEffect(() => {
    setTraderId(initialTraderId);
  }, [initialTraderId, open]);

  const selected = traders.find((t) => t.id === traderId);
  const periods = Math.max(1, Math.floor((durationMin * 60) / 120));
  const projected = principal * Math.pow(1 + ratePct / 100, periods);

  return (
    <BottomSheet
      open={open}
      title="Yeni Tefeci Senedi Kes"
      subtitle="Bileşik faiz canlı motor üzerinden anında işler"
      icon={<BadgePlus className="h-5 w-5 shrink-0 text-amber-400" />}
      accentClass="border-amber-500/50"
      maxWidthClass="sm:max-w-lg"
      onClose={onClose}
    >
      <div className="space-y-4">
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
                  onClick={() => {
                    hapticShort();
                    setTraderId(t.id);
                  }}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition active:scale-95 ${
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
            min={500}
            max={10000}
            step={250}
            value={principal}
            onChange={(e) => setPrincipal(Number(e.target.value))}
            className="h-9 w-full accent-amber-500"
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
              min={5}
              max={30}
              step={1}
              value={ratePct}
              onChange={(e) => setRatePct(Number(e.target.value))}
              className="h-9 w-full accent-red-500"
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
              min={3}
              max={30}
              step={1}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="h-9 w-full accent-amber-500"
            />
          </div>
        </div>

        {/* Promissory Note Preview Card with Desk Texture & Bespoke Wax Seal */}
        <div className="relative overflow-hidden rounded-xl border border-amber-500/45 bg-zinc-950 p-3.5 shadow-inner">
          <img
            src="/scenes/senet-desk-texture-mobile.webp"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
          />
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
                className="h-14 w-14 shrink-0 rounded-full border-2 border-amber-500/50 bg-black object-cover shadow-[0_6px_20px_rgba(220,38,38,0.45)] transition-transform duration-200 hover:scale-105 hover:rotate-6"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              hapticShort();
              onClose();
            }}
            className="min-h-[48px] cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:scale-95"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={() => {
              hapticMedium();
              onSubmit({
                traderId,
                nickname: selected?.nickname ?? traderId,
                principal,
                interestRate: ratePct / 100,
                durationSec: durationMin * 60,
              });
              onClose();
            }}
            className="min-h-[48px] cursor-pointer rounded-xl border border-amber-400 bg-gradient-to-r from-amber-500 to-orange-600 px-4 text-xs font-black tracking-wider text-black uppercase shadow-lg transition hover:brightness-110 active:scale-95"
          >
            MÜHÜRLE &amp; İMZALAT
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
