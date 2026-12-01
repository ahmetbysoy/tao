/**
 * TODO-AUTH-001: oturum durumu hook'u.
 *
 * - Supabase Auth istemcisi TEMBEL yüklenir (`import("./authClient")`): giriş kodu ana
 *   JS paketinde yer kaplamaz, ama oturum gerçekten okunur (misafir ≠ sahte hesap).
 * - Tek bir `onAuthStateChange` aboneliği kurulur, unmount'ta bırakılır. Polling/interval YOK.
 * - İstemci yüklenemezse `status = "ready"` + `identity = null` (misafir) olur; uygulama düşmez.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured } from "./supabase";
import type { AuthIdentity, AuthSettings } from "./authTypes";
import type { AuthApi, AuthResult } from "./authClient";

export type AuthStatus = "loading" | "ready";

export interface AuthSessionState {
  status: AuthStatus;
  identity: AuthIdentity | null;
  settings: AuthSettings | null;
  configured: boolean;
  signOut: () => Promise<AuthResult>;
}

export function useAuthSession(): AuthSessionState {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [identity, setIdentity] = useState<AuthIdentity | null>(null);
  const [settings, setSettings] = useState<AuthSettings | null>(null);
  const apiRef = useRef<AuthApi | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void import("./authClient")
      .then(async (mod) => {
        if (!active) return;
        apiRef.current = mod.authApi;
        const found = await mod.authApi.getSession();
        if (!active) return;
        setIdentity(found);
        setStatus("ready");
        unsubscribe = mod.authApi.observe((next) => {
          setIdentity(next);
          setStatus("ready");
        });
        const value = await mod.authApi.getSettings();
        if (active) setSettings(value);
      })
      .catch(() => {
        if (active) setStatus("ready");
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const api = apiRef.current;
    if (!api) {
      return { ok: false, error: "Oturum istemcisi yükleniyor — birazdan tekrar dene." };
    }
    const result = await api.signOut();
    if (result.ok) setIdentity(null);
    return result;
  }, []);

  return {
    status,
    identity,
    settings,
    configured: isSupabaseConfigured(),
    signOut,
  };
}
