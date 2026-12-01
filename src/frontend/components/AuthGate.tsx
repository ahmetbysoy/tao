/**
 * TODO-AUTH-001: gerçek hesap giriş kapısı (Supabase Auth).
 *
 * - Google OAuth 2.0 birincil yol, e-posta Magic Link alternatif.
 * - Sağlayıcı kapalıysa buton DÜRÜSTÇE devre dışı bırakılır (sahte "başarılı giriş" yok).
 * - Başarı mesajı yalnızca Supabase çağrısı `ok` döndürdüğünde gösterilir.
 * - Misafir olarak devam her zaman mümkündür; oyun verisi hesaba bağlanmaz.
 *
 * Bu bileşen `React.lazy` ile ayrı chunk'ta yüklenir (ana paket bütçesi korunur).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Loader2, Mail, ShieldCheck, X } from "lucide-react";
import { hapticShort } from "../utils/haptics";
import { AuthApi, authApi as defaultAuthApi } from "../utils/authClient";
import {
  AUTH_MAGIC_LINK_COOLDOWN_S,
  AuthSettings,
  GOOGLE_REDIRECT_NOTICE,
  detectAuthCallback,
  isValidEmail,
  magicLinkNotice,
  sanitizeAuthRedirect,
} from "../utils/authSession";

export interface AuthGateProps {
  api?: AuthApi;
  settings?: AuthSettings | null;
  configured?: boolean;
  initialError?: string | null;
  onGuestContinue: () => void;
  onDismiss?: () => void;
  /** Panel açıldığında e-posta formunu hazırla. */
  initialMode?: "choose" | "email";
  /** Panel açılır açılmaz Google akışını başlat (tek tık davranışı). */
  autoStart?: "google" | null;
  /** Testler ve önizleme için dönüş adresi üreticisi. */
  redirectOrigin?: string;
}

type Busy = "google" | "email" | null;

/** Google "G" işareti (marka rehberine uygun 4 renkli glif, harici istek yok). */
const GoogleGlyph: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.4 5.4 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.7 0 3.99 2.47 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
    />
  </svg>
);

