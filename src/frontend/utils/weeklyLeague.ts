/**
 * Wave 5A: Multiplayer Weekly Mahalle League & Deterministic Daily Rotating Contracts.
 * Backed by Supabase `weekly_league_entries` (RLS-protected + Realtime) — zero mock rows.
 */

import { getSupabase, isSupabaseConfigured } from "./supabase";
import { getOrCreateClientId } from "./mahalleKupasi";
import { PatronCareerState, PatronMissionId, resolvePatronRank } from "./patronCareer";
import { PlayerAvatarId } from "./playerSeat";

export interface WeeklyLeagueRow {
  id: string;
  week_key: string;
  client_id: string;
  nickname: string;
  avatar_id: PlayerAvatarId | string;
  rank_title: string;
  patron_xp: number;
  seat_equity: number;
  seat_realized_pnl: number;
  fitil_points: number;
  fitil_best_streak: number;
  contracts_completed: number;
  league_score: number;
  /** C3.2 — tefeci sermaye getirisi (yüzde). Eski satırlarda 0. */
  tefeci_roe?: number;
  /** C3.2 — puanlamanın dayandığı sermaye (0 ise ROE 0 sayılır). */
  tefeci_capital?: number;
  updated_at?: string;
}

export interface DailyContractDef {
  id: string;
  missionId: PatronMissionId;
  title: string;
  subtitle: string;
  target: number;
  xpBonus: number;
  sealLabel: string;
}

const CONTRACT_POOL: DailyContractDef[] = [
  {
    id: "c_collect_2",
    missionId: "collect_debt",
    title: "İkili Tahsilat",
    subtitle: "Bugün masadan 2 borç tahsilatı tamamla",
    target: 2,
    xpBonus: 180,
    sealLabel: "TAHSİLDAR",
  },
  {
    id: "c_fitil_2",
    missionId: "fitil_win",
    title: "Fitil Keskin Nişancı",
    subtitle: "Gerçek tahtada 2 Fitil Avı turu kazan",
    target: 2,
    xpBonus: 160,
    sealLabel: "FİTİL AVCI",
  },
  {
    id: "c_enforcer_2",
    missionId: "send_enforcer",
    title: "Gece Baskını",
    subtitle: "Çırağı borçlu masalara 2 kez gönder",
    target: 2,
    xpBonus: 150,
    sealLabel: "BASKINCI",
  },
  {
    id: "c_senet_2",
    missionId: "issue_senet",
    title: "Sıcak Sermaye",
    subtitle: "Bugün 2 yeni tefeci senedi mühürle",
    target: 2,
    xpBonus: 140,
    sealLabel: "SENETÇİ",
  },
  {
    id: "c_seat_profit",
    missionId: "player_profit",
    title: "6. Koltuk Şovu",
    subtitle: "Canlı Binance fiyatıyla 6. Koltukta 1 kârlı pozisyon kapat",
    target: 1,
    xpBonus: 210,
    sealLabel: "MASA REİSİ",
  },
  {
    id: "c_force_close",
    missionId: "force_close",
    title: "Zorla Kapatma Emri",
    subtitle: "Bir trader pozisyonunu bugün zorla kapat",
    target: 1,
    xpBonus: 145,
    sealLabel: "DİSİPLİN",
  },
];

