/**
 * TODO-AUTH-001: HeroGate hesap şeridi (tembel chunk).
 *
 * HeroGate ilk açılışta yalnız ince bir iskelet gösterir; hesap/giriş arayüzünün tamamı
 * burada yaşar ve ayrı pakette yüklenir (ana JS bütçesi korunur).
 */

import React, { Suspense, useEffect, useState } from "react";
import { Pencil, ShieldAlert } from "lucide-react";
import { hapticShort } from "../utils/haptics";
import { AuthIdentity, AuthSettings, authProviderLabel, identityInitials } from "../utils/authTypes";
import { AuthGate } from "./AuthGate";
import type { AuthApi } from "../utils/authClient";
import type { ProfileApi } from "../utils/profileClient";
import { PROFILE_NICKNAME_MAX } from "../utils/profileLogic";
import { usePlayerProfile } from "../utils/usePlayerProfile";

export interface HeroAccountStripProps {
  identity: AuthIdentity | null;
  settings: AuthSettings | null;
  configured: boolean;
  status: "loading" | "ready";
  /** Testler/önizleme için enjekte edilebilir Auth API (varsayılan: gerçek Supabase). */
  api?: AuthApi;
  /**
   * Panel her açıldığında sağlayıcı durumunu önbelleği atlayarak tazeler
   * (`useAuthSession().refreshSettings`). Supabase'de Google sonradan açılırsa buton açılır.
   */
  onRefreshSettings?: () => void | Promise<unknown>;
  /** Testler/önizleme için enjekte edilebilir profil API'si (varsayılan: tembel Supabase). */
  profileApi?: ProfileApi;
  onSignOut?: () => void | Promise<void>;
  onGuestContinue?: () => void;
}

