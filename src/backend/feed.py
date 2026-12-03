"""Real-time Binance Futures WebSocket feed and REST client.

T0.2 (3 Ara 2026) — **iki ayrı bağlantı**, çünkü Binance USD-M WS'i 2026-04-23'te
rotalara böldü (bkz. `docs/KARARLAR.md` K-11):

  * `/public/stream`: <symbol>@bookTicker, <symbol>@depth20@100ms
  * `/market/stream`: <symbol>@aggTrade, <symbol>@markPrice@1s, <symbol>@forceOrder

Eski rotasız `/stream` yolunda ölçüldü (BTCUSDT, 8 sn): `bookTicker 8440`,
`depth 78`, **`aggTrade 0`, `markPrice 0`**. Yani eski yol "bağlı ve sağlıklı"
görünürken Selo/Nuri/Mehmet ve likidasyon kontrolü kördü (rapor F1).

Rotalar env ile değiştirilebilir: `BINANCE_FSTREAM_PUBLIC_URL`, `BINANCE_FSTREAM_MARKET_URL`.

Includes exponential backoff + jitter reconnection, a 30s silence watchdog per
connection, and automatic OKX Swap REST fallback for Open Interest when Binance
REST is geo-restricted.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import random
import time
from dataclasses import dataclass
from typing import Awaitable, Callable, Dict, List, Optional, Sequence, Tuple

import aiohttp
import websockets
from websockets.exceptions import ConnectionClosed

from src.backend.health import (
    FEED_MARKET,
    FEED_PUBLIC,
    STREAM_ROUTE,
    FeedHealth,
    FeedHealthTracker,
)

logger = logging.getLogger("tefeci.feed")

#: Rotaların tabanı (2026-04-23 sonrası zorunlu yapı).
BINANCE_FSTREAM_BASE = "wss://fstream.binance.com"
#: Env ile override (bölge/rota değişirse kod değil env değişsin).
#: Çağrı anında okunur: testler env'i monkeypatch ile değiştirebilsin (reload gerekmez —
#: modül reload'u sınıf kimliğini bozup başka testleri çökertiyordu).
ENV_PUBLIC_URL = "BINANCE_FSTREAM_PUBLIC_URL"
ENV_MARKET_URL = "BINANCE_FSTREAM_MARKET_URL"


def route_base(route: str) -> str:
    """Rota taban URL'i (env override'lı)."""
    if route == FEED_PUBLIC:
        return os.environ.get(ENV_PUBLIC_URL, f"{BINANCE_FSTREAM_BASE}/public/stream")
    return os.environ.get(ENV_MARKET_URL, f"{BINANCE_FSTREAM_BASE}/market/stream")


DEFAULT_PUBLIC_URL = route_base(FEED_PUBLIC)
DEFAULT_MARKET_URL = route_base(FEED_MARKET)

#: Hangi akış hangi rotada (sağlık katmanı da aynı tabloyu okur).
ROUTE_STREAMS: Dict[str, Tuple[str, ...]] = {
    FEED_PUBLIC: ("bookTicker", "depth20@100ms"),
    FEED_MARKET: ("aggTrade", "markPrice@1s", "forceOrder"),
}
BINANCE_FAPI_REST = "https://fapi.binance.com"
OKX_PUBLIC_OI_REST = "https://www.okx.com/api/v5/public/open-interest"


@dataclass(frozen=True, slots=True)
class BookTickerEvent:
    symbol: str
    bid_price: float
    bid_qty: float
    ask_price: float
    ask_qty: float
    event_time_ms: int


@dataclass(frozen=True, slots=True)
class AggTradeEvent:
    symbol: str
    price: float
    qty: float
    quote_qty: float
    is_buyer_maker: bool  # True => market sell, False => market buy
    trade_time_ms: int


@dataclass(frozen=True, slots=True)
class MarkPriceEvent:
    symbol: str
    mark_price: float
    index_price: float
    funding_rate: float
    next_funding_time_ms: int
    event_time_ms: int


@dataclass(frozen=True, slots=True)
class ForceOrderEvent:
    symbol: str
    side: str  # "BUY" (short liquidated) or "SELL" (long liquidated)
    price: float
    avg_price: float
    qty: float
    notional_usdt: float
    trade_time_ms: int


@dataclass(frozen=True, slots=True)
class DepthEvent:
    symbol: str
    bids: Tuple[Tuple[float, float], ...]  # (price, qty)
    asks: Tuple[Tuple[float, float], ...]  # (price, qty)
    event_time_ms: int


MarketEvent = (
    BookTickerEvent | AggTradeEvent | MarkPriceEvent | ForceOrderEvent | DepthEvent
)
EventCallback = Callable[[MarketEvent], Awaitable[None]]


def build_stream_urls(symbols: Sequence[str]) -> Dict[str, str]:
    """Sembolleri **iki** rotaya böler: `{public: url, market: url}` (T0.2).

    Rotasız tek bağlantı kurmak yasak: eski yolda `aggTrade`/`markPrice` sessizce
    gelmiyor (F1). Bu fonksiyon tek gerçek kaynak; feed iki URL'i de açar.
    """
    syms = [raw.lower().strip() for raw in symbols]
    urls: Dict[str, str] = {}
    for route, streams in ROUTE_STREAMS.items():
        base = route_base(route)
        names = "/".join(f"{sym}@{name}" for name in streams for sym in syms)
        urls[route] = f"{base}?streams={names}"
    return urls


def build_stream_url(symbols: Sequence[str], route: str = FEED_PUBLIC) -> str:
    """Tek rota URL'i (geriye dönük yardımcı). Rotasız `/stream` üretmez."""
    return build_stream_urls(symbols)[route]


