import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  CheckCircle2,
  Crown,
  Flame,
  RefreshCw,
  ScrollText,
  Trophy,
  UploadCloud,
  Users,
} from "lucide-react";
import { PatronCareerState } from "../utils/patronCareer";
import { getPlayerAvatarSrc, PlayerAvatarId } from "../utils/playerSeat";
import { getOrCreateClientId } from "../utils/mahalleKupasi";
import {
  computeWeeklyLeagueScore,
  evaluateDailyContracts,
  getIsoWeekKey,
  subscribeWeeklyLeague,
  syncMyWeeklyLeagueEntry,
  WeeklyLeagueRow,
} from "../utils/weeklyLeague";
import { isSupabaseConfigured } from "../utils/supabase";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { playCashRegister, playClick } from "../utils/sfx";
import {
  barScaleTransition,
  listItemEnter,
  listItemTransition,
  MAX_STAGGER_ITEMS,
  TAO_SPRING_GENTLE,
  tactileTap,
} from "../utils/motion";
import { DataProvenanceBadge } from "./DataProvenanceBadge";

interface WeeklyLeagueBoardProps {
  nickname: string;
  avatarId: PlayerAvatarId;
  career: PatronCareerState;
  seatEquity: number;
  seatRealizedPnl: number;
  fitilPoints: number;
  fitilBestStreak: number;
  /** C3.2 — tefeci sermaye getirisi (yüzde) ve sermaye; lig skoruna girer. */
  tefeciRoe?: number;
  tefeciCapital?: number;
  onNotify?: (
    title: string,
    message: string,
    tone?: "danger" | "gold" | "success" | "info"
  ) => void;
}

/**
 * Wave 5A: Multiplayer Weekly Mahalle League (Supabase Realtime) + 3 Daily Rotating Tefeci Contracts.
 * 100% real player entries — zero synthetic/mock leaderboard rows.
 */
