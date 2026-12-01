/**
 * TODO-VIS-020 (bakım) — Gerçek DUVAR YAŞAM DÖNGÜSÜ takibi (SAF & DETERMİNİSTİK).
 *
 * Eski davranış: `prev.maxBidQty` ile yeni `maxBid.qty` karşılaştırılıyordu. Bu iki değerin
 * AYNI fiyat seviyesine ait olduğu garanti değildi; en büyük emir başka bir seviyeye kaydığında
 * ya da başka bir emir büyüdüğünde eski duvar "çekilmiş" gibi görünüp YANLIŞ POZİTİF
 * `ÇEKİLDİ / SPOOF` etiketi üretiyordu.
 *
 * Yeni davranış: her duvar **fiyat seviyesi anahtarıyla** izlenir; oluşumu (`OLUŞTU`), aynı
 * seviyede büyümesi (`BÜYÜDÜ`) ve aynı seviyeden çekilmesi (`ÇEKİLDİ`) zaman içinde takip edilir.
 * `SPOOF` etiketi yalnızca KANIT yeterliyse verilir:
 *   - duvar aynı fiyat seviyesinde en az 2 kare boyunca gözlenmiş olmalı,
 *   - zirve payı eşiğin (≥ %22) üzerinde olmalı,
 *   - ömrü spoof penceresinden (≤ 12 sn) kısa olmalı,
 *   - ve duvarın seviyesi HÂLÂ geçerliyken miktarı çökmüş olmalı (seviye tamamen kaybolduysa
 *     "geri çekildi" ile "gerçekleşti/tükendi" ayırt edilemez → `ÇEKİLDİ`, asla `SPOOF` değil).
 *
 * Sıfır `Math.random()`, sıfır zaman uydurma: tüm kararlar gerçek emir defteri karelerinden.
 */

export type WallSide = "bid" | "ask";
export type WallAction = "OLUŞTU" | "BÜYÜDÜ" | "ÇEKİLDİ" | "ÇEKİLDİ / SPOOF";
export type WallEvidence = "pull" | "consumed" | "insufficient";

/** Bir seviyenin "duvar" sayılması için taraf hacminin en az bu yüzdesi olması gerekir. */
export const WALL_SHARE_MIN_PCT = 22;
/** Aynı seviyedeki duvarın "büyüdü" sayılması için zirveye göre artış oranı. */
export const WALL_GROWTH_RATIO = 0.45;
/** Zirveye göre bu orana düşen duvar "çekilmiş" kabul edilir. */
export const WALL_PULL_RATIO = 0.35;
/** Bu süreden uzun yaşayan duvar spoof sayılmaz (sabırlı emir = gerçek duvar). */
export const WALL_SPOOF_MAX_LIFETIME_MS = 12_000;
/** Spoof iddiası için duvarın en az bu kadar karede görülmüş olması gerekir. */
export const WALL_MIN_FRAMES_FOR_SPOOF = 2;
/** Takip edilecek azami duvar sayısı (bellek/CPU sınırı). */
export const WALL_MAX_TRACKED = 24;

export interface WallLevelInput {
  price: number;
  qty: number;
}

export interface WallFrameInput {
  side: WallSide;
  levels: WallLevelInput[];
  /** Tarafın toplam hacmi (pay yüzdesi için). */
  sideTotalQty: number;
  /** Bu tarafın en iyi fiyatı: bid için en yüksek alım, ask için en düşük satım. */
  bestPrice: number;
  tsMs: number;
}

export interface TrackedWall {
  side: WallSide;
  price: number;
  peakQty: number;
  peakSharePct: number;
  formedTsMs: number;
  lastSeenTsMs: number;
  framesSeen: number;
}

export interface WallTrackerState {
  walls: TrackedWall[];
}

export interface WallEvent {
  side: WallSide;
  price: number;
  action: WallAction;
  sharePct: number;
  qty: number;
  peakQty: number;
  lifetimeMs: number;
  evidence: WallEvidence;
}

export interface WallUpdate {
  state: WallTrackerState;
  event: WallEvent | null;
}

export function emptyWallTracker(): WallTrackerState {
  return { walls: [] };
}

function samePrice(a: number, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= 1e-9 * scale;
}

function sharePct(qty: number, total: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(total) || total <= 0) return 0;
  return (qty / total) * 100;
}

/** Fiyat, duvar seviyesine ulaştı mı? (bid: en iyi alım duvarın altına indi → tükendi) */
export function wallWasConsumed(side: WallSide, bestPrice: number, wallPrice: number): boolean {
  if (!Number.isFinite(bestPrice) || bestPrice <= 0) return false;
  if (side === "bid") return bestPrice <= wallPrice + 1e-9 * Math.max(1, wallPrice);
  return bestPrice >= wallPrice - 1e-9 * Math.max(1, wallPrice);
}

/**
 * Yeni kareyi işler: duvar oluşumu / büyümesi / çekilmesi ve KANITA dayalı spoof kararı.
 * Aynı karede en fazla tek olay döndürür (en anlamlısı: spoof > çekilme > oluşum > büyüme).
 */