export const AuthGate: React.FC<AuthGateProps> = ({
  api = defaultAuthApi,
  settings = null,
  configured,
  initialError = null,
  onGuestContinue,
  onDismiss,
  initialMode = "choose",
  autoStart = null,
  redirectOrigin,
}) => {
  const [mode, setMode] = useState<"choose" | "email">(initialMode);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const autoStartedRef = useRef(false);

  const isConfigured = configured ?? api.configured;
  // "Bilinmiyor" (settings === null) KAPALI sayılır: Google yalnızca sunucu `true` derken açılır.
  // Böylece sağlayıcı durumu okunamadığında kullanıcıya çalışmayan bir buton sunulmaz.
  const googleEnabled = settings?.googleEnabled ?? null;
  const googleReady = isConfigured && googleEnabled === true;
  const emailEnabled = settings?.emailEnabled ?? null;
  // E-posta yolu, sağlayıcı durumu okunamadığında bile açık kalır: Magic Link sunucuda
  // varsayılan olarak açıktır ve kapalıysa API gerçek hatayı döndürür (sahte başarı yok).
  const emailReady = isConfigured && emailEnabled !== false;

  const redirectTo = useMemo(() => {
    const origin =
      redirectOrigin ??
      (typeof window !== "undefined" ? window.location.origin : "");
    return sanitizeAuthRedirect("/", origin);
  }, [redirectOrigin]);

  // Dönüş URL'sindeki gerçek hata (OAuth reddi / süresi dolmuş bağlantı) dürüstçe gösterilir.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const callback = detectAuthCallback(window.location.search, window.location.hash);
    if (callback.kind === "error" && callback.message) {
      setError(callback.message);
    }
  }, []);

  // Tek seferlik bekleme sayacı (tekrar eden interval YOK).
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setTimeout(() => setCooldownLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownLeft]);

  useEffect(() => {
    if (mode === "email") emailRef.current?.focus();
  }, [mode]);

  const handleGoogle = async () => {
    if (busy || !googleReady) return;
    hapticShort();
    setError(null);
    setNotice(null);
    setBusy("google");
    const result = await api.signInWithGoogle(redirectTo);
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(GOOGLE_REDIRECT_NOTICE);
  };

  // Tek tık: panel açılır açılmaz Google akışı başlar (aynı kod yolu, ikinci kopya yok).
  useEffect(() => {
    if (autoStart !== "google" || autoStartedRef.current) return;
    if (!googleReady) return;
    autoStartedRef.current = true;
    void handleGoogle();
    // handleGoogle her render'da yeniden üretilir; kasıtlı olarak yalnız ilk açılışta çalışır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, googleReady]);

  const handleMagicLink = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (busy || cooldownLeft > 0 || !emailReady) return;
    const value = email.trim().toLowerCase();
    if (!isValidEmail(value)) {
      setError("Geçerli bir e-posta adresi gir (örn. reis@mahalle.com).");
      setNotice(null);
      return;
    }
    hapticShort();
    setError(null);
    setNotice(null);
    setBusy("email");
    const result = await api.sendMagicLink(value, redirectTo);
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(magicLinkNotice(value));
    setCooldownLeft(AUTH_MAGIC_LINK_COOLDOWN_S);
  };

  const providerNote = !isConfigured
    ? "Supabase anahtarları bu ortamda yok — giriş kapalı, misafir girişi açık."
    : googleEnabled === false
    ? "Google sağlayıcısı Supabase projesinde henüz etkin değil. E-posta ile bağlanabilirsin."
    : googleEnabled === null
    ? "Google sağlayıcı durumu doğrulanamadı — buton kapalı tutuldu. E-posta ile bağlanabilirsin."
    : emailEnabled === false
    ? "E-posta sağlayıcısı kapalı görünüyor — Google ile devam et."
    : null;

  return (
    <div
      data-testid="auth-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
      className="relative w-full overflow-hidden rounded-2xl border border-amber-500/45 bg-gradient-to-b from-[#150e07]/97 via-[#0b0a0d]/97 to-black/97 p-4 text-left shadow-[0_18px_60px_rgba(0,0,0,0.65)] backdrop-blur-md sm:p-5"
    >
      {onDismiss && (
        <button
          type="button"
          data-testid="auth-close"
          aria-label="Giriş ekranını kapat"
          onClick={() => {
            hapticShort();
            onDismiss();
          }}
          className="absolute top-2.5 right-2.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-black/60 text-zinc-400 transition hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="flex items-center gap-2 pr-9 text-[10px] font-black tracking-[0.18em] text-amber-300 uppercase">
        <ShieldCheck className="h-3.5 w-3.5" />
        TAO · Gerçek Hesap · Supabase Auth
      </div>

      <h2
        id="auth-gate-title"
        className="font-display mt-1.5 text-xl leading-tight font-black tracking-tight text-white sm:text-2xl"
      >
        Yeraltı Kahvehanesine Hoş Geldin
      </h2>
      <p className="mt-1 text-[11px] leading-snug text-zinc-300 sm:text-xs">
        Hesabını seç, masandaki yerini al. Giriş yaptığında 6. koltuk ilerlemen bu hesaba
        bağlanır ve her cihazdan devam eder.
      </p>

      {providerNote && (
        <div
          data-testid="auth-provider-note"
          className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-950/35 px-2.5 py-1.5 text-[10px] leading-snug text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
          <span>{providerNote}</span>
        </div>
      )}

      <div className="mt-3 space-y-2">
        <button
          type="button"
          data-testid="auth-google-btn"
          data-provider-state={
            !isConfigured
              ? "unconfigured"
              : googleReady
                ? "enabled"
                : googleEnabled === null
                  ? "unknown"
                  : "disabled"
          }
          disabled={!googleReady || busy !== null}
          onClick={handleGoogle}
          className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border px-3 font-display text-sm font-black tracking-wide uppercase transition ${
            !googleReady
              ? "cursor-not-allowed border-zinc-800 bg-zinc-900/70 text-zinc-500"
              : "cursor-pointer border-white/25 bg-white text-zinc-900 hover:brightness-95 active:scale-[0.99]"
          }`}
        >
          {busy === "google" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <GoogleGlyph className="h-4 w-4" />
          )}
          Google ile devam et
        </button>

        <div className="flex items-center gap-2 text-[10px] font-bold tracking-widest text-zinc-500 uppercase">
          <span className="h-px flex-1 bg-zinc-800" />
          veya
          <span className="h-px flex-1 bg-zinc-800" />
        </div>

        {mode === "choose" ? (
          <button
            type="button"
            data-testid="auth-email-open"
            onClick={() => {
              hapticShort();
              setMode("email");
              setError(null);
            }}
            disabled={!emailReady}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 font-mono text-[11px] font-black tracking-wide uppercase transition ${
              !emailReady
                ? "cursor-not-allowed border-zinc-800 bg-zinc-900/70 text-zinc-500"
                : "cursor-pointer border-amber-500/55 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            E-posta ile devam et (şifresiz bağlantı)
          </button>
        ) : (
          <form onSubmit={handleMagicLink} className="space-y-2" data-testid="auth-email-form">
            <label
              htmlFor="auth-email-input"
              className="block font-mono text-[10px] font-bold tracking-wider text-zinc-400 uppercase"
            >
              E-posta adresin
            </label>
            <div className="flex gap-1.5">
              <input
                id="auth-email-input"
                ref={emailRef}
                data-testid="auth-email-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
                placeholder="reis@mahalle.com"
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black/70 px-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
              />
              <button
                type="submit"
                data-testid="auth-email-submit"
                disabled={busy !== null || cooldownLeft > 0}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border px-3 font-mono text-[11px] font-black uppercase transition ${
                  busy !== null || cooldownLeft > 0
                    ? "cursor-not-allowed border-zinc-800 bg-zinc-900 text-zinc-500"
                    : "cursor-pointer border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                }`}
              >
                {busy === "email" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                {cooldownLeft > 0 ? `BEKLE ${cooldownLeft}s` : "BAĞLANTI GÖNDER"}
              </button>
            </div>
            <p className="font-mono text-[10px] leading-snug text-zinc-500">
              Şifre yok: e-postana gelen tek kullanımlık bağlantıya tıklayınca giriş yapmış olursun.
              Bağlantı 1 saat geçerlidir.
            </p>
          </form>
        )}

        {error && (
          <div
            role="alert"
            data-testid="auth-error"
            className="flex items-start gap-1.5 rounded-lg border border-red-500/50 bg-red-950/45 px-2.5 py-1.5 text-[10px] leading-snug text-red-100"
          >
            <AlertTriangle className="mt-[1px] h-3 w-3 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {notice && !error && (
          <div
            data-testid="auth-notice"
            className="flex items-start gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/40 px-2.5 py-1.5 text-[10px] leading-snug text-emerald-100"
          >
            <Mail className="mt-[1px] h-3 w-3 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col items-center gap-1 border-t border-zinc-800/80 pt-2.5">
        <button
          type="button"
          data-testid="auth-guest-btn"
          onClick={() => {
            hapticShort();
            onGuestContinue();
          }}
          className="cursor-pointer rounded-lg px-2 py-1 font-mono text-[11px] font-bold text-zinc-400 underline decoration-dotted underline-offset-2 transition hover:text-amber-200"
        >
          Misafir olarak devam et
        </button>
        <p className="text-center font-mono text-[9px] leading-snug text-zinc-600">
          Misafirde 6. koltuk ilerlemesi yalnızca bu cihazda kalır; hesap açınca taşınır (AUTH-003).
        </p>
      </div>
    </div>
  );
};
