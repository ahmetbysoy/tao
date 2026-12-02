/**
 * T-ILH-08 — Veri sağlığı: arayüz tarafı, `src/backend/health.py`'nin birebir aynası.
 *
 * Neden 3 durum: eskiden başlıkta yalnız `CANLI / KOPUK` vardı; WSS açık kalıp
 * 30 saniye mesaj gelmese bile "CANLI" yazıyordu. Artık 8 saniyelik sessizlik
 * `BAYAT` olarak gösteriliyor (aynı eşik motorda emir kapısını da kapatıyor —
 * `FeedHealthTracker`). Eşik tek yerde: `STALE_LIMIT_MS`; Python testi iki
 * değerin eşit olduğunu kilitler.
 */

export type FeedStatus = "CONNECTED" | "RECONNECTING" | "STALE";

/** Son mesajdan bu süre geçerse veri bayat (backend `STALE_LIMIT_MS` ile aynı). */
export const STALE_LIMIT_MS = 8_000;

export interface FeedHealthInput {
  /** WebSocket açık mı? */
  connected: boolean;
  /** Son gerçek mesajın zamanı (ms epoch); hiç mesaj gelmediyse 0. */
  lastMessageMs: number;
}

/**
 * Üç durumlu sağlık. Sıra önemli: bağlantı yoksa `RECONNECTING`, bağlı ama
 * mesaj yaşı eşiği aşmışsa `STALE`, aksi halde `CONNECTED`.
 */
export function evaluateFeedHealth(
  input: FeedHealthInput,
  nowMs: number,
): FeedStatus {
  if (!input.connected || input.lastMessageMs <= 0) return "RECONNECTING";
  const ageMs = Math.max(0, nowMs - input.lastMessageMs);
  if (ageMs > STALE_LIMIT_MS) return "STALE";
  return "CONNECTED";
}

export interface FeedHealthView {
  status: FeedStatus;
  /** Rozet metni. */
  label: string;
  /** Tailwind renk sınıfı (kontrast: koyu zemin + 300/400 tonları). */
  toneClass: string;
  /** Ekran okuyucu ve tooltip için açıklama. */
  description: string;
}

/** Durum → görsel sözlük. Tek kaynak; UI bunu okur, kendi eşlemesini yazmaz. */
export function describeFeedHealth(status: FeedStatus): FeedHealthView {
  switch (status) {
    case "CONNECTED":
      return {
        status,
        label: "CANLI",
        toneClass: "text-emerald-400",
        description: "Binance Futures verisi canlı akıyor",
      };
    case "STALE":
      return {
        status,
        label: "BAYAT",
        toneClass: "text-amber-300",
        description: `Veri ${STALE_LIMIT_MS / 1000} saniyedir sessiz — emir açılmaz`,
      };
    case "RECONNECTING":
    default:
      return {
        status: "RECONNECTING",
        label: "KOPUK",
        toneClass: "text-red-400",
        description: "Binance Futures bağlantısı koptu, yeniden bağlanıyor",
      };
  }
}
