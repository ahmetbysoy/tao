import React, { useState } from "react";
import { m } from "framer-motion";
import { Award, CheckCircle2, Circle, Download, ShieldCheck, Sparkles } from "lucide-react";
import {
  DAILY_MISSIONS,
  exportPatronReportCardPng,
  PatronCareerState,
  resolvePatronRank,
} from "../utils/patronCareer";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { barScaleTransition, tactileTap, tactileTapSubtle } from "../utils/motion";
import { playCashRegister } from "../utils/sfx";
import { CharacterAvatar } from "./CharacterAvatar";

interface PatronCareerPanelProps {
  career: PatronCareerState;
  nickname: string;
  avatarSrc?: string;
  tefeciProfit: number;
  fitilPoints: number;
  fitilWins: number;
  fitilLosses: number;
  fitilBestStreak: number;
  playerSeatEquity: number;
  playerSeatPnl: number;
  btcPrice: number;
  onNotify?: (title: string, msg: string, tone?: "success" | "gold" | "info") => void;
}

/**
 * Wave 4B + TODO-VIS-014: Patron Rütbe, Günlük Görevler & Tek Tıkla Mühürlü PNG Karne Paneli.
 */
export const PatronCareerPanel: React.FC<PatronCareerPanelProps> = ({
  career,
  nickname,
  avatarSrc,
  tefeciProfit,
  fitilPoints,
  fitilWins,
  fitilLosses,
  fitilBestStreak,
  playerSeatEquity,
  playerSeatPnl,
  btcPrice,
  onNotify,
}) => {
  const [exporting, setExporting] = useState(false);
  const { current: rank, next, progressPct } = resolvePatronRank(career.xp);
  const doneCount = Object.values(career.completed).filter(Boolean).length;
  const barScale = Math.max(0.04, Math.min(1, progressPct / 100));

  const handleExportKarne = async () => {
    if (exporting) return;
    setExporting(true);
    hapticMedium();
    try {
      const ok = await exportPatronReportCardPng({
        nickname: nickname || "Patron Reis",
        avatarSrc,
        career,
        tefeciProfit,
        fitilPoints,
        fitilWins,
        fitilLosses,
        fitilBestStreak,
        playerSeatEquity,
        playerSeatPnl,
        btcPrice,
      });
      if (ok) {
        playCashRegister();
        onNotify?.(
          "Mühürlü Karne Hazır!",
          "Tefeci balmumu mühürlü PNG karnen indirildi / paylaşıma hazır.",
          "gold"
        );
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#140e08] via-zinc-950 to-zinc-950 p-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CharacterAvatar
            traderId="tefeci"
            alt="Tefeci Reis"
            expression={doneCount >= 3 ? "profit" : "idle"}
            sizeClass="h-12 w-12"
            roundedClass="rounded-xl"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-black tracking-wider text-amber-300 uppercase">
                Patron Kariyeri &amp; Günlük Görevler
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-black uppercase ${rank.badgeCls}`}
              >
                <Award className="h-3 w-3" />
                {rank.title}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
              {career.xp} XP{" "}
              {next
                ? `· Sonraki rütbe (${next.title}): ${next.minXp - career.xp} XP kaldı`
                : "· Maksimum Rütbe: İstanbul Baronu!"}
            </p>
          </div>
        </div>

        <m.button
          type="button"
          {...tactileTap}
          disabled={exporting}
          onClick={handleExportKarne}
          className="tao-btn-primary min-h-[42px] gap-2 rounded-xl px-3.5 py-2 font-mono text-xs font-black tracking-wide uppercase"
        >
          <Download className="h-4 w-4 text-amber-300" />
          {exporting ? "Mühürleniyor..." : "Mühürlü PNG Karne"}
        </m.button>
      </div>

      {/* Rank XP Progress Bar (GPU scaleX) */}
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-zinc-400">
          <span className="inline-flex items-center gap-1 text-amber-300">
            <Sparkles className="h-3 w-3" />
            Rütbe İlerlemesi
          </span>
          <span>
            {doneCount} / {DAILY_MISSIONS.length} günlük görev · %{progressPct}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
          <m.div
            initial={false}
            animate={{ scaleX: barScale }}
            transition={barScaleTransition}
            style={{ originX: 0 }}
            className="h-full w-full rounded-full bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-400"
          />
        </div>
      </div>

      {/* 6 Daily Missions Grid */}
      <div className="mt-3.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {DAILY_MISSIONS.map((mission) => {
          const done = Boolean(career.completed[mission.id]);
          const prog = Math.min(mission.target, career.progress[mission.id] ?? 0);
          return (
            <m.div
              key={mission.id}
              {...tactileTapSubtle}
              onClick={() => hapticShort()}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                done
                  ? "border-emerald-500/50 bg-emerald-950/30 text-emerald-100"
                  : "border-zinc-800/90 bg-black/50 text-zinc-300 hover:border-zinc-700"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-zinc-600" />
                )}
                <span className={`truncate text-[11px] font-semibold ${done ? "line-through opacity-80" : ""}`}>
                  {mission.title}
                </span>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-black ${
                  done
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {done ? "TAMAM" : `${prog}/${mission.target} · +${mission.xpReward}XP`}
              </span>
            </m.div>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[10px] text-zinc-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500/80" />
        Tüm görevler gerçek borsa verisiyle çalışan canlı aksiyonlarla otomatik açılır.
      </div>
    </section>
  );
};