def parse_stream_message(raw_payload: str) -> Optional[MarketEvent]:
    """Parse a Binance combined-stream JSON payload into a typed MarketEvent."""
    msg = json.loads(raw_payload)
    stream: str = msg.get("stream", "")
    data: dict = msg.get("data", {})
    if not stream or not data:
        return None

    if stream.endswith("@bookTicker"):
        return BookTickerEvent(
            symbol=data["s"],
            bid_price=float(data["b"]),
            bid_qty=float(data["B"]),
            ask_price=float(data["a"]),
            ask_qty=float(data["A"]),
            event_time_ms=int(data.get("E", int(time.time() * 1000))),
        )

    if stream.endswith("@aggTrade"):
        price = float(data["p"])
        qty = float(data["q"])
        return AggTradeEvent(
            symbol=data["s"],
            price=price,
            qty=qty,
            quote_qty=price * qty,
            is_buyer_maker=bool(data["m"]),
            trade_time_ms=int(data["T"]),
        )

    if "@markPrice" in stream:
        return MarkPriceEvent(
            symbol=data["s"],
            mark_price=float(data["p"]),
            index_price=float(data["i"]),
            funding_rate=float(data["r"]),
            next_funding_time_ms=int(data["T"]),
            event_time_ms=int(data["E"]),
        )

    if stream.endswith("@forceOrder"):
        o = data["o"]
        avg_price = float(o["ap"])
        qty = float(o["q"])
        return ForceOrderEvent(
            symbol=o["s"],
            side=o["S"],
            price=float(o["p"]),
            avg_price=avg_price,
            qty=qty,
            notional_usdt=avg_price * qty,
            trade_time_ms=int(o["T"]),
        )

    if "@depth" in stream:
        bids = tuple((float(p), float(q)) for p, q in data.get("b", []))
        asks = tuple((float(p), float(q)) for p, q in data.get("a", []))
        symbol = data.get("s") or stream.split("@")[0].upper()
        return DepthEvent(
            symbol=symbol,
            bids=bids,
            asks=asks,
            event_time_ms=int(data.get("E", int(time.time() * 1000))),
        )

    return None


