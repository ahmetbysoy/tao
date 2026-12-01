/**
 * TODO-AUTH-001: Supabase Auth çekirdek mantığı — SAF ve DETERMİNİSTİK.
 *
 * Burada hiçbir ağ çağrısı, zamanlayıcı, `Math.random()` veya sahte kimlik üretimi yoktur.
 * Sadece "gerçek Supabase oturumu/ayarı ne anlama geliyor" sorusunun saf eşlemesi yapılır;
 * böylece hem tarayıcıda hem Node testlerinde birebir aynı davranış doğrulanabilir.
 */

import { AUTH_NICKNAME_MAX, AuthIdentity, AuthProviderId, AuthSettings } from "./authTypes";
import { describeAuthFailure } from "./authMessages";

export type { AuthIdentity, AuthProviderId, AuthSettings } from "./authTypes";
export { AUTH_NICKNAME_MAX } from "./authTypes";
export { identityInitials } from "./authTypes";

export const AUTH_REDIRECT_FALLBACK_PATH = "/";
export const AUTH_MAGIC_LINK_COOLDOWN_S = 60;
export const AUTH_AVATAR_URL_MAX = 500;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function firstNonEmptyString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
}

function normalizeOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * OAuth/magic-link dönüş adresini güvenli hale getirir.
 * - Aynı origin + path korunur, `#hash` ve `?query` atılır (token sızıntısı/loop önlenir).
 * - `javascript:`, `data:` veya `//baska-site` gibi hedefler sessizce kök yola düşer.
 */
export function sanitizeAuthRedirect(
  rawHref: string | null | undefined,
  allowedOrigin: string
): string {
  const base = normalizeOrigin(allowedOrigin);
  if (!base) return AUTH_REDIRECT_FALLBACK_PATH;
  if (!rawHref) return `${base}${AUTH_REDIRECT_FALLBACK_PATH}`;
  let parsed: URL;
  try {
    parsed = new URL(rawHref, base);
  } catch {
    return `${base}${AUTH_REDIRECT_FALLBACK_PATH}`;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return `${base}${AUTH_REDIRECT_FALLBACK_PATH}`;
  }
  if (parsed.origin !== base) return `${base}${AUTH_REDIRECT_FALLBACK_PATH}`;
  const path = parsed.pathname && parsed.pathname.startsWith("/") ? parsed.pathname : AUTH_REDIRECT_FALLBACK_PATH;
  return `${base}${path}`;
}

/** Basit ama dürüst e-posta kontrolü (sunucu doğrulamasının yerine geçmez). */
export function isValidEmail(raw: string): boolean {
  const value = raw.trim();
  if (value.length < 5 || value.length > 254) return false;
  if (/\s/.test(value)) return false;
  const parts = value.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain) return false;
  if (!domain.includes(".")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(value);
}

function sanitizeAvatarUrl(raw: string): string | null {
  if (!raw || raw.length > AUTH_AVATAR_URL_MAX) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function clampNickname(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed) return "Reis";
  return Array.from(collapsed).slice(0, AUTH_NICKNAME_MAX).join("").trim() || "Reis";
}

function providerFromAppMetadata(appMetadata: Record<string, unknown> | null): AuthProviderId {
  const raw = firstNonEmptyString(appMetadata?.provider, Array.isArray(appMetadata?.providers) ? appMetadata?.providers[0] : "");
  if (raw === "google") return "google";
  if (raw === "email") return "email";
  return raw ? "other" : "other";
}

/**
 * Supabase `User` nesnesini uygulama kimliğine çevirir.
 * Anonim (misafir) oturumlar HESAP SAYILMAZ → null döner; sahte kimlik üretilmez.
 */
export function resolveAuthIdentity(user: unknown): AuthIdentity | null {
  const record = asRecord(user);
  if (!record) return null;
  const id = firstNonEmptyString(record.id);
  if (!id) return null;
  if (record.is_anonymous === true) return null;

  const meta = asRecord(record.user_metadata);
  const appMeta = asRecord(record.app_metadata);
  const emailRaw = firstNonEmptyString(record.email);
  const email = isValidEmail(emailRaw) ? emailRaw : "";
  const emailLocal = email ? email.split("@")[0] : "";
  const nickname = clampNickname(
    firstNonEmptyString(meta?.full_name, meta?.name, meta?.user_name, meta?.preferred_username, emailLocal)
  );
  const avatarUrl = sanitizeAvatarUrl(
    firstNonEmptyString(meta?.avatar_url, meta?.picture, meta?.avatar)
  );

  return {
    id,
    email,
    nickname,
    avatarUrl,
    provider: providerFromAppMetadata(appMeta),
  };
}

/** GoTrue `/auth/v1/settings` yanıtını ayrıştırır; tanınmayan yanıtta null (bilinmiyor ≠ kapalı). */
export function parseAuthSettings(raw: unknown): AuthSettings | null {
  const record = asRecord(raw);
  if (!record) return null;
  const external = asRecord(record.external);
  if (!external) return null;
  return {
    emailEnabled: external.email === true,
    googleEnabled: external.google === true,
    signupDisabled: record.disable_signup === true,
  };
}

export type AuthCallbackKind = "none" | "error" | "code" | "tokens";

export interface AuthCallbackInfo {
  kind: AuthCallbackKind;
  message: string | null;
}

/**
 * Dönüş URL'sindeki OAuth/magic-link parametrelerini okur.
 * `#error=...` (OAuth reddi), `?code=` (PKCE) ve eski `#access_token=` biçimleri ayrılır.
 */
export function detectAuthCallback(search: string | null | undefined, hash: string | null | undefined): AuthCallbackInfo {
  const searchParams = new URLSearchParams((search ?? "").replace(/^\?/, ""));
  const hashParams = new URLSearchParams((hash ?? "").replace(/^#/, ""));

  const errorCode = firstNonEmptyString(
    hashParams.get("error_code"),
    searchParams.get("error_code"),
    hashParams.get("error"),
    searchParams.get("error")
  );
  const errorDescription = firstNonEmptyString(
    hashParams.get("error_description"),
    searchParams.get("error_description")
  );

  if (errorCode || errorDescription) {
    return {
      kind: "error",
      message: describeAuthFailure({ code: errorCode, message: errorDescription }),
    };
  }
  if (searchParams.get("code") || hashParams.get("code")) {
    return { kind: "code", message: null };
  }
  if (hashParams.get("access_token") || searchParams.get("access_token")) {
    return { kind: "tokens", message: null };
  }
  return { kind: "none", message: null };
}

export { describeAuthFailure, magicLinkNotice, GOOGLE_REDIRECT_NOTICE } from "./authMessages";
