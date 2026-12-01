/**
 * TODO-AUTH-001: Supabase Auth istemcisi (ince sarmalayıcı).
 *
 * Kurallar:
 * - Hiçbir çağrı throw etmez; her sonuç `AuthResult` olarak döner (UI asla "sessiz başarı" göstermez).
 * - Kimlik üretilmez: oturum yoksa `null` döner.
 * - Yeni veri hattı/polling yok: oturum akışı Supabase'in `onAuthStateChange` aboneliğidir.
 * - `createAuthApi` bir istemci getter'ı alır; testler sahte bir istemci enjekte edebilir.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase, getSupabaseConfig } from "./supabase";
import {
  AuthIdentity,
  AuthSettings,
  describeAuthFailure,
  isValidEmail,
  parseAuthSettings,
  resolveAuthIdentity,
} from "./authSession";

export type AuthResult = { ok: true } | { ok: false; error: string };

export interface AuthApi {
  /** Supabase env değişkenleri mevcut mu? (değilse giriş dürüstçe kapalıdır) */
  configured: boolean;
  getSession(): Promise<AuthIdentity | null>;
  /** Abonelikten çıkma fonksiyonu döner. */
  observe(next: (identity: AuthIdentity | null) => void): () => void;
  signInWithGoogle(redirectTo: string): Promise<AuthResult>;
  sendMagicLink(email: string, redirectTo: string): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
  /**
   * Sağlayıcı durumu; okunamazsa null (bilinmiyor ≠ kapalı).
   * `force: true` 5 dakikalık önbelleği atlar (panel her açılışta tazeler).
   */
  getSettings(options?: AuthSettingsOptions): Promise<AuthSettings | null>;
}

export const AUTH_NOT_CONFIGURED =
  "Supabase yapılandırılmadı — giriş şu an kullanılamıyor, misafir olarak devam edebilirsin.";

export interface AuthSettingsOptions {
  /** Önbelleği atla ve sağlayıcı durumunu sunucudan yeniden oku. */
  force?: boolean;
}

const AUTH_SETTINGS_TTL_MS = 5 * 60_000;
let settingsCache: { value: AuthSettings | null; atMs: number } | null = null;

type ClientGetter = () => SupabaseClient | null;

function errorFrom(error: unknown): AuthResult {
  const record = (error ?? {}) as { code?: unknown; message?: unknown; status?: unknown };
  return {
    ok: false,
    error: describeAuthFailure({
      code: typeof record.code === "string" ? record.code : null,
      message: typeof record.message === "string" ? record.message : null,
      status: typeof record.status === "number" ? record.status : null,
    }),
  };
}

export function createAuthApi(getClient: ClientGetter): AuthApi {
  return {
    get configured() {
      return Boolean(getSupabaseConfig());
    },

    async getSession() {
      const client = getClient();
      if (!client) return null;
      try {
        const { data, error } = await client.auth.getSession();
        if (error) return null;
        return resolveAuthIdentity(data.session?.user ?? null);
      } catch {
        return null;
      }
    },

    observe(next) {
      const client = getClient();
      if (!client) return () => {};
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        next(resolveAuthIdentity(session?.user ?? null));
      });
      const subscription = data?.subscription;
      return () => {
        subscription?.unsubscribe();
      };
    },

    async signInWithGoogle(redirectTo) {
      const client = getClient();
      if (!client) return { ok: false, error: AUTH_NOT_CONFIGURED };
      try {
        const { error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo,
            queryParams: { prompt: "select_account" },
          },
        });
        if (error) return errorFrom(error);
        return { ok: true };
      } catch (err) {
        return errorFrom(err);
      }
    },

    async sendMagicLink(email, redirectTo) {
      const client = getClient();
      if (!client) return { ok: false, error: AUTH_NOT_CONFIGURED };
      const normalized = email.trim().toLowerCase();
      if (!isValidEmail(normalized)) {
        return { ok: false, error: "E-posta adresi geçersiz görünüyor. Kontrol edip tekrar dene." };
      }
      try {
        const { error } = await client.auth.signInWithOtp({
          email: normalized,
          options: {
            emailRedirectTo: redirectTo,
            // Yeni oyuncu tek tıkla hesap açar; aynı e-posta VARSA Supabase yeni hesap
            // oluşturmaz, yalnızca giriş bağlantısı yollar (hesap birleştirme yapılmaz).
            shouldCreateUser: true,
          },
        });
        if (error) return errorFrom(error);
        return { ok: true };
      } catch (err) {
        return errorFrom(err);
      }
    },

    async signOut() {
      const client = getClient();
      if (!client) return { ok: false, error: AUTH_NOT_CONFIGURED };
      try {
        const { error } = await client.auth.signOut();
        if (error) {
          // Oturum zaten yoksa çıkış başarısız değildir.
          if (/session.?missing|session_not_found/i.test(`${error.name ?? ""} ${error.message ?? ""}`)) {
            return { ok: true };
          }
          return errorFrom(error);
        }
        return { ok: true };
      } catch (err) {
        return errorFrom(err);
      }
    },

    async getSettings(options?: AuthSettingsOptions) {
      const config = getSupabaseConfig();
      if (!config) return null;
      if (!options?.force && settingsCache && Date.now() - settingsCache.atMs < AUTH_SETTINGS_TTL_MS) {
        return settingsCache.value;
      }
      try {
        const res = await fetch(`${config.url}/auth/v1/settings`, {
          headers: { apikey: config.anonKey },
        });
        if (!res.ok) {
          settingsCache = { value: null, atMs: Date.now() };
          return null;
        }
        const parsed = parseAuthSettings(await res.json());
        settingsCache = { value: parsed, atMs: Date.now() };
        return parsed;
      } catch {
        settingsCache = { value: null, atMs: Date.now() };
        return null;
      }
    },
  };
}

/** Uygulamanın kullandığı tekil istemci (lazy: `getSupabase()` modül yüklenirken çağrılmaz). */
export const authApi: AuthApi = createAuthApi(() => getSupabase());
