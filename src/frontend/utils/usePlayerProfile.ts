/**
 * TODO-AUTH-002: oturum açıkken `profiles` kaydını yükleyen küçük hook.
 *
 * - Profil istemcisi TEMBEL yüklenir (`import("./profileClient")`): Supabase istemcisi ve
 *   sorgu kodu, giriş yapılmamış ziyaretçinin ilk yüklemesine girmez.
 * - Yalnız kimlik değiştiğinde okur (polling/interval yok).
 * - Profil yoksa/okunamazsa `profile = null` olur ve arayüz YEREL takma ada düşer; sahte
 *   profil uydurulmaz, hata sessizce yutulmaz (`loadError`).
 * - `saveNickname` önce yerelde doğrular; geçersizse Supabase'e hiç gitmez.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProfileApi } from "./profileClient";
import { PlayerProfile, ProfileResult, normalizeProfileNickname } from "./profileLogic";

export type ProfileStatus = "idle" | "loading" | "ready";

export interface PlayerProfileState {
  status: ProfileStatus;
  profile: PlayerProfile | null;
  /** Profil yükleme hatası (varsa) — sessizce yutulmaz. */
  loadError: string | null;
  saving: boolean;
  saveNickname: (value: string) => Promise<ProfileResult>;
}

export function usePlayerProfile(userId: string | null, injected?: ProfileApi): PlayerProfileState {
  const [status, setStatus] = useState<ProfileStatus>("idle");
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [api, setApi] = useState<ProfileApi | null>(injected ?? null);
  const activeIdRef = useRef<string | null>(userId);

  // İstemci: enjekte edilmediyse tembel yükle (ana/ilk paket bütçesi korunur).
  useEffect(() => {
    if (injected) {
      setApi(injected);
      return;
    }
    let active = true;
    void import("./profileClient")
      .then((mod) => {
        if (active) setApi(mod.profileApi);
      })
      .catch(() => {
        if (active) setLoadError("Profil istemcisi yüklenemedi — yerel takma ad kullanılıyor.");
      });
    return () => {
      active = false;
    };
  }, [injected]);

  useEffect(() => {
    activeIdRef.current = userId;
    if (!userId || !api) {
      setProfile(null);
      setLoadError(null);
      setStatus("idle");
      return;
    }
    let active = true;
    setStatus("loading");
    setLoadError(null);
    void api
      .getProfile(userId)
      .then((found) => {
        if (!active) return;
        setProfile(found);
        setLoadError(found ? null : "Profil kaydı bulunamadı — yerel takma ad kullanılıyor.");
        setStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setProfile(null);
        setLoadError("Profil okunamadı — yerel takma ad kullanılıyor.");
        setStatus("ready");
      });
    return () => {
      active = false;
    };
  }, [api, userId]);

  const saveNickname = useCallback(
    async (value: string): Promise<ProfileResult> => {
      const id = activeIdRef.current;
      if (!id) return { ok: false, error: "Oturum bulunamadı — yeniden giriş yap." };
      if (!api) return { ok: false, error: "Profil istemcisi hazır değil — birazdan tekrar dene." };
      const check = normalizeProfileNickname(value);
      if (!check.ok) return check;
      setSaving(true);
      try {
        const result = await api.saveNickname(id, check.value);
        if (result.ok) {
          setProfile((prev) =>
            prev
              ? { ...prev, nickname: check.value }
              : { id, nickname: check.value, avatarUrl: null, provider: "email", updatedAt: null }
          );
        }
        return result;
      } catch {
        return { ok: false, error: "Profil kaydedilemedi — birazdan tekrar dene." };
      } finally {
        setSaving(false);
      }
    },
    [api]
  );

  return { status, profile, loadError, saving, saveNickname };
}
