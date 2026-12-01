/**
 * TODO-AUTH-002: profil katmanının SAF karar modülü.
 *
 * Ağ yok, zamanlayıcı yok, rastgelelik yok: aynı girdi her zaman aynı çıktıyı verir.
 * Supabase'e yazılacak takma adın kuralı ile `profiles` satırının okunma kuralı burada.
 */

export const PROFILE_NICKNAME_MIN = 2;
export const PROFILE_NICKNAME_MAX = 20;
export const PROFILE_TABLE = "profiles";
/** Sütun yetkileriyle birebir: fazlası istenirse PostgREST `42501` verir. */
export const PROFILE_SELECT_COLUMNS = "id, nickname, avatar_url";

/**
 * İstemcinin görebildiği profil alanları — SÜTUN yetkileriyle birebir aynı:
 * `id`, `nickname`, `avatar_url`. `provider`, `locale`, `created_at`, `updated_at` sunucuda
 * durur ama anon/authenticated rollerine SELECT yetkisi verilmez (AUTH-002 inceleme düzeltmesi).
 */
export interface PlayerProfile {
  id: string;
  nickname: string;
  avatarUrl: string | null;
}

export type ProfileResult = { ok: true } | { ok: false; error: string };

export type NicknameCheck = { ok: true; value: string } | { ok: false; error: string };

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Takma adı kanonik hale getirir: boşlukları sadeleştirir, kırpar, 20 kod noktasına indirir.
 *
 * Not: 20 kod noktasına kırpma Türkçe karakterleri bozmaz (`Array.from` kod noktası sayar,
 * `slice` UTF-16 birimi sayar; emoji/aksansız harf farkı burada önemli).
 */
export function normalizeProfileNickname(raw: unknown): NicknameCheck {
  if (typeof raw !== "string") {
    return { ok: false, error: "Takma ad metin olmalı." };
  }
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (CONTROL_CHARS.test(raw.replace(/\s+/g, " "))) {
    return { ok: false, error: "Takma adda görünmez karakter olamaz." };
  }
  const clamped = Array.from(collapsed).slice(0, PROFILE_NICKNAME_MAX).join("").trim();
  if (clamped.length < PROFILE_NICKNAME_MIN) {
    return {
      ok: false,
      error: `Takma ad en az ${PROFILE_NICKNAME_MIN} karakter olmalı.`,
    };
  }
  return { ok: true, value: clamped };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/** Yalnız https avatarlar kabul edilir (javascript:/data:/http: reddedilir). */
function sanitizeAvatar(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  return /^https:\/\/[^\s]+$/i.test(value) ? value : null;
}

/**
 * `profiles` satırını okur. Geçersiz satır `null` döner — "profil yok" ile "profil bozuk"
 * aynı şekilde ele alınır ve arayüz yerel takma ada düşer (sahte profil uydurulmaz).
 */
export function parseProfileRow(raw: unknown): PlayerProfile | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!id) return null;
  const nickname = normalizeProfileNickname(row.nickname);
  if (!nickname.ok) return null;
  return {
    id,
    nickname: nickname.value,
    avatarUrl: sanitizeAvatar(row.avatar_url),
  };
}

/** Supabase/PostgREST hatalarını dürüst Türkçe metne çevirir. */
export function describeProfileFailure(input: {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}): string {
  const code = (input.code ?? "").toLowerCase();
  const message = (input.message ?? "").toLowerCase();
  if (input.status === 401 || input.status === 403 || code === "42501" || message.includes("row-level security")) {
    return "Bu hesap için profil yazma izni yok — oturumu yenileyip tekrar dene.";
  }
  if (code === "23514" || message.includes("profiles_nickname")) {
    return "Takma ad kurallara uymuyor (2-20 karakter, görünmez karakter yok).";
  }
  if (code === "23503" || message.includes("foreign key")) {
    return "Hesap kaydı bulunamadı — çıkış yapıp yeniden giriş yapmayı dene.";
  }
  if (code === "pgrst116" || message.includes("0 rows")) {
    return "Profil kaydı henüz oluşmamış — birkaç saniye sonra tekrar dene.";
  }
  if (input.status === 0 || message.includes("failed to fetch") || message.includes("network")) {
    return "Sunucuya ulaşılamadı — bağlantını kontrol edip tekrar dene.";
  }
  return "Profil kaydedilemedi — birazdan tekrar dene.";
}
