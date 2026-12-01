/**
 * TODO-AUTH-001: kimlik sözleşmesi (tip + saf görsel yardımcılar).
 *
 * Bu modül ANA paket içinde kalır (HeroGate/App tipleri için); ağır oturum mantığı
 * `authSession.ts` / `authClient.ts` içinde ve tembel yüklenir.
 */

export type AuthProviderId = "google" | "email" | "other";

export interface AuthIdentity {
  /** `auth.users.id` — UUID. Oyun verisinin bağlanacağı tek gerçek anahtar. */
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string | null;
  provider: AuthProviderId;
}

export interface AuthSettings {
  emailEnabled: boolean;
  googleEnabled: boolean;
  signupDisabled: boolean;
}

export const AUTH_NICKNAME_MAX = 20;

/** Baş harfler: görünen ad → e-posta → "?". */
export function identityInitials(identity: AuthIdentity | null | undefined): string {
  if (!identity) return "?";
  const source = identity.nickname || identity.email;
  if (!source) return "?";
  const words = source.split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toLocaleUpperCase("tr-TR");
  }
  return source.slice(0, 2).toLocaleUpperCase("tr-TR");
}

/** Sağlayıcı etiketi (UI). */
export function authProviderLabel(provider: AuthProviderId | null | undefined): string {
  if (provider === "google") return "GOOGLE HESABI";
  if (provider === "email") return "E-POSTA HESABI";
  return "HESAP";
}