class BinanceFuturesFeed:
    """Resilient async WebSocket feed — **iki rota, iki bağımsız bağlantı** (T0.2)."""

    def __init__(
        self,
        symbols: Sequence[str] = ("btcusdt", "ethusdt", "solusdt"),
        silence_timeout_s: float = 30.0,
        base_backoff_s: float = 0.5,
        max_backoff_s: float = 30.0,
        urls: Optional[Dict[str, str]] = None,
    ) -> None:
        self.symbols = [s.lower() for s in symbols]
        #: {"public": url, "market": url} — tek kaynak `build_stream_urls()`.
        self.urls: Dict[str, str] = dict(urls) if urls else build_stream_urls(self.symbols)
        #: Geriye dönük uyum: eski kod `feed.url` okuyorsa public rotasını görsün.
        self.url = self.urls[FEED_PUBLIC]
        self.silence_timeout_s = silence_timeout_s
        self.base_backoff_s = base_backoff_s
        self.max_backoff_s = max_backoff_s

        self._callbacks: List[EventCallback] = []
        self._running = False
        self._last_msg_monotonic = 0.0
        # T-ILH-08 + T0.1: sağlık sayaçları (akış tipi başına) — rozet ve kapı aynı kaynağı okur
        self.health_tracker = FeedHealthTracker(
            streams=self.symbols, routes=tuple(self.urls)
        )
        self.latest_book: Dict[str, BookTickerEvent] = {}
        self.latest_mark: Dict[str, MarkPriceEvent] = {}
        self.latest_depth: Dict[str, DepthEvent] = {}
        #: Akış tipi başına son mesaj zamanı (monotonik) — teşhis/log için.
        self.last_stream_ms: Dict[str, float] = {}

    def on_event(self, callback: EventCallback) -> None:
        self._callbacks.append(callback)

    def health(self, now_ms: Optional[int] = None) -> FeedHealth:
        """Anlık feed sağlığı; `now_ms` test edilebilirlik için dışarıdan verilebilir."""
        stamp = int(time.time() * 1000) if now_ms is None else int(now_ms)
        return self.health_tracker.snapshot(now_ms=stamp)

    @staticmethod
    def stream_name(event: MarketEvent) -> str:
        """Olay → akış adı (sağlık sayacı ve rota tablosu aynı adı kullanır)."""
        if isinstance(event, BookTickerEvent):
            return "bookTicker"
        if isinstance(event, AggTradeEvent):
            return "aggTrade"
        if isinstance(event, MarkPriceEvent):
            return "markPrice@1s"
        if isinstance(event, ForceOrderEvent):
            return "forceOrder"
        if isinstance(event, DepthEvent):
            return "depth20@100ms"
        return "unknown"

    async def _dispatch(self, event: MarketEvent) -> None:
        if isinstance(event, BookTickerEvent):
            self.latest_book[event.symbol] = event
        elif isinstance(event, MarkPriceEvent):
            self.latest_mark[event.symbol] = event
        elif isinstance(event, DepthEvent):
            self.latest_depth[event.symbol] = event

        for cb in self._callbacks:
            try:
                await cb(event)
            except Exception:
                logger.exception("Unhandled error in market event callback")

    async def run(self) -> None:
        """İki rotayı paralel çalıştırır; biri ölürse diğeri akışını sürdürür."""
        self._running = True
        tasks = [
            asyncio.create_task(self._run_route(route, url))
            for route, url in self.urls.items()
        ]
        try:
            await asyncio.gather(*tasks)
        except asyncio.CancelledError:
            self._running = False
            for task in tasks:
                task.cancel()
            raise

    async def _run_route(self, route: str, url: str) -> None:
        """Tek rota için bağlan → oku → kop → backoff ile tekrar bağlan döngüsü."""
        attempt = 0
        while self._running:
            try:
                logger.info("[FEED] %s rotasına bağlanılıyor: %s", route, url)
                async with websockets.connect(
                    url,
                    ping_interval=15,
                    ping_timeout=10,
                    max_queue=4096,
                ) as ws:
                    attempt = 0
                    self._last_msg_monotonic = time.monotonic()
                    self.health_tracker.record_connect(int(time.time() * 1000), route=route)
                    logger.info(
                        "[FEED] %s rotası bağlı (%s).", route, ", ".join(self.symbols)
                    )

                    while self._running:
                        try:
                            raw = await asyncio.wait_for(
                                ws.recv(), timeout=self.silence_timeout_s
                            )
                        except asyncio.TimeoutError:
                            logger.warning(
                                "[FEED] %s rotasında %.1fs mesaj yok; yeniden bağlanılacak",
                                route,
                                self.silence_timeout_s,
                            )
                            break

                        self._last_msg_monotonic = time.monotonic()
                        event = parse_stream_message(raw)
                        if event is None:
                            continue
                        stream = self.stream_name(event)
                        self.last_stream_ms[stream] = time.monotonic()
                        self.health_tracker.record_message(
                            int(time.time() * 1000), stream=stream
                        )
                        await self._dispatch(event)

            except (ConnectionClosed, OSError, websockets.WebSocketException) as exc:
                self.health_tracker.record_disconnect(route=route)
                logger.warning("[FEED] %s bağlantısı koptu (%s)", route, exc)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("[FEED] %s rotasında beklenmeyen hata", route)

            if not self._running:
                break

            attempt += 1
            exp = min(self.max_backoff_s, self.base_backoff_s * (2 ** (attempt - 1)))
            jitter = random.uniform(0.0, min(1.0, exp * 0.5))
            delay = min(self.max_backoff_s, exp + jitter)
            logger.info("[FEED] %s rotası %.2fs sonra tekrar denenecek", route, delay)
            await asyncio.sleep(delay)

    def stop(self) -> None:
        self._running = False


