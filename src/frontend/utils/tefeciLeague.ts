import { getSupabase } from "./supabase";

/**
 * FAZ C3.1 — tefeci ligi okuma katmanı.
 *
 * Kaynak: `public.tefeci_league` görünümü (ROE bazlı sıralama). Görünüm dar ve
 * salt okunur: ham defter (total_lent, default_loss) açılmaz, yalnız oyun
 * metrikleri görünür. Bu dosya bilinçli olarak tek import yapar → panel lazy kalır.
 */
export interface TefeciLeagueRow {
  user_id: string | null;
  nickname: string;
  avatar_url: string | null;
  capital: number;
  reputation: number;
  /** Yüzde cinsinden sermaye getirisi: (tahsilat − silinen zarar) / sermaye × 100 */
  roe: number;
}

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** ROE'ye göre büyükten küçüğe; eşitlikte sermaye büyük olan önde. */
export function sortLeagueRows(rows: TefeciLeagueRow[]): TefeciLeagueRow[] {
  return [...rows].sort((a, b) => (b.roe - a.roe) || (b.capital - a.capital));
}

export async function fetchTefeciLeague(limit = 10): Promise<TefeciLeagueRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("tefeci_league")
    .select("user_id,nickname,avatar_url,capital,reputation,roe")
    .order("roe", { ascending: false })
    .order("capital", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    user_id: (row.user_id as string) ?? null,
    nickname: String(row.nickname ?? "İsimsiz Reis"),
    avatar_url: (row.avatar_url as string) ?? null,
    capital: num(row.capital),
    reputation: num(row.reputation),
    roe: num(row.roe),
  }));
}

/** Oyuncunun kendi satırının sırası (1 tabanlı) — yoksa null. */
export function findMyRank(rows: TefeciLeagueRow[], userId: string | null): number | null {
  if (!userId) return null;
  const index = rows.findIndex((row) => row.user_id === userId);
  return index >= 0 ? index + 1 : null;
}
