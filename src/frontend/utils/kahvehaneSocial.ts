/**
 * Wave 6A: Multiplayer Kahvehane Realtime Chat & 60s Live-Price Senet Düellosu Engine.
 * Backed by Supabase `kahvehane_chat_messages` & `senet_duels` (RLS + Realtime).
 * Zero mock rows, zero fake bot players, zero Math.random().
 */

import { getSupabase, isSupabaseConfigured } from "./supabase";
import { getOrCreateClientId } from "./mahalleKupasi";
import { PlayerAvatarId } from "./playerSeat";

export type ChatMessageKind = "chat" | "tactic" | "duel_callout";
export type DuelSymbol = "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
export type DuelSide = "LONG" | "SHORT";
export type DuelStatus = "OPEN" | "ACTIVE" | "SETTLED" | "CANCELLED";

export interface KahvehaneChatRow {
  id: string;
  client_id: string;
  nickname: string;
  avatar_id: string;
  rank_title: string;
  is_league_leader: boolean;
  message: string;
  kind: ChatMessageKind;
  created_at: string;
}

export interface SenetDuelRow {
  id: string;
  symbol: DuelSymbol;
  stake_pts: number;
  duration_sec: number;
  creator_client_id: string;
  creator_nickname: string;
  creator_avatar_id: string;
  creator_side: DuelSide;
  challenger_client_id: string | null;
  challenger_nickname: string | null;
  challenger_avatar_id: string | null;
  challenger_side: DuelSide | null;
  entry_price: number | null;
  exit_price: number | null;
  status: DuelStatus;
  winner_client_id: string | null;
  winner_nickname: string | null;
  created_at: string;
  started_at: string | null;
  ends_at: string | null;
  settled_at: string | null;
}

export const QUICK_TACTIC_CHIPS: ReadonlyArray<{ label: string; text: string }> = [
  { label: "Fitil Geliyor", text: "BTC fitil hazırlığı yapıyor, gözünüz tahtada olsun!" },
  { label: "Long Süpürme", text: "Long tarafı kalabalıklaştı, likidasyon süpürmesi yakın." },
  { label: "Çırağı Sal", text: "Tefeci Reis çırağı masalara sal, vadesi geçenler kaçıyor!" },
  { label: "Senet Sağlam", text: "6. Koltukta marjin sağlam, bu dalgayı soğukkanlı karşılıyorum." },
];

function sanitizeNick(nick: string): string {
  const clean = (nick || "").trim().slice(0, 24);
  return clean.length >= 2 ? clean : "Misafir Reis";
}

export async function fetchRecentChatMessages(limit = 28): Promise<KahvehaneChatRow[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("kahvehane_chat_messages")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as KahvehaneChatRow[]).reverse();
}

export async function postChatMessage(params: {
  nickname: string;
  avatarId: PlayerAvatarId;
  rankTitle: string;
  isLeagueLeader: boolean;
  message: string;
  kind?: ChatMessageKind;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase bağlantısı yapılandırılmamış." };
  }
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Supabase istemcisi hazır değil." };

  const trimmed = params.message.replace(/\s+/g, " ").trim().slice(0, 160);
  if (!trimmed) return { ok: false, error: "Boş mesaj gönderilemez." };

  const { error } = await sb.from("kahvehane_chat_messages").insert({
    client_id: getOrCreateClientId(),
    nickname: sanitizeNick(params.nickname),
    avatar_id: params.avatarId,
    rank_title: (params.rankTitle || "Çırak").slice(0, 32),
    is_league_leader: Boolean(params.isLeagueLeader),
    message: trimmed,
    kind: params.kind ?? "chat",
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export function subscribeKahvehaneChat(
  onMessages: (rows: KahvehaneChatRow[]) => void
): () => void {
  let alive = true;
  const refresh = async () => {
    const rows = await fetchRecentChatMessages(28);
    if (alive) onMessages(rows);
  };
  void refresh();

  const sb = getSupabase();
  if (!sb) return () => { alive = false; };

  const channel = sb
    .channel("kahvehane_chat_live_v1")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "kahvehane_chat_messages" },
      () => void refresh()
    )
    .subscribe();

  return () => {
    alive = false;
    sb.removeChannel(channel);
  };
}

export async function fetchSenetDuels(limit = 16): Promise<SenetDuelRow[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("senet_duels")
    .select("*")
    .neq("status", "CANCELLED")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map((r) => ({
    ...(r as unknown as SenetDuelRow),
    entry_price: r.entry_price !== null && r.entry_price !== undefined ? Number(r.entry_price) : null,
    exit_price: r.exit_price !== null && r.exit_price !== undefined ? Number(r.exit_price) : null,
  }));
}

export async function createSenetDuel(params: {
  symbol: DuelSymbol;
  side: DuelSide;
  stakePts: number;
  durationSec?: number;
  nickname: string;
  avatarId: PlayerAvatarId;
}): Promise<{ ok: boolean; error?: string; duel?: SenetDuelRow }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase hazır değil." };
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Supabase istemcisi hazır değil." };

  const stake = Math.max(50, Math.min(1000, Math.round(params.stakePts)));
  const duration = Math.max(30, Math.min(180, Math.round(params.durationSec ?? 60)));

  const { data, error } = await sb
    .from("senet_duels")
    .insert({
      symbol: params.symbol,
      stake_pts: stake,
      duration_sec: duration,
      creator_client_id: getOrCreateClientId(),
      creator_nickname: sanitizeNick(params.nickname),
      creator_avatar_id: params.avatarId,
      creator_side: params.side,
      status: "OPEN",
    })
    .select("*")
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, duel: data as SenetDuelRow };
}