class BinanceRestClient:
    """Lightweight async REST client for Open Interest polling with OKX geo-fallback."""

    def __init__(self, session: Optional[aiohttp.ClientSession] = None) -> None:
        self._external_session = session
        self._session: Optional[aiohttp.ClientSession] = session
        self._binance_geo_blocked = False

    async def _get_session(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            self._session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=10)
            )
        return self._session

    @staticmethod
    def _to_okx_inst_id(symbol: str) -> str:
        sym = symbol.upper()
        if sym.endswith("USDT"):
            base = sym[:-4]
            return f"{base}-USDT-SWAP"
        return f"{sym}-SWAP"

    async def fetch_open_interest(self, symbol: str) -> float:
        session = await self._get_session()
        if not self._binance_geo_blocked:
            url = f"{BINANCE_FAPI_REST}/fapi/v1/openInterest"
            try:
                async with session.get(url, params={"symbol": symbol.upper()}) as resp:
                    if resp.status == 451:
                        self._binance_geo_blocked = True
                        logger.info(
                            "Binance REST OI geo-restricted (HTTP 451); switching to OKX Swap OI fallback"
                        )
                    else:
                        resp.raise_for_status()
                        data = await resp.json()
                        return float(data["openInterest"])
            except aiohttp.ClientError:
                self._binance_geo_blocked = True

        # Fallback: OKX public perpetual swap open interest (in coin units)
        inst_id = self._to_okx_inst_id(symbol)
        async with session.get(
            OKX_PUBLIC_OI_REST, params={"instType": "SWAP", "instId": inst_id}
        ) as resp:
            resp.raise_for_status()
            payload = await resp.json()
            rows = payload.get("data") or []
            if not rows:
                return 0.0
            return float(rows[0].get("oiCcy") or rows[0].get("oi") or 0.0)

    async def close(self) -> None:
        if self._external_session is None and self._session is not None:
            await self._session.close()
