import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import {
  Award,
  CheckCircle2,
  Circle,
  Download,
  ShieldCheck,
  Sparkles,
  Stamp,
  TrendingUp,
  X,
} from "lucide-react";
import {
  DAILY_MISSIONS,
  exportPatronReportCardPng,
  PATRON_RANKS,
  PatronCareerState,
  resolvePatronRank,
} from "../utils/patronCareer";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { barScaleTransition, tactileTap, tactileTapSubtle } from "../utils/motion";
import { playCashRegister, playClick } from "../utils/sfx";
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

/** TODO-VIS-019: gerçek rütbe değişiminde gösterilen mühürlü terfi rozetinin ömrü. */
export const PATRON_PROMOTION_BADGE_MS = 2600;

/**
 * Wave 4B + TODO-VIS-014 + TODO-VIS-019: Patron Rütbe, Günlük Görevler & Tek Tıkla Mühürlü PNG Karne Paneli.
 * - Rütbe yalnızca GERÇEK `career.xp` eşikleri aşıldığında değişir (`resolvePatronRank`); rozet
 *   `prevRankIdRef` ile sadece gerçek değişimde tetiklenir — açılışta veya XP sabitken asla.
 * - Karne önizlemesi, indirilen PNG ile AYNI gerçek prop'ları gösterir (sıfır sahte XP/rakam).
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const { current: rank, next, progressPct } = resolvePatronRank(career.xp);
  const doneCount = Object.values(career.completed).filter(Boolean).length;
  const barScale = Math.max(0.04, Math.min(1, progressPct / 100));
  const reducedMotion = Boolean(useReducedMotion());

  // TODO-VIS-019: sadece GERÇEK rütbe değişiminde tetiklenen mühürlü terfi rozeti
  const [promotion, setPromotion] = useState<{
    fromId: string;
    fromTitle: string;
    toId: string;
    toTitle: string;
    toHex: string;
  } | null>(null);
  const prevRankIdRef = useRef<string>(rank.id);

  useEffect(() => {
    if (prevRankIdRef.current === rank.id) return;
    const previousIndex = PATRON_RANKS.findIndex((r) => r.id === prevRankIdRef.current);
    const nextIndex = PATRON_RANKS.findIndex((r) => r.id === rank.id);
    const previous = PATRON_RANKS.find((r) => r.id === prevRankIdRef.current) ?? null;
    prevRankIdRef.current = rank.id;
    // VIS-019 bakım notu: yalnızca GERÇEK terfi kutlanır. Rütbe düşüşü (XP geri alınması)
    // "RÜTBE TERFİ" rozetini asla tetiklemez.
    if (nextIndex <= previousIndex) {
      setPromotion(null);
      return;
    }
    setPromotion({
      fromId: previous?.id ?? "",
      fromTitle: previous?.title ?? "—",
      toId: rank.id,
      toTitle: rank.title,
      toHex: rank.accentHex,
    });
    const timer = window.setTimeout(() => setPromotion(null), PATRON_PROMOTION_BADGE_MS);
    return () => window.clearTimeout(timer);
  }, [rank.id, rank.title, rank.accentHex]);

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
    <section className="relative rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#140e08] via-zinc-950 to-zinc-950 p-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CharacterAvatar
            traderId="tefeci"
            alt="Tefeci Reis"
            expression={doneCount >= 3 ? "profit" : "idle"}
            sizeClass="h-12 w-12"
            roundedClass="rounded-xl"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display min-w-0 text-sm font-black tracking-wider text-amber-300 uppercase">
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

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="patron-report-preview-btn"
            aria-expanded={previewOpen}
            aria-label="Mühürlü karne önizlemesini aç/kapat"
            onClick={() => {
              hapticShort();
              playClick();
              setPreviewOpen((prev) => !prev);
            }}
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 font-mono text-[10px] font-black uppercase transition active:scale-95 ${
              previewOpen
                ? "border-amber-400/80 bg-amber-500/25 text-amber-100"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-400/60 hover:text-amber-200"
            }`}
          >
            <Stamp className="h-4 w-4" />
            Önizleme
          </button>
          <m.button
            type="button"
            {...tactileTap}
            disabled={exporting}
            onClick={handleExportKarne}
            className="tao-btn-primary min-h-[42px] shrink-0 gap-2 rounded-xl px-3.5 py-2 font-mono text-xs font-black tracking-wide whitespace-nowrap uppercase"
          >
            <Download className="h-4 w-4 text-amber-300" />
            {exporting ? "Mühürleniyor..." : "Mühürlü PNG Karne"}
          </m.button>
        </div>
      </div>

      {/* TODO-VIS-019: indirmeden önce mini mühürlü karne önizlemesi (PNG ile aynı gerçek veriler) */}
      <AnimatePresence initial={false}>
        {previewOpen && (
          <m.div
            key="patron-report-preview"
            data-testid="patron-report-preview"
            data-preview-xp={String(career.xp)}
            data-preview-rank={rank.id}
            data-preview-missions={String(doneCount)}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0.12 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2.5 w-full overflow-hidden rounded-xl border border-amber-500/40 bg-[#0d0a06]/95 p-2.5"
          >
            <div className="flex items-start gap-2.5">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-amber-400/80 bg-gradient-to-br from-red-900/90 via-red-950 to-black shadow-[0_0_14px_rgba(245,158,11,0.35)]">
                <Stamp className="h-6 w-6 text-amber-300" />
                <span className="absolute inset-0 rounded-full ring-1 ring-amber-300/40" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display truncate text-xs font-black tracking-wide text-amber-100 uppercase">
                    {nickname || "Patron Reis"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-black uppercase ${rank.badgeCls}`}
                  >
                    <Award className="h-2.5 w-2.5" />
                    {rank.title}
                  </span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200">
                    {career.xp} XP
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[9px] tabular-nums text-zinc-300 sm:grid-cols-4">
                  <span>Kasa <strong className="text-amber-300">${tefeciProfit.toFixed(0)}</strong></span>
                  <span>Fitil <strong className="text-rose-300">{fitilPoints.toFixed(0)}</strong></span>
                  <span>6. Koltuk <strong className="text-emerald-300">${playerSeatEquity.toFixed(0)}</strong></span>
                  <span>BTC <strong className="text-cyan-300">${btcPrice.toFixed(0)}</strong></span>
                </div>
                <div className="mt-1 truncate font-mono text-[9px] text-zinc-500">
                  Mühürlü karne, PNG indirmesiyle birebir aynı gerçek verileri gösterir.
                </div>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* TODO-VIS-019: RÜTBE TERFİ mühürlü rozet darbesi — sadece gerçek rütbe değişiminde,
          2.6sn sonra otomatik kapanır ve elle de kapatılabilir.
          Sağ-alt köşeye sabitlenmiş büyüme (transformOrigin): yay taşması ekran dışına değil,
          panelin içine doğru genişler; indir/önizleme butonlarını örtmez. */}
      <AnimatePresence>
        {promotion && (
          <m.div
            key={`promotion-${promotion.fromId}-${promotion.toId}`}
            data-testid="patron-promotion-badge"
            data-promotion-from={promotion.fromId}
            data-promotion-to={promotion.toId}
            data-dismiss-ms={String(PATRON_PROMOTION_BADGE_MS)}
            data-reduced-motion={reducedMotion ? "true" : "false"}
            role="status"
            aria-live="polite"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            transition={
              reducedMotion
                ? { duration: 0.14 }
                : { type: "spring", stiffness: 300, damping: 24, mass: 0.9 }
            }
            style={{ transformOrigin: "bottom right" }}
            className="absolute top-2 right-2 left-2 z-30 w-auto overflow-hidden sm:left-auto sm:w-[18.5rem] rounded-xl border border-amber-300/80 bg-[#1a1204]/97 p-2.5 shadow-[0_0_26px_rgba(251,191,36,0.45)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-black tracking-[0.16em] text-amber-300 uppercase">
                <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
                RÜTBE TERFİ
              </div>
              <button
                type="button"
                data-testid="patron-promotion-close"
                aria-label="Terfi rozetini kapat"
                onClick={() => setPromotion(null)}
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-700 text-zinc-400 transition hover:border-amber-400/60 hover:text-amber-200"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              {/* Altın balmumu mühür: rütbe rengi metinde kalır, mühür her zaman altın */}
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-br from-amber-500/45 via-amber-700/25 to-black shadow-[0_0_14px_rgba(251,191,36,0.5)]">
                <Stamp className="h-4 w-4 text-amber-200" />
              </div>
              <div className="min-w-0 font-mono text-[10px]">
                <div className="truncate text-zinc-400">
                  {promotion.fromTitle} <span className="text-zinc-600">→</span>
                </div>
                <div
                  className="font-display truncate text-sm font-black uppercase"
                  style={{ color: promotion.toHex }}
                >
                  {promotion.toTitle}
                </div>
                <div className="truncate text-[9px] text-zinc-500">
                  {career.xp} XP · gerçek eşik aşıldı
                </div>
              </div>
            </div>
            <div
              data-testid="patron-promotion-countdown"
              className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-white/10"
            >
              <m.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: PATRON_PROMOTION_BADGE_MS / 1000, ease: "linear" }}
                style={{ originX: 0 }}
                className="h-full w-full rounded-full bg-amber-400"
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>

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