export async function acceptSenetDuel(params: {
  duel: SenetDuelRow;
  nickname: string;
  avatarId: PlayerAvatarId;
  entryPrice: number;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase hazır değil." };
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Supabase istemcisi hazır değil." };
  if (!(params.entryPrice > 0)) return { ok: false, error: "Canlı borsa fiyatı bekleniyor." };

  const myId = getOrCreateClientId();
  if (params.duel.creator_client_id === myId) {
    return { ok: false, error: "Kendi açtığın düelloya başka bir oyuncu rakip olabilir." };
  }

  const now = new Date();
  const ends = new Date(now.getTime() + params.duel.duration_sec * 1000);
  const oppositeSide: DuelSide = params.duel.creator_side === "LONG" ? "SHORT" : "LONG";

  const { error } = await sb
    .from("senet_duels")
    .update({
      challenger_client_id: myId,
      challenger_nickname: sanitizeNick(params.nickname),
      challenger_avatar_id: params.avatarId,
      challenger_side: oppositeSide,
      entry_price: Number(params.entryPrice.toFixed(4)),
      status: "ACTIVE",
      started_at: now.toISOString(),
      ends_at: ends.toISOString(),
    })
    .eq("id", params.duel.id)
    .eq("status", "OPEN");

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function cancelSenetDuel(duelId: string): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Supabase hazır değil." };
  const { error } = await sb
    .from("senet_duels")
    .update({ status: "CANCELLED" })
    .eq("id", duelId)
    .eq("creator_client_id", getOrCreateClientId())
    .eq("status", "OPEN");
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function settleSenetDuel(params: {
  duel: SenetDuelRow;
  exitPrice: number;
}): Promise<{ ok: boolean; winnerClientId?: string; winnerNickname?: string }> {
  const sb = getSupabase();
  if (!sb || !(params.exitPrice > 0) || !(params.duel.entry_price && params.duel.entry_price > 0)) {
    return { ok: false };
  }

  const delta = params.exitPrice - params.duel.entry_price;
  const creatorWon =
    delta === 0
      ? false
      : params.duel.creator_side === "LONG"
      ? delta > 0
      : delta < 0;

  const winnerClientId =
    delta === 0
      ? "DRAW"
      : creatorWon
      ? params.duel.creator_client_id
      : params.duel.challenger_client_id ?? "DRAW";
  const winnerNickname =
    delta === 0
      ? "BERABERE"
      : creatorWon
      ? params.duel.creator_nickname
      : params.duel.challenger_nickname ?? "Rakip";

  const { error } = await sb
    .from("senet_duels")
    .update({
      exit_price: Number(params.exitPrice.toFixed(4)),
      status: "SETTLED",
      winner_client_id: winnerClientId,
      winner_nickname: winnerNickname,
      settled_at: new Date().toISOString(),
    })
    .eq("id", params.duel.id)
    .eq("status", "ACTIVE");

  if (error) return { ok: false };
  return { ok: true, winnerClientId, winnerNickname };
}

export function subscribeSenetDuels(onDuels: (rows: SenetDuelRow[]) => void): () => void {
  let alive = true;
  const refresh = async () => {
    const rows = await fetchSenetDuels(16);
    if (alive) onDuels(rows);
  };
  void refresh();

  const sb = getSupabase();
  if (!sb) return () => { alive = false; };

  const channel = sb
    .channel("senet_duels_live_v1")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "senet_duels" },
      () => void refresh()
    )
    .subscribe();

  return () => {
    alive = false;
    sb.removeChannel(channel);
  };
}