export const WeeklyLeagueBoard: React.FC<WeeklyLeagueBoardProps> = ({
  nickname,
  avatarId,
  career,
  seatEquity,
  seatRealizedPnl,
  fitilPoints,
  fitilBestStreak,
  tefeciRoe = 0,
  tefeciCapital = 0,
  onNotify,
}) => {
  const weekKey = useMemo(() => getIsoWeekKey(), []);
  const myClientId = useMemo(() => getOrCreateClientId(), []);
  const [rows, setRows] = useState<WeeklyLeagueRow[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const { contracts, completedCount } = useMemo(
    () => evaluateDailyContracts(career),
    [career]
  );

  const myProjectedScore = useMemo(
    () =>
      computeWeeklyLeagueScore({
        patronXp: career.xp,
        seatEquity,
        fitilPoints,
        contractsCompleted: Math.max(completedCount, career.totalMissionsCompleted),
        tefeciRoe,
      }),
    [
      career.xp,
      career.totalMissionsCompleted,
      completedCount,
      seatEquity,
      fitilPoints,
      tefeciRoe,
    ]
  );

  useEffect(() => {
    return subscribeWeeklyLeague(weekKey, setRows);
  }, [weekKey]);

  const myRankIdx = rows.findIndex((r) => r.client_id === myClientId);
  const myRank = myRankIdx >= 0 ? myRankIdx + 1 : null;

  const handleSyncScore = async () => {
    hapticMedium();
    playClick();
    setSyncing(true);
    const res = await syncMyWeeklyLeagueEntry({
      nickname,
      avatarId,
      career,
      seatEquity,
      seatRealizedPnl,
      fitilPoints,
      fitilBestStreak,
      tefeciRoe,
      tefeciCapital,
    });
    setSyncing(false);

    if (!res.ok) {
      onNotify?.(
        "Lig Kaydı Yapılamadı",
        res.error ?? "Supabase bağlantısı kurulamadı.",
        "danger"
      );
      return;
    }

    playCashRegister();
    setLastSyncedAt(
      new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
    );
    onNotify?.(
      "Haftalık Lige İşlendi!",
      `${res.row?.nickname} · ${res.row?.league_score.toLocaleString("tr-TR")} lig puanıyla ${weekKey} sıralamasında!`,
      "gold"
    );
  };

  return (
    <section className="grid gap-4 xl:grid-cols-12">
      {/* LEFT: 3 Daily Rotating Tefeci Contracts */}
      <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#190f07]/95 via-zinc-950/95 to-black p-4 shadow-2xl xl:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-amber-300 uppercase">
                <ScrollText className="h-4 w-4 text-amber-400" />
                Günlük Tefeci Kontratları
              </h3>
              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200">
                {completedCount}/3 MÜHÜRLÜ
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
              Her gün UTC 00:00&apos;da deterministik yenilenir ({career.dayKey}) · Her mühür +75 Lig Puanı.
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          {contracts.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl border p-3 transition ${
                c.done
                  ? "border-emerald-500/55 bg-emerald-950/25"
                  : "border-zinc-800/90 bg-black/60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-xs font-black text-white uppercase">
                      {c.title}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[8px] font-black uppercase ${
                        c.done
                          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                          : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {c.done ? "MÜHÜRLENDİ" : c.sealLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400">{c.subtitle}</p>
                </div>

                <div className="shrink-0 text-right font-mono">
                  <div className="inline-flex items-center gap-1 text-xs font-black text-amber-300">
                    {c.done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Flame className="h-3 w-3 text-amber-400" />
                    )}
                    +{c.xpBonus} XP
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {c.current}/{c.target}
                  </div>
                </div>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                <m.div
                  initial={false}
                  animate={{ scaleX: Math.max(0.04, Math.min(1, c.pct / 100)) }}
                  transition={barScaleTransition}
                  style={{ originX: 0 }}
                  className={`h-full w-full rounded-full ${
                    c.done
                      ? "bg-gradient-to-r from-emerald-500 to-teal-300"
                      : "bg-gradient-to-r from-amber-500 to-yellow-300"
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* RIGHT: Multiplayer Weekly Mahalle League (Supabase Realtime) */}
      <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-[#16080d]/95 via-zinc-950/95 to-black p-4 shadow-2xl xl:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-rose-200 uppercase sm:text-base">
                <Trophy className="h-4 w-4 text-amber-400" />
                Haftalık Mahalle Ligi ({weekKey})
              </h3>
              <DataProvenanceBadge kind="simulation" sourceLabel="Canlı Çok Oyunculu" />
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Patron XP + 6. Koltuk kârı + Fitil Avı + Günlük Kontratlar — gerçek oyuncular canlı Supabase tablosunda yarışır.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-zinc-800 bg-black/70 px-3 py-1.5 text-right font-mono">
              <div className="text-[9px] text-zinc-500 uppercase">
                {myRank ? `Sıran #${myRank}` : "Tahmini Lig Skorun"}
              </div>
              <div className="text-sm font-black text-amber-300">
                {myProjectedScore.toLocaleString("tr-TR")} pts
              </div>
            </div>

            <m.button
              type="button"
              {...tactileTap}
              disabled={syncing || !isSupabaseConfigured()}
              onClick={handleSyncScore}
              className="tao-btn-primary min-h-[44px] gap-1.5 rounded-xl px-3.5 font-mono text-xs font-black uppercase"
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UploadCloud className="h-3.5 w-3.5 text-amber-300" />
              )}
              {syncing ? "Yazılıyor..." : "Skorumu Lige Yaz"}
            </m.button>
          </div>
        </div>

        {lastSyncedAt && (
          <div className="mt-2 font-mono text-[10px] text-emerald-300">
            Son senkron: {lastSyncedAt} · Supabase Realtime aktif
          </div>
        )}

        {/* Live Leaderboard Rows */}
        <div className="mt-3 space-y-1.5">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-black/45 px-4 py-6 text-center">
              <Users className="h-6 w-6 text-amber-400/80" />
              <div className="mt-2 font-display text-xs font-black text-amber-200 uppercase">
                {weekKey} Haftası Henüz Boş — Liderliği İlk Sen Al!
              </div>
              <p className="mt-1 max-w-md text-[11px] text-zinc-400">
                Sahte bot oyuncu eklenmez. Yukarıdaki &ldquo;Skorumu Lige Yaz&rdquo; butonuna
                basarak kendi 6. Koltuk portrenle bu haftanın #1 koltuğunu mühürle.
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
            {rows.slice(0, 10).map((row, idx) => {
              const isMe = row.client_id === myClientId;
              const avatarSrc = getPlayerAvatarSrc(row.avatar_id as PlayerAvatarId);
              return (
                <m.div
                  key={row.id}
                  layout="position"
                  initial={idx < MAX_STAGGER_ITEMS ? listItemEnter.initial : false}
                  animate={listItemEnter.animate}
                  exit={listItemEnter.exit}
                  transition={{
                    ...listItemTransition(idx),
                    layout: TAO_SPRING_GENTLE,
                  }}
                  onClick={() => hapticShort()}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                    isMe
                      ? "border-amber-400/65 bg-amber-950/25 shadow-[0_0_18px_rgba(245,158,11,0.14)]"
                      : "border-zinc-800/85 bg-black/55"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black ${
                        idx === 0
                          ? "bg-amber-400 text-black"
                          : idx === 1
                          ? "bg-zinc-300 text-black"
                          : idx === 2
                          ? "bg-orange-700 text-white"
                          : "bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      {idx === 0 ? <Crown className="h-3.5 w-3.5" /> : `#${idx + 1}`}
                    </span>

                    <img
                      src={avatarSrc}
                      alt={row.nickname}
                      className="h-8 w-8 shrink-0 rounded-lg border border-zinc-700 object-cover"
                    />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-display text-xs font-black text-white uppercase">
                          {row.nickname}
                        </span>
                        <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.2 font-mono text-[9px] text-zinc-300">
                          {row.rank_title}
                        </span>
                        {isMe && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.2 font-mono text-[9px] font-black text-amber-200">
                            SEN
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-400 tabular-nums">
                        XP {row.patron_xp} · 6. Koltuk ${Math.round(row.seat_equity)} · Fitil{" "}
                        {row.fitil_points} · {row.contracts_completed} Kontrat
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-black text-amber-300">
                      {row.league_score.toLocaleString("tr-TR")}
                    </div>
                    <div className="text-[9px] text-zinc-500 uppercase">LİG PUANI</div>
                  </div>
                </m.div>
              );
            })}
            </AnimatePresence>
          )}
        </div>
      </div>
    </section>
  );
};