export const HeroAccountStrip: React.FC<HeroAccountStripProps> = ({
  identity,
  settings,
  configured,
  status,
  api,
  onRefreshSettings,
  profileApi,
  onSignOut,
  onGuestContinue,
}) => {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [mode, setMode] = useState<"choose" | "email">("choose");
  const [autoStart, setAutoStart] = useState<"google" | null>(null);
  const [signOutBusy, setSignOutBusy] = useState(false);

  // TODO-AUTH-002: profil kaydı (takma ad) — tembel istemci, polling yok.
  const { profile, loadError, saving, saveNickname } = usePlayerProfile(
    identity?.id ?? null,
    profileApi
  );
  const displayedNickname = profile?.nickname ?? identity?.nickname ?? "";

  // Gerçek oturum gelince panel kendiliğinden kapanır.
  useEffect(() => {
    if (identity) setOpen(false);
  }, [identity]);

  // Oturum kapanınca yarım kalan düzenleme durumu temizlenir.
  useEffect(() => {
    if (!identity) {
      setEditing(false);
      setDraft("");
      setEditError(null);
    }
  }, [identity]);

  const startEditing = () => {
    hapticShort();
    setDraft(displayedNickname);
    setEditError(null);
    setEditing(true);
  };

  const submitNickname = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (saving) return;
    setEditError(null);
    const result = await saveNickname(draft);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    hapticShort();
    setEditing(false);
  };

  const openPanel = (nextMode: "choose" | "email", auto: "google" | null = null) => {
    hapticShort();
    setMode(nextMode);
    setAutoStart(auto);
    setOpen(true);
    // Sağlayıcı durumu bayatlamasın: her açılışta önbelleği atlayarak yeniden oku.
    void onRefreshSettings?.();
  };

  const handleSignOut = async () => {
    if (!onSignOut || signOutBusy) return;
    hapticShort();
    setSignOutBusy(true);
    try {
      await onSignOut();
    } finally {
      setSignOutBusy(false);
    }
  };

  // Google yalnızca sunucu açıkça `true` dediğinde etkin: `false` ya da bilinmiyor (null) ⇒ kapalı.
  const googleReady = configured && settings?.googleEnabled === true;
  // E-posta, durum okunamadığında da açık: Magic Link sunucuda varsayılan açık, kapalıysa API
  // gerçek hatayı döndürür ve panel bunu dürüstçe gösterir (sahte başarı yok).
  const emailReady = configured && settings?.emailEnabled !== false;

  return (
    <div
      data-testid="hero-account"
      className="mx-auto max-w-2xl rounded-2xl border border-zinc-800/90 bg-black/72 px-2.5 py-1.5 shadow-xl backdrop-blur-md"
    >
      {identity ? (
        editing ? (
        <form
          data-testid="profile-editor"
          onSubmit={submitNickname}
          className="flex flex-col gap-1.5"
        >
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 font-mono text-[9px] font-black tracking-[0.14em] text-zinc-400 uppercase">
              Takma ad
            </span>
            <input
              data-testid="profile-nickname-input"
              value={draft}
              maxLength={PROFILE_NICKNAME_MAX}
              onChange={(ev) => setDraft(ev.target.value)}
              aria-label="Takma ad"
              autoFocus
              className="min-w-0 flex-1 rounded-lg border border-amber-500/45 bg-black/60 px-2 py-1.5 font-display text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              data-testid="profile-save-btn"
              disabled={saving}
              className="min-h-[34px] shrink-0 cursor-pointer rounded-lg border border-emerald-500/55 bg-emerald-600/20 px-2.5 font-mono text-[10px] font-black text-emerald-200 transition hover:bg-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "KAYDEDİLİYOR..." : "KAYDET"}
            </button>
            <button
              type="button"
              data-testid="profile-cancel-btn"
              onClick={() => {
                setEditing(false);
                setEditError(null);
              }}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center rounded-lg border border-zinc-700 bg-black/60 px-2.5 font-mono text-[10px] font-bold text-zinc-300 transition hover:text-white"
            >
              İPTAL
            </button>
          </div>
          {editError && (
            <div
              data-testid="profile-error"
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-950/40 px-2 py-1 text-[10px] leading-snug text-red-200"
            >
              {editError}
            </div>
          )}
        </form>
        ) : (
        <div
          data-testid="hero-account-signed-in"
          data-account-provider={identity.provider}
          data-profile-source={profile ? "cloud" : "local"}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/50 bg-emerald-950/60">
            {identity.avatarUrl ? (
              <img
                src={identity.avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-xs font-black text-emerald-200">
                {identityInitials(identity)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-testid="profile-nickname"
                className="truncate font-display text-xs font-black text-white"
              >
                {displayedNickname}
              </span>
              <span className="rounded border border-emerald-500/50 bg-emerald-500/12 px-1 py-0.5 font-mono text-[9px] font-bold tracking-wider text-emerald-300 uppercase">
                {authProviderLabel(identity.provider)}
              </span>
              {!profile && (
                <span
                  data-testid="profile-fallback-chip"
                  title={loadError ?? "Profil kaydı yok — yerel takma ad kullanılıyor."}
                  className="rounded border border-zinc-600/70 bg-zinc-800/60 px-1 py-0.5 font-mono text-[9px] font-bold tracking-wider text-zinc-300 uppercase"
                >
                  Yerel ad
                </span>
              )}
            </div>
            <div className="truncate font-mono text-[10px] text-zinc-400">
              {identity.email || "e-posta yok"}
            </div>
          </div>
          <button
            type="button"
            data-testid="profile-edit-btn"
            aria-label="Takma adı düzenle"
            title="Takma adı düzenle"
            onClick={startEditing}
            className="inline-flex min-h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 bg-black/60 text-zinc-300 transition hover:border-amber-500/60 hover:text-amber-200"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="hero-signout-btn"
            disabled={signOutBusy}
            onClick={handleSignOut}
            className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center rounded-lg border border-zinc-700 bg-black/60 px-2.5 font-mono text-[10px] font-bold text-zinc-300 transition hover:border-red-500/60 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {signOutBusy ? "ÇIKIYOR..." : "ÇIKIŞ"}
          </button>
        </div>
        )
      ) : open ? (
        <AuthGate
          api={api}
          configured={configured}
          settings={settings}
          initialMode={mode}
          autoStart={autoStart}
          onGuestContinue={() => {
            setOpen(false);
            onGuestContinue?.();
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : status === "loading" ? (
        <div
          data-testid="hero-account-checking"
          className="py-1 text-center font-mono text-[11px] text-zinc-400"
        >
          Oturum kontrol ediliyor…
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <span
            title="Misafir girişi açık — o durumda 6. koltuk ilerlemesi yalnızca bu cihazda kalır."
            className="hidden shrink-0 items-center gap-1 font-mono text-[9px] font-black tracking-[0.14em] text-zinc-400 uppercase sm:inline-flex"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            Hesap
          </span>
          <button
            type="button"
            data-testid="hero-auth-google"
            data-provider-state={
              !configured ? "unconfigured" : googleReady ? "enabled" : settings === null ? "unknown" : "disabled"
            }
            title={
              !configured
                ? "Supabase anahtarları yok — giriş kapalı."
                : googleReady
                  ? "Google ile devam et"
                  : settings === null
                    ? "Google sağlayıcı durumu doğrulanamadı — buton kapalı. E-posta ile bağlanabilirsin."
                    : "Google sağlayıcısı henüz etkin değil — e-posta ile bağlanabilirsin."
            }
            disabled={!googleReady}
            onClick={() => openPanel("choose", "google")}
            className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 font-display text-[11px] font-black tracking-wide uppercase transition ${
              googleReady
                ? "cursor-pointer border-white/25 bg-white text-zinc-900 hover:brightness-95 active:scale-[0.99]"
                : "cursor-not-allowed border-zinc-800 bg-zinc-900/70 text-zinc-500"
            }`}
          >
            Google ile devam et
          </button>
          <button
            type="button"
            data-testid="hero-auth-email"
            disabled={!emailReady}
            onClick={() => openPanel("email")}
            className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 font-mono text-[10px] font-black tracking-wide uppercase transition ${
              emailReady
                ? "cursor-pointer border-amber-500/55 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20 active:scale-[0.99]"
                : "cursor-not-allowed border-zinc-800 bg-zinc-900/70 text-zinc-500"
            }`}
          >
            E-posta ile bağlan
          </button>
        </div>
      )}
    </div>
  );
};

export const HeroAccountStripLazy: React.FC<HeroAccountStripProps> = (props) => (
  <Suspense
    fallback={
      <div
        data-testid="hero-account-skeleton"
        className="mx-auto h-[52px] max-w-2xl rounded-2xl border border-zinc-800/90 bg-black/60"
      />
    }
  >
    <HeroAccountStrip {...props} />
  </Suspense>
);
