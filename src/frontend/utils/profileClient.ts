/**
 * TODO-AUTH-002: `profiles` tablosuna erişen ince istemci.
 *
 * - Hiçbir çağrı throw ETMEZ: her yol `null` ya da `ProfileResult` döner.
 * - Yazma yalnız kendi satırına: `.eq("id", userId)` + RLS (`auth.uid() = id`) iki katman.
 * - Ortak simülasyon tablolarına (traders/debts/positions/events/equity_snapshots) dokunmaz.
 * - Bu modül yalnız TEMBEL chunk'tan import edilir; ana paket bütçesi korunur.
 */

import { getSupabase } from "./supabase";
import {
  PROFILE_TABLE,
  PlayerProfile,
  ProfileResult,
  describeProfileFailure,
  normalizeProfileNickname,
  parseProfileRow,
} from "./profileLogic";

export interface ProfileApi {
  /** Supabase anahtarları bu ortamda var mı? */
  readonly configured: boolean;
  getProfile(userId: string): Promise<PlayerProfile | null>;
  /** Takma adı kaydeder. Doğrulama başarısızsa Supabase'e HİÇ gitmez. */
  saveNickname(userId: string, nickname: string): Promise<ProfileResult>;
}

type ClientGetter = () => ReturnType<typeof getSupabase>;

export function createProfileApi(getClient: ClientGetter): ProfileApi {
  return {
    get configured() {
      return Boolean(getClient());
    },

    async getProfile(userId: string) {
      const client = getClient();
      if (!client || !userId) return null;
      try {
        const { data, error } = await client
          .from(PROFILE_TABLE)
          .select("id, nickname, avatar_url, provider, updated_at")
          .eq("id", userId)
          .maybeSingle();
        if (error || !data) return null;
        return parseProfileRow(data);
      } catch {
        return null;
      }
    },

    async saveNickname(userId: string, nickname: string) {
      const client = getClient();
      if (!client) {
        return { ok: false, error: "Supabase yapılandırılmadı — profil kaydedilemiyor." };
      }
      if (!userId) {
        return { ok: false, error: "Oturum bulunamadı — yeniden giriş yap." };
      }
      const check = normalizeProfileNickname(nickname);
      if (!check.ok) return check;
      try {
        const { data, error } = await client
          .from(PROFILE_TABLE)
          .update({ nickname: check.value })
          .eq("id", userId)
          .select("id")
          .maybeSingle();
        if (error) {
          // PostgrestError tipi `status` alanını taşımaz; çalışma zamanında gelebilir.
          const status = (error as { status?: unknown }).status;
          return {
            ok: false,
            error: describeProfileFailure({
              code: typeof error.code === "string" ? error.code : null,
              message: typeof error.message === "string" ? error.message : null,
              status: typeof status === "number" ? status : null,
            }),
          };
        }
        // RLS UPDATE politikası yoksa PostgREST 200 + BOŞ gövde döner: hata yok ama yazma da
        // yok. Bunu "başarı" saymak sahte başarı olurdu; satırın gerçekten döndüğünü doğrula.
        if (!data || (data as { id?: unknown }).id !== userId) {
          return {
            ok: false,
            error:
              "Profil kaydedilmedi — bu oturum için yazma izni yok. Çıkış yapıp yeniden giriş dene.",
          };
        }
        return { ok: true };
      } catch (err) {
        const record = (err ?? {}) as { message?: unknown };
        return {
          ok: false,
          error: describeProfileFailure({
            code: null,
            message: typeof record.message === "string" ? record.message : null,
            status: null,
          }),
        };
      }
    },
  };
}

/** Uygulamanın kullandığı tekil istemci (Supabase istemcisi zaten tembel). */
export const profileApi: ProfileApi = createProfileApi(() => getSupabase());
