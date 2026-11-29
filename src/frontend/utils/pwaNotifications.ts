/**
 * Wave 6B: Mobile PWA Install (A2HS) Manager & Local Notification Preferences Center.
 * - Captures native `beforeinstallprompt` when Chrome/Edge/Android offers installation.
 * - Detects iOS Safari so users get clear 2-step "Paylaş -> Ana Ekrana Ekle" instructions.
 * - Persists user-controlled local notification toggles & whale threshold in localStorage.
 * - Zero fake spam; cooldown-guarded Web Notifications API with graceful fallback.
 */

export type WhaleAlertThreshold = 250_000 | 500_000 | 1_000_000;
export type LocalAlertCategory = "whale" | "debt" | "duel";

export interface NotificationPrefs {
  whaleAlerts: boolean;
  whaleThresholdUsd: WhaleAlertThreshold;
  overdueDebtAlerts: boolean;
  duelAndLeagueAlerts: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const PREFS_KEY = "tao_notif_prefs_v1";

const DEFAULT_PREFS: NotificationPrefs = {
  whaleAlerts: true,
  whaleThresholdUsd: 500_000,
  overdueDebtAlerts: true,
  duelAndLeagueAlerts: true,
};

class PwaNotificationController {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private installed = false;
  private prefs: NotificationPrefs = { ...DEFAULT_PREFS };
  private listeners = new Set<() => void>();
  private lastAlertByCategory: Record<LocalAlertCategory, number> = {
    whale: 0,
    debt: 0,
    duel: 0,
  };

  constructor() {
    if (typeof window === "undefined") return;
    this.loadPrefs();
    this.installed = this.detectStandalone();

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.notify();
    });

    window.addEventListener("appinstalled", () => {
      this.deferredPrompt = null;
      this.installed = true;
      this.notify();
    });
  }

  private loadPrefs(): void {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
      const validThreshold =
        parsed.whaleThresholdUsd === 250_000 ||
        parsed.whaleThresholdUsd === 500_000 ||
        parsed.whaleThresholdUsd === 1_000_000
          ? parsed.whaleThresholdUsd
          : DEFAULT_PREFS.whaleThresholdUsd;
      this.prefs = {
        whaleAlerts:
          typeof parsed.whaleAlerts === "boolean"
            ? parsed.whaleAlerts
            : DEFAULT_PREFS.whaleAlerts,
        whaleThresholdUsd: validThreshold,
        overdueDebtAlerts:
          typeof parsed.overdueDebtAlerts === "boolean"
            ? parsed.overdueDebtAlerts
            : DEFAULT_PREFS.overdueDebtAlerts,
        duelAndLeagueAlerts:
          typeof parsed.duelAndLeagueAlerts === "boolean"
            ? parsed.duelAndLeagueAlerts
            : DEFAULT_PREFS.duelAndLeagueAlerts,
      };
    } catch {
      this.prefs = { ...DEFAULT_PREFS };
    }
  }

  private savePrefs(): void {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore restricted storage
    }
  }

  private detectStandalone(): boolean {
    if (typeof window === "undefined") return false;
    const match = window.matchMedia?.("(display-mode: standalone)")?.matches;
    const navStandalone = Boolean(
      (window.navigator as unknown as { standalone?: boolean }).standalone
    );
    return Boolean(match || navStandalone);
  }

  public isIosSafari(): boolean {
    if (typeof window === "undefined") return false;
    const ua = window.navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    return isIos && isSafari;
  }

  public isStandalone(): boolean {
    return this.installed || this.detectStandalone();
  }

  public canPromptInstall(): boolean {
    return Boolean(this.deferredPrompt) && !this.isStandalone();
  }

  public async promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
    if (!this.deferredPrompt) return "unavailable";
    try {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        this.installed = true;
      }
      this.deferredPrompt = null;
      this.notify();
      return choice.outcome;
    } catch {
      return "unavailable";
    }
  }

  public getPermission(): NotificationPermission | "unsupported" {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return "unsupported";
    }
    return Notification.permission;
  }

  public async requestPermission(): Promise<NotificationPermission | "unsupported"> {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return "unsupported";
    }
    try {
      const res = await Notification.requestPermission();
      this.notify();
      return res;
    } catch {
      return Notification.permission;
    }
  }

  public getPrefs(): NotificationPrefs {
    return { ...this.prefs };
  }

  public updatePrefs(patch: Partial<NotificationPrefs>): NotificationPrefs {
    this.prefs = { ...this.prefs, ...patch };
    this.savePrefs();
    this.notify();
    return this.getPrefs();
  }

  public sendLocalAlert(
    category: LocalAlertCategory,
    title: string,
    body: string,
    options?: { force?: boolean; usdAmount?: number }
  ): boolean {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return false;
    }
    if (Notification.permission !== "granted") return false;

    if (!options?.force) {
      if (category === "whale") {
        if (!this.prefs.whaleAlerts) return false;
        if (
          typeof options?.usdAmount === "number" &&
          options.usdAmount < this.prefs.whaleThresholdUsd
        ) {
          return false;
        }
      } else if (category === "debt" && !this.prefs.overdueDebtAlerts) {
        return false;
      } else if (category === "duel" && !this.prefs.duelAndLeagueAlerts) {
        return false;
      }

      const now = Date.now();
      const cooldownMs = category === "whale" ? 45_000 : category === "debt" ? 90_000 : 15_000;
      if (now - this.lastAlertByCategory[category] < cooldownMs) return false;
      this.lastAlertByCategory[category] = now;
    }

    try {
      new Notification(title, {
        body,
        icon: "/icon-192.png",
        badge: "/favicon.png",
        tag: `tefeci-${category}`,
      });
      return true;
    } catch {
      return false;
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }
}

export const pwaNotifications = new PwaNotificationController();

export function registerPwaServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Service worker registration is best-effort
    });
  });
}
