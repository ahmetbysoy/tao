/**
 * FAZ 7: Centralized Multiplexed Binance Futures Public Stream Hub.
 * Consolidates BTC/ETH/SOL bookTicker + depth20@500ms into a SINGLE shared WebSocket
 * connection with subscriber fan-out, automatic reconnect, and real-time throughput metrics.
 * Zero synthetic data — 100% real Binance Futures streams.
 */

export interface BookTickerPayload {
  symbol: string;
  bid: number;
  ask: number;
  mid: number;
  tsMs: number;
}

export interface DepthFramePayload {
  symbol: string;
  bids: Array<{ price: number; qty: number }>;
  asks: Array<{ price: number; qty: number }>;
  tsMs: number;
}

export interface StreamHubTelemetry {
  connected: boolean;
  msgsPerSec: number;
  lastMessageMs: number;
}

type BookListener = (tick: BookTickerPayload) => void;
type DepthListener = (depth: DepthFramePayload) => void;
type StatusListener = (telemetry: StreamHubTelemetry) => void;

const COMBINED_PUBLIC_WSS =
  "wss://fstream.binance.com/public/stream?streams=" +
  [
    "btcusdt@bookTicker",
    "ethusdt@bookTicker",
    "solusdt@bookTicker",
    "btcusdt@depth20@500ms",
    "ethusdt@depth20@500ms",
    "solusdt@depth20@500ms",
  ].join("/");

class BinancePublicStreamHub {
  private ws: WebSocket | null = null;
  private retryTimer: number | null = null;
  private statsTimer: number | null = null;
  private bookListeners = new Set<BookListener>();
  private depthListeners = new Set<DepthListener>();
  private statusListeners = new Set<StatusListener>();

  private connected = false;
  private msgWindowCount = 0;
  private msgsPerSec = 0;
  private lastMessageMs = 0;

  private get totalListeners(): number {
    return (
      this.bookListeners.size +
      this.depthListeners.size +
      this.statusListeners.size
    );
  }

  private emitStatus() {
    const snap: StreamHubTelemetry = {
      connected: this.connected,
      msgsPerSec: this.msgsPerSec,
      lastMessageMs: this.lastMessageMs,
    };
    this.statusListeners.forEach((fn) => fn(snap));
  }

  private ensureConnected() {
    if (this.ws || this.totalListeners === 0) return;

    if (!this.statsTimer) {
      this.statsTimer = window.setInterval(() => {
        this.msgsPerSec = this.msgWindowCount;
        this.msgWindowCount = 0;
        this.emitStatus();
      }, 1000);
    }

    const socket = new WebSocket(COMBINED_PUBLIC_WSS);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.connected = true;
      this.emitStatus();
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.connected = false;
      this.emitStatus();
      if (this.totalListeners > 0 && !this.retryTimer) {
        this.retryTimer = window.setTimeout(() => {
          this.retryTimer = null;
          this.ensureConnected();
        }, 2500);
      }
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      this.connected = false;
      this.emitStatus();
    };

    socket.onmessage = (ev) => {
      this.msgWindowCount += 1;
      const now = Date.now();
      this.lastMessageMs = now;
      try {
        const msg = JSON.parse(ev.data);
        const stream: string = msg.stream ?? "";
        const d = msg.data;
        if (!d) return;

        if (stream.endsWith("@bookTicker") && d.s && d.b && d.a) {
          const bid = parseFloat(d.b);
          const ask = parseFloat(d.a);
          if (bid > 0 && ask > 0 && Number.isFinite(bid) && Number.isFinite(ask)) {
            const payload: BookTickerPayload = {
              symbol: String(d.s).toUpperCase(),
              bid,
              ask,
              mid: (bid + ask) / 2,
              tsMs: now,
            };
            this.bookListeners.forEach((fn) => fn(payload));
          }
          return;
        }

        if (stream.includes("@depth") && Array.isArray(d.b) && Array.isArray(d.a)) {
          const sym = stream.split("@")[0]?.toUpperCase();
          if (!sym) return;
          const bids = d.b
            .slice(0, 14)
            .map((r: [string, string]) => ({
              price: parseFloat(r[0]),
              qty: parseFloat(r[1]),
            }))
            .filter((x: { price: number; qty: number }) => x.price > 0 && x.qty > 0);
          const asks = d.a
            .slice(0, 14)
            .map((r: [string, string]) => ({
              price: parseFloat(r[0]),
              qty: parseFloat(r[1]),
            }))
            .filter((x: { price: number; qty: number }) => x.price > 0 && x.qty > 0);

          const payload: DepthFramePayload = { symbol: sym, bids, asks, tsMs: now };
          this.depthListeners.forEach((fn) => fn(payload));
        }
      } catch {
        // Ignore malformed exchange WS frame
      }
    };
  }

  private maybeTeardown() {
    if (this.totalListeners > 0) return;
    if (this.retryTimer) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.statsTimer) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.close();
    }
    this.connected = false;
    this.msgsPerSec = 0;
  }

  subscribeBookTicker(listener: BookListener): () => void {
    this.bookListeners.add(listener);
    this.ensureConnected();
    return () => {
      this.bookListeners.delete(listener);
      this.maybeTeardown();
    };
  }

  subscribeDepth(listener: DepthListener): () => void {
    this.depthListeners.add(listener);
    this.ensureConnected();
    return () => {
      this.depthListeners.delete(listener);
      this.maybeTeardown();
    };
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener({
      connected: this.connected,
      msgsPerSec: this.msgsPerSec,
      lastMessageMs: this.lastMessageMs,
    });
    this.ensureConnected();
    return () => {
      this.statusListeners.delete(listener);
      this.maybeTeardown();
    };
  }
}

export const binanceStreamHub = new BinancePublicStreamHub();