/** Deterministic ISO-8601 week key in UTC, e.g. "2026-W48". */
export function getIsoWeekKey(date: Date = new Date()): string {
  const tmp = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** Deterministic daily hash (zero randomness) selecting 3 rotating daily contracts per UTC date. */
export function selectDailyContracts(dayKey: string): DailyContractDef[] {
  let hash = 2166136261;
  for (let i = 0; i < dayKey.length; i++) {
    hash ^= dayKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const n = CONTRACT_POOL.length;
  const start = Math.abs(hash) % n;
  const picked: DailyContractDef[] = [];
  for (let i = 0; i < 3; i++) {
    picked.push(CONTRACT_POOL[(start + i * 2) % n]);
  }
  return picked;
}

export function evaluateDailyContracts(career: PatronCareerState): {
  contracts: Array<DailyContractDef & { current: number; done: boolean; pct: number }>;
  completedCount: number;
} {
  const list = selectDailyContracts(career.dayKey).map((c) => {
    const current = Math.min(c.target, Number(career.progress[c.missionId] ?? 0));
    const done = current >= c.target;
    const pct = Math.round((current / Math.max(1, c.target)) * 100);
    return { ...c, current, done, pct };
  });
  return {
    contracts: list,
    completedCount: list.filter((c) => c.done).length,
  };
}

/**
 * C3.2 — tefeci sermaye getirisinin (ROE, yüzde) haftalık skordaki ağırlığı.
 *
 * Neden ROE? Sermaye mutlak büyüklüğü oyunun geç aşamasını kayırır; oyuncunun
 * KENDİ parasını ne kadar verimli çevirdiği ise ligde adil tek ölçü.
 * Örn. ROE %25 → 25 × 40 = 1.000 puan.
 */
export const TEFECI_ROE_WEIGHT = 40;
/** ROE üstten kırpılır: tek haftalık şanslı seri sıralamayı kilitlemesin. */
export const TEFECI_ROE_CAP = 200;
/** ROE alttan kırpılır: batık oyuncu ligden kopmasın, ama ceza da sürsün. */
export const TEFECI_ROE_FLOOR = -50;

export function clampTefeciRoe(roe: number): number {
  if (!Number.isFinite(roe)) return 0;
  return Math.max(TEFECI_ROE_FLOOR, Math.min(TEFECI_ROE_CAP, roe));
}

/**
 * Deterministic weekly league score: Patron XP, 6th Seat gains, Fitil points,
 * contracts and (C3.2) the tefeci capital return (ROE).
 */
export function computeWeeklyLeagueScore(params: {
  patronXp: number;
  seatEquity: number;
  fitilPoints: number;
  contractsCompleted: number;
  tefeciRoe?: number;
}): number {
  const xpPart = Math.max(0, Math.round(params.patronXp));
  const seatBonus = Math.max(0, Math.round((params.seatEquity - 1000) * 0.6));
  const fitilBonus = Math.max(0, Math.round((params.fitilPoints - 1000) * 0.25));
  const contractBonus = Math.max(0, Math.round(params.contractsCompleted)) * 75;
  // Negatif ROE bonus üretmez; ceza XP'de değil, kazanılmayan puanda yaşar.
  const roePart = Math.max(
    0,
    Math.round(clampTefeciRoe(params.tefeciRoe ?? 0) * TEFECI_ROE_WEIGHT)
  );
  return Math.min(1_000_000, xpPart + seatBonus + fitilBonus + contractBonus + roePart);
}

export async function syncMyWeeklyLeagueEntry(params: {
  nickname: string;
  avatarId: PlayerAvatarId;
  career: PatronCareerState;
  seatEquity: number;
  seatRealizedPnl: number;
  fitilPoints: number;
  fitilBestStreak: number;
  /** C3.2 — tefeci_ledger'dan gelen sermaye getirisi (yüzde) ve sermaye. */
  tefeciRoe?: number;
  tefeciCapital?: number;
}): Promise<{ ok: boolean; error?: string; row?: WeeklyLeagueRow }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase yapılandırılmamış." };
  }
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Supabase istemcisi hazır değil." };

  const clientId = getOrCreateClientId();
  const weekKey = getIsoWeekKey();
  const cleanNick = (params.nickname || "").trim().slice(0, 24);
  const safeNick = cleanNick.length >= 2 ? cleanNick : "Misafir Reis";
  const rank = resolvePatronRank(params.career.xp).current;
  const { completedCount } = evaluateDailyContracts(params.career);
  const totalContracts = Math.max(completedCount, params.career.totalMissionsCompleted);

  const clampedXp = Math.max(0, Math.min(500_000, Math.round(params.career.xp)));
  const clampedEquity = Math.max(0, Math.min(1_000_000, Number(params.seatEquity.toFixed(2))));
  const clampedFitil = Math.max(0, Math.min(500_000, Math.round(params.fitilPoints)));
  const clampedRoe = clampTefeciRoe(Number(params.tefeciRoe ?? 0));
  const clampedCapital = Math.max(0, Math.min(10_000_000, Number(params.tefeciCapital ?? 0)));
  const leagueScore = computeWeeklyLeagueScore({
    patronXp: clampedXp,
    seatEquity: clampedEquity,
    fitilPoints: clampedFitil,
    contractsCompleted: totalContracts,
    tefeciRoe: clampedRoe,
  });

  const payload: WeeklyLeagueRow = {
    id: `${weekKey}_${clientId}`,
    week_key: weekKey,
    client_id: clientId,
    nickname: safeNick,
    avatar_id: params.avatarId,
    rank_title: rank.title,
    patron_xp: clampedXp,
    seat_equity: clampedEquity,
    seat_realized_pnl: Number(params.seatRealizedPnl.toFixed(2)),
    fitil_points: clampedFitil,
    fitil_best_streak: Math.max(0, Math.round(params.fitilBestStreak)),
    contracts_completed: Math.min(1000, totalContracts),
    league_score: leagueScore,
    tefeci_roe: Number(clampedRoe.toFixed(2)),
    tefeci_capital: Number(clampedCapital.toFixed(2)),
    updated_at: new Date().toISOString(),
  };

  const { error } = await sb
    .from("weekly_league_entries")
    .upsert(payload, { onConflict: "id" });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, row: payload };
}

export async function fetchWeeklyLeague(weekKey: string = getIsoWeekKey()): Promise<WeeklyLeagueRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("weekly_league_entries")
    .select("*")
    .eq("week_key", weekKey)
    .order("league_score", { ascending: false })
    .order("updated_at", { ascending: true })
    .limit(25);
  if (error || !data) return [];
  return data as WeeklyLeagueRow[];
}

export function subscribeWeeklyLeague(
  weekKey: string,
  onRows: (rows: WeeklyLeagueRow[]) => void
): () => void {
  const sb = getSupabase();
  if (!sb) {
    onRows([]);
    return () => {};
  }

  let alive = true;
  const refresh = () => {
    fetchWeeklyLeague(weekKey).then((rows) => {
      if (alive) onRows(rows);
    });
  };
  refresh();

  const channel = sb
    .channel(`weekly-league-${weekKey}-${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "weekly_league_entries",
        filter: `week_key=eq.${weekKey}`,
      },
      () => refresh()
    )
    .subscribe();

  return () => {
    alive = false;
    sb.removeChannel(channel);
  };
}
