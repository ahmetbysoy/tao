"""Veri sağlığı (T-ILH-08) — bayat veride karar üretmeyi engelleyen kapı.

İlham: `ahmetbysoy/tefeci` → `binanceFeed.ts:102-112` (`getDataHealth`) ve
`HeaderBar.tsx` (CONNECTED / RECONNECTING / FALLBACK_REST rozeti, 8 sn sessizlik
→ stale). Orada sağlık bilgisi yalnız **gösteriliyordu**; burada aynı bilgi
**karar kapısı** olarak da kullanılıyor: bayat veride emir açılmaz.

Tasarım kuralları:
  * Saf ve ağsız: saat dışarıdan (`now_ms`) verilir → deterministik test.
  * Rastgelelik yok; durum geçişleri tek yerde (`snapshot`) hesaplanır.
  * Sessizlik eşiği tek sabit (`STALE_LIMIT_MS`), test bunu sabitler.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Sequence, Tuple

#: Son mesajdan bu kadar süre geçerse veri bayat sayılır (repodaki 8 sn ile aynı).
STALE_LIMIT_MS = 8_000

#: Binance USD-M WS'i 2026-04-23'te rotalara böldü (bkz. KARARLAR K-11).
#: Eski rotasız `/stream` yalnız `public` verisini veriyor: aggTrade/markPrice sessizce ölür.
FEED_PUBLIC = "public"   # bookTicker, depth
FEED_MARKET = "market"   # aggTrade, markPrice, forceOrder

#: Akış adı → hangi WS rotasından gelir (feed.py bunu kullanır, health raporlar).
STREAM_ROUTE = {
    "bookTicker": FEED_PUBLIC,
    "depth20@100ms": FEED_PUBLIC,
    "aggTrade": FEED_MARKET,
    "markPrice@1s": FEED_MARKET,
    "forceOrder": FEED_MARKET,
}

#: Trader → zorunlu akışlar. Trader'ın kör kaldığı akış bayatsa sinyali reddedilir (F1 dersi).
TRADER_STREAM_DEPS = {
    "selo": ("aggTrade", "bookTicker"),
    "mehmet": ("forceOrder", "bookTicker"),
    "nuri": ("markPrice@1s", "bookTicker"),
    "kemal": ("depth20@100ms", "bookTicker"),
    "sevil": ("bookTicker",),
}

#: Yalnız **sıklık** beklenen akışlar bayatlık kapısına girer; `forceOrder` seyrek olduğu
#: için asla "bayat" sayılmaz (sayaç yine raporlanır).
NEVER_STALE_STREAMS = ("forceOrder",)

STATUS_CONNECTED = "CONNECTED"
STATUS_RECONNECTING = "RECONNECTING"
STATUS_STALE = "STALE"


@dataclass(frozen=True, slots=True)
class FeedHealth:
    """Tek bir ana ait değişmez sağlık fotoğrafı."""

    status: str
    is_tradable: bool
    latency_ms: Optional[int]
    last_msg_age_ms: Optional[int]
    streams: Tuple[str, ...]
    messages_total: int
    updated_at_ms: int
    #: Akış adı → {"age_ms": int|None, "messages": int, "route": "public"|"market"}
    feed_streams: Optional[dict] = None

    def as_dict(self) -> dict:
        """`/health` yanıtı ve panel için JSON-güvenli sözlük."""
        return {
            "status": self.status,
            "is_tradable": self.is_tradable,
            "latency_ms": self.latency_ms,
            "last_msg_age_ms": self.last_msg_age_ms,
            "streams": list(self.streams),
            "messages_total": self.messages_total,
            "updated_at_ms": self.updated_at_ms,
            "feed_streams": dict(self.feed_streams or {}),
        }


class FeedHealthTracker:
    """Feed olaylarını sağlık durumuna çeviren küçük, durumsuz sayaç."""

    def __init__(
        self,
        streams: Sequence[str] = (),
        stale_limit_ms: int = STALE_LIMIT_MS,
        routes: Sequence[str] = (),
    ) -> None:
        self._streams: Tuple[str, ...] = tuple(streams)
        #: Beklenen WS rotaları (T0.2: public + market). Boşsa tek bağlantı varsayılır.
        self._expected_routes: Tuple[str, ...] = tuple(routes)
        self._connected_routes: set[str] = set()
        #: Rota → bağlanma zamanı (akış hiç mesaj almamışsa "ölü mü?" sorusu için).
        self._route_connected_at: dict[str, int] = {}
        self._single_connected_at: Optional[int] = None
        self._stale_limit_ms = max(1, int(stale_limit_ms))
        self._connected = False
        self._last_msg_ms: Optional[int] = None
        self._latency_ms: Optional[int] = None
        self._messages_total = 0
        # T0.1: akış tipi başına son mesaj + sayaç ("feed sağlıklı" yanılsamasını bitirir)
        self._stream_last_ms: dict[str, int] = {}
        self._stream_counts: dict[str, int] = {}
        #: İzlenmesi beklenen akışlar (hiç mesaj gelmese bile raporda "0 mesaj" görünür).
        self._registered_streams: Tuple[str, ...] = tuple(STREAM_ROUTE)

    # -- olay kayıtları ---------------------------------------------------
    def record_connect(self, now_ms: int, route: Optional[str] = None) -> None:
        """Bağlantı kuruldu. `route` verilirse rotalı mod: **tüm** rotalar bağlıysa bağlı."""
        self._last_msg_ms = int(now_ms)
        if route is None:
            self._connected = True
            self._single_connected_at = int(now_ms)
            return
        self._connected_routes.add(route)
        self._route_connected_at[route] = int(now_ms)
        self._connected = (
            set(self._expected_routes).issubset(self._connected_routes)
            if self._expected_routes
            else True
        )

    def record_disconnect(self, route: Optional[str] = None) -> None:
        """Bağlantı koptu. Rotalı modda tek rota kopması **bütün** kapıyı kapatır.

        Gerekçe: market rotası (aggTrade+markPrice) koptuğunda yarısı kör bir motorla
        emir açmak, veri uydurmaktır — kısmi kesinti de kesintidir.
        """
        if route is None:
            self._connected = False
            return
        self._connected_routes.discard(route)
        self._connected = False

    def record_message(self, now_ms: int, stream: Optional[str] = None) -> None:
        """Yalnız bağlıyken sayılır: kopukken gelen artık mesaj sayılmaz.

        `stream` verilirse akış tipi başına sayaç/yaş da güncellenir (T0.1).
        """
        if not self._connected:
            return
        self._last_msg_ms = int(now_ms)
        self._messages_total += 1
        if stream:
            self._stream_last_ms[str(stream)] = int(now_ms)
            self._stream_counts[str(stream)] = self._stream_counts.get(str(stream), 0) + 1

    def record_latency(self, latency_ms: float) -> None:
        value = int(latency_ms)
        if value >= 0:
            self._latency_ms = value

    # -- durum ------------------------------------------------------------
    def snapshot(self, now_ms: int) -> FeedHealth:
        # Yaş, bağlantı kopsa da raporlanır: "veri aldıktan sonra koptu" ile
        # "hiç veri almadı" ayrımı karar kapısında kritik (bkz. allows_trading).
        age: Optional[int] = None
        if self._last_msg_ms is not None:
            age = max(0, int(now_ms) - self._last_msg_ms)

        if not self._connected:
            status = STATUS_RECONNECTING
        elif age is not None and age > self._stale_limit_ms:
            status = STATUS_STALE
        else:
            status = STATUS_CONNECTED

        stream_report: dict[str, dict] = {}
        for name in sorted(set(self._stream_counts) | set(self._registered_streams)):
            last = self._stream_last_ms.get(name)
            route = STREAM_ROUTE.get(name, "?")
            # DİKKAT: değişken adı `stream_age` — `age` (global yaş) gölgelenirse
            # FeedHealth yanlış yaş raporlar (ilk sürümde bu hata vardı).
            stream_age = None if last is None else max(0, int(now_ms) - last)
            if name in NEVER_STALE_STREAMS:
                stale = False
            elif last is not None:
                stale = stream_age is not None and stream_age > self._stale_limit_ms
            else:
                # Hiç mesaj gelmedi: bağlantı `stale_limit`'ten eskimişse akış ölüdür.
                # (F1 tam buydu: bookTicker akarken aggTrade hiç gelmiyordu.)
                connected_at = self._route_connected_at.get(route, self._single_connected_at)
                stale = connected_at is not None and (
                    int(now_ms) - connected_at
                ) > self._stale_limit_ms
            stream_report[name] = {
                "age_ms": stream_age,
                "messages": self._stream_counts.get(name, 0),
                "route": route,
                "stale": bool(stale),
            }

        return FeedHealth(
            status=status,
            is_tradable=status == STATUS_CONNECTED,
            latency_ms=self._latency_ms,
            last_msg_age_ms=age,
            streams=self._streams,
            messages_total=self._messages_total,
            updated_at_ms=int(now_ms),
            feed_streams=stream_report,
        )


def stale_streams(health: FeedHealth, requires: Sequence[str] = ()) -> tuple[str, ...]:
    """`requires` içindeki akışlardan bayat/sessiz olanlar (T0.1 kapısı).

    Kural: akış **hiç mesaj almamışsa** (süreç yeni başladı ya da o rota ölü) kapı açık
    kalır — soğuk başlangıçta trading'i kilitlememek için; ama bayatlamışsa kapanır.
    `PUBLIC`/`MARKET` gibi rota adları da verilebilir: rota geneli ölçülür.
    """
    streams = (health.feed_streams or {})
    if not streams:
        return ()
    out: list[str] = []
    for name in requires:
        info = streams.get(name)
        if info is None:
            # Rota adı mı? (ör. "market") → rotanın **sıklık beklenen** akışlarına bak.
            # `forceOrder` seyrek olduğu için rota kararında sayılmaz: sessiz rota,
            # forceOrder'ın hiç gelmemesiyle değil aggTrade/markPrice'ın ölmesiyle anlaşılır.
            route_streams = [
                s
                for s, i in streams.items()
                if i.get("route") == name and s not in NEVER_STALE_STREAMS
            ]
            if route_streams:
                if all(i.get("stale") for i in (streams[s] for s in route_streams)):
                    out.append(name)
                continue
            continue
        if info.get("stale"):
            out.append(name)
    return tuple(out)


def allows_trading(health: FeedHealth, requires: Sequence[str] = ()) -> bool:
    """Bu sağlık fotoğrafıyla emir açılabilir mi?

    Kural (sessiz hata yerine açık ret):
      * `STALE` → hayır: elimizde fiyat var ama bayat, üstüne işlem açmak veri
        uydurmaktır.
      * Veri aldıktan sonra kopmuş `RECONNECTING` → hayır: son fiyat bayat sayılır.
      * Hiç veri almamış taze süreç → evet: `execute_order` zaten en güncel
        book/depth verisi olmadan emir açamıyor (o kontrol ayrı ve yerinde).
    """
    if health.status == STATUS_STALE:
        return False
    if health.status == STATUS_RECONNECTING and health.last_msg_age_ms is not None:
        return False
    # T0.1: trader'ın besleyen akışları bayatsa emir açılmaz (sessiz körlük yasak).
    if stale_streams(health, requires):
        return False
    return True


def trader_requires(trader_id: str) -> tuple[str, ...]:
    """Trader'ın sinyal üretmek için ihtiyaç duyduğu akışlar."""
    return TRADER_STREAM_DEPS.get(str(trader_id), ())
