/**
 * TODO-VIS-008: Zero-allocation 20-tick circular ring buffer per tracked Binance symbol.
 * Fed directly from the existing `binanceStreamHub.subscribeBookTicker` stream (zero extra WS,
 * zero synthetic prices, zero per-tick React setState) and emits throttled snapshots at <= 5 Hz.
 */

export const TICK_RING_CAPACITY = 20;
export const SPARKLINE_MIN_INTERVAL_MS = 220; // <= 4.55 Hz hard cap (strictly <= 5 Hz)
export const TRACKED_TICK_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"] as const;
export type TrackedTickSymbol = (typeof TRACKED_TICK_SYMBOLS)[number];

interface SymbolRing {
  buf: Float64Array;
  head: number;
  size: number;
}

export class TickHistoryRing {
  private readonly capacity: number;
  private readonly minEmitIntervalMs: number;
  private readonly rings: Record<string, SymbolRing>;
  private readonly listeners = new Set<() => void>();
  private lastEmitMs = -Infinity;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private revision = 0;

  constructor(
    capacity: number = TICK_RING_CAPACITY,
    minEmitIntervalMs: number = SPARKLINE_MIN_INTERVAL_MS
  ) {
    this.capacity = Math.max(2, Math.floor(capacity));
    this.minEmitIntervalMs = Math.max(200, Math.floor(minEmitIntervalMs));
    this.rings = {};
    for (const sym of TRACKED_TICK_SYMBOLS) {
      this.rings[sym] = {
        buf: new Float64Array(this.capacity),
        head: 0,
        size: 0,
      };
    }
  }

  /** O(1) push of a real Binance bookTicker mid-price; never triggers React setState synchronously on burst. */
  push(symbol: string, midPrice: number, nowMs?: number): boolean {
    if (!Number.isFinite(midPrice) || midPrice <= 0) return false;
    const ring = this.rings[symbol.toUpperCase()];
    if (!ring) return false;

    ring.buf[ring.head] = midPrice;
    ring.head = (ring.head + 1) % this.capacity;
    if (ring.size < this.capacity) {
      ring.size += 1;
    }

    this.dirty = true;
    const ts =
      typeof nowMs === "number"
        ? nowMs
        : typeof performance !== "undefined"
        ? performance.now()
        : Date.now();
    this.scheduleEmit(ts);
    return true;
  }

  /** Returns real mid-prices in chronological order (oldest -> newest), max `capacity` items. */
  getTicks(symbol: string): number[] {
    const ring = this.rings[symbol.toUpperCase()];
    if (!ring || ring.size === 0) return [];
    const out = new Array<number>(ring.size);
    const start = ring.size < this.capacity ? 0 : ring.head;
    for (let i = 0; i < ring.size; i++) {
      out[i] = ring.buf[(start + i) % this.capacity];
    }
    return out;
  }

  getSize(symbol: string): number {
    return this.rings[symbol.toUpperCase()]?.size ?? 0;
  }

  getRevision(): number {
    return this.revision;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.pendingTimer !== null) {
        clearTimeout(this.pendingTimer);
        this.pendingTimer = null;
      }
    };
  }

  /** Flush buffered ticks when tab visibility resumes (TODO-VIS-022 parity). */
  flushIfDirty(): void {
    if (!this.dirty) return;
    const ts = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.scheduleEmit(ts);
  }

  clear(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    for (const sym of TRACKED_TICK_SYMBOLS) {
      this.rings[sym].head = 0;
      this.rings[sym].size = 0;
    }
    this.dirty = false;
    this.lastEmitMs = -Infinity;
    this.revision += 1;
    this.emitNow();
  }

  dispose(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.listeners.clear();
  }

  private scheduleEmit(nowMs: number): void {
    if (this.listeners.size === 0) return;
    if (typeof document !== "undefined" && document.hidden) return;

    const elapsed = nowMs - this.lastEmitMs;
    if (elapsed >= this.minEmitIntervalMs) {
      if (this.pendingTimer !== null) {
        clearTimeout(this.pendingTimer);
        this.pendingTimer = null;
      }
      this.lastEmitMs = nowMs;
      this.dirty = false;
      this.revision += 1;
      this.emitNow();
      return;
    }

    if (this.pendingTimer === null) {
      const waitMs = Math.max(16, Math.ceil(this.minEmitIntervalMs - elapsed));
      this.pendingTimer = setTimeout(() => {
        this.pendingTimer = null;
        if (!this.dirty || this.listeners.size === 0) return;
        if (typeof document !== "undefined" && document.hidden) return;
        this.lastEmitMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        this.dirty = false;
        this.revision += 1;
        this.emitNow();
      }, waitMs);
    }
  }

  private emitNow(): void {
    this.listeners.forEach((fn) => fn());
  }
}
