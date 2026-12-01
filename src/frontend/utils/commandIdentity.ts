/**
 * A2 / S1 — Komut kimliği ve K3 çevrimdışı kuyruğu.
 *
 * - Oturum varsa `auth.uid()` döner.
 * - Oturum yoksa **bir kez** `signInAnonymously()` denenir (Supabase oturumu cihazda saklar),
 *   böylece misafir de gerçek bir uid taşır ve `user_id = auth.uid()` politikası geçer.
 * - Anonim oturum kurulamazsa oyun KİLİTLENMEZ: komut yerel kuyruğa girer ve kimlik
 *   geldiğinde sırayla gönderilir (K3).
 *
 * Hiçbir fonksiyon throw etmez; hata = `null` / `false`.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

const QUEUE_KEY = "tao.pendingCommands";
const QUEUE_MAX = 20;

export interface QueuedCommand {
  type: string;
  trader_id: string;
  message: string;
  payload: Record<string, unknown>;
  queued_ms: number;
}

let pending: Promise<string | null> | null = null;

async function anonymousUid(sb: SupabaseClient): Promise<string | null> {
  try {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) return null;
    return data?.session?.user?.id ?? data?.user?.id ?? null;
  } catch {
    return null;
  }
}

/** Komut sahibinin uid'i; anonim oturum dahil. Asla throw etmez. */
export function ensureCommandIdentity(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return Promise.resolve(null);
  if (!pending) {
    pending = (async () => {
      try {
        const { data } = await sb.auth.getSession();
        const existing = data?.session?.user?.id;
        if (existing) return existing;
      } catch {
        /* oturum okunamadı → anonime düş */
      }
      return anonymousUid(sb);
    })().catch(() => null);
  }
  return pending;
}

/** Oturum değiştiğinde (giriş/çıkış) yeniden çözümlensin. */
export function resetCommandIdentity(): void {
  pending = null;
}

export function readQueuedCommands(): QueuedCommand[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QueuedCommand[]) : [];
  } catch {
    return [];
  }
}

export function queueCommand(entry: QueuedCommand): void {
  try {
    localStorage.setItem(
      QUEUE_KEY,
      JSON.stringify([...readQueuedCommands(), entry].slice(-QUEUE_MAX))
    );
  } catch {
    /* depolama yok — komut sessizce kaybolmaz, çağıran false görür */
  }
}

/** Bekleyen komutları sırayla gönderir; ilk hatada kalanları korur. */
export async function flushQueuedCommands(userId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const queued = readQueuedCommands();
  if (queued.length === 0) return;
  const remaining = [...queued];
  while (remaining.length > 0) {
    const next = remaining[0];
    try {
      const { error } = await sb.from("events").insert({
        type: next.type,
        trader_id: next.trader_id,
        user_id: userId,
        message: next.message,
        payload: next.payload,
        processed: false,
      });
      if (error) break;
      remaining.shift();
    } catch {
      break;
    }
  }
  try {
    if (remaining.length === 0) localStorage.removeItem(QUEUE_KEY);
    else localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  } catch {
    /* yoksay */
  }
}
