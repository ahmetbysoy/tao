/**
 * TODO-AUTH-001: giriş hata/başarı metinleri (dürüst, Türkçe).
 *
 * Ayrı modülde tutulur: bu tablolar yalnız tembel yüklenen giriş chunk'ında yaşar,
 * ana paket bütçesini şişirmez.
 */

export interface AuthFailureInput {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}

const AUTH_FAILURE_MESSAGES: Array<{ match: RegExp; text: string }> = [
  {
    match: /over_email_send_rate_limit|over_request_rate_limit|email.*rate.?limit|too many requests/i,
    text: "Çok fazla bağlantı istendi. Supabase e-posta gönderimini saatlik sınırlıyor — birkaç dakika sonra tekrar dene.",
  },
  {
    match: /provider.*not enabled|provider_disabled|unsupported provider|validation_failed.*provider/i,
    text: "Google girişi bu Supabase projesinde henüz etkin değil. E-posta ile bağlanabilirsin.",
  },
  {
    match: /email_provider_disabled|email_address_invalid|validation_failed|invalid email/i,
    text: "E-posta adresi geçersiz görünüyor. Kontrol edip tekrar dene.",
  },
  {
    match: /access_denied|user denied|consent/i,
    text: "Giriş iptal edildi — Google izin ekranı tamamlanmadı.",
  },
  {
    match: /otp_expired|flow_state|invalid flow state|token has expired/i,
    text: "Giriş bağlantısının süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı iste.",
  },
  {
    match: /session_not_found|refresh_token_not_found|bad_jwt|invalid jwt/i,
    text: "Oturum bulunamadı. Yeniden giriş yap.",
  },
  {
    match: /signups not allowed|signup.*disabled/i,
    text: "Bu projede yeni e-posta kaydı kapalı — mevcut hesabınla giriş yap.",
  },
];

/**
 * Supabase hata kodunu/mesajını kullanıcıya gösterilecek dürüst Türkçe metne çevirir.
 * Hiçbir durumda "başarılı" izlenimi vermez; tanınmayan hatada gerçek mesaj korunur.
 */
export function describeAuthFailure(input: AuthFailureInput): string {
  const code = (input.code ?? "").trim();
  const message = (input.message ?? "").trim();
  const haystack = `${code} ${message}`.trim();

  if (input.status === 429 && !haystack) {
    return "Çok fazla istek gönderildi. Birkaç dakika sonra tekrar dene.";
  }
  for (const rule of AUTH_FAILURE_MESSAGES) {
    if (rule.match.test(haystack)) return rule.text;
  }
  if (message) {
    const short = message.length > 160 ? `${message.slice(0, 157)}...` : message;
    return `Giriş yapılamadı: ${short}`;
  }
  if (code) return `Giriş yapılamadı (kod: ${code}).`;
  return "Giriş yapılamadı. Lütfen tekrar dene.";
}

/** E-posta gönderildi bildirimi — YALNIZCA API `ok` döndürdüğünde kullanılır. */
export function magicLinkNotice(email: string): string {
  return `Giriş bağlantısı gönderildi: ${email}. Gelen kutunu (ve spam klasörünü) kontrol et — bağlantı 1 saat geçerli.`;
}

/** Google yönlendirmesi başladığında gösterilen dürüst ara durum (giriş tamamlandı demek değildir). */
export const GOOGLE_REDIRECT_NOTICE = "Google izin ekranına yönlendiriliyorsun…";