export function advanceWallTracker(state: WallTrackerState, frame: WallFrameInput): WallUpdate {
  const { side, levels, sideTotalQty, bestPrice, tsMs } = frame;
  const walls = state.walls.slice();

  // 1) Bu karedeki duvar adayları (pay eşiğini geçen seviyeler)
  const candidates = levels
    .filter((lvl) => Number.isFinite(lvl.price) && lvl.price > 0 && Number.isFinite(lvl.qty) && lvl.qty > 0)
    .map((lvl) => ({ ...lvl, share: sharePct(lvl.qty, sideTotalQty) }))
    .filter((lvl) => lvl.share >= WALL_SHARE_MIN_PCT);

  const events: Array<{ event: WallEvent; weight: number }> = [];

  // 2) Takip edilen duvarların aynı fiyat seviyesindeki kaderi
  const survivors: TrackedWall[] = [];
  for (const wall of walls) {
    if (wall.side !== side) {
      survivors.push(wall);
      continue;
    }
    const level = levels.find((lvl) => samePrice(lvl.price, wall.price));
    const lifetimeMs = Math.max(0, tsMs - wall.formedTsMs);
    const levelStillPresent = Boolean(level);
    // AYNI fiyat seviyesinde kalıp miktarı çökmesi = emirlerin GERİ ÇEKİLMESİ (tartışmasız kanıt).
    const collapsed =
      levelStillPresent && Number.isFinite(level!.qty) && level!.qty <= wall.peakQty * WALL_PULL_RATIO;
    // Seviye tamamen kaybolduysa "çekildi" ile "gerçekleşti/tükendi" AYIRT EDİLEMEZ → spoof DENMEZ.
    const vanished = !levelStillPresent || collapsed;

    if (!vanished && level) {
      const qty = Number(level.qty);
      if (qty > wall.peakQty * (1 + WALL_GROWTH_RATIO)) {
        const enlarged: TrackedWall = {
          ...wall,
          peakQty: qty,
          peakSharePct: Math.max(wall.peakSharePct, sharePct(qty, sideTotalQty)),
          lastSeenTsMs: tsMs,
          framesSeen: wall.framesSeen + 1,
        };
        survivors.push(enlarged);
        events.push({
          event: {
            side,
            price: wall.price,
            action: "BÜYÜDÜ",
            sharePct: Math.round(sharePct(qty, sideTotalQty)),
            qty,
            peakQty: enlarged.peakQty,
            lifetimeMs,
            evidence: "insufficient",
          },
          weight: 2,
        });
      } else {
        survivors.push({ ...wall, lastSeenTsMs: tsMs, framesSeen: wall.framesSeen + 1 });
      }
      continue;
    }

    // Seviye hâlâ geçerliyken miktar çöktü → geri çekilme kanıtı. Seviye kaybolduysa yalnızca
    // fiyatın o seviyeyi geçip geçmediğine bakılır; ayırt edilemiyorsa kanıt "yetersiz".
    const consumed = !collapsed && wallWasConsumed(side, bestPrice, wall.price);
    const evidence: WallEvidence = collapsed ? "pull" : consumed ? "consumed" : "insufficient";
    const spoofProven =
      evidence === "pull" &&
      wall.framesSeen >= WALL_MIN_FRAMES_FOR_SPOOF &&
      wall.peakSharePct >= WALL_SHARE_MIN_PCT &&
      lifetimeMs <= WALL_SPOOF_MAX_LIFETIME_MS;

    events.push({
      event: {
        side,
        price: wall.price,
        action: spoofProven ? "ÇEKİLDİ / SPOOF" : "ÇEKİLDİ",
        sharePct: Math.round(wall.peakSharePct),
        qty: 0,
        peakQty: wall.peakQty,
        lifetimeMs,
        evidence,
      },
      weight: spoofProven ? 4 : 3,
    });
  }

  // 3) Yeni duvar oluşumları (aynı fiyat seviyesi izlenmiyorsa)
  for (const cand of candidates) {
    const alreadyTracked = survivors.some(
      (w) => w.side === side && samePrice(w.price, cand.price)
    );
    if (alreadyTracked) continue;
    const wall: TrackedWall = {
      side,
      price: cand.price,
      peakQty: cand.qty,
      peakSharePct: cand.share,
      formedTsMs: tsMs,
      lastSeenTsMs: tsMs,
      framesSeen: 1,
    };
    survivors.push(wall);
    events.push({
      event: {
        side,
        price: cand.price,
        action: "OLUŞTU",
        sharePct: Math.round(cand.share),
        qty: cand.qty,
        peakQty: cand.qty,
        lifetimeMs: 0,
        evidence: "insufficient",
      },
      weight: 1,
    });
  }

  const trimmed = survivors
    .sort((a, b) => b.lastSeenTsMs - a.lastSeenTsMs)
    .slice(0, WALL_MAX_TRACKED);

  const primary = events.sort((a, b) => b.weight - a.weight)[0] ?? null;
  return { state: { walls: trimmed }, event: primary ? primary.event : null };
}

/** Sadece spoof kanıtı olan olaylar (UI rozetini yalnız bunlar hak eder). */
export function isSpoofEvent(event: WallEvent | null): boolean {
  return Boolean(event && event.action === "ÇEKİLDİ / SPOOF");
}
