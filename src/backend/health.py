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
        }


class FeedHealthTracker:
    """Feed olaylarını sağlık durumuna çeviren küçük, durumsuz sayaç."""

    def __init__(
        self,
        streams: Sequence[str] = (),
        stale_limit_ms: int = STALE_LIMIT_MS,
    ) -> None:
        self._streams: Tuple[str, ...] = tuple(streams)
        self._stale_limit_ms = max(1, int(stale_limit_ms))
        self._connected = False
        self._last_msg_ms: Optional[int] = None
        self._latency_ms: Optional[int] = None
        self._messages_total = 0

    # -- olay kayıtları ---------------------------------------------------
    def record_connect(self, now_ms: int) -> None:
        self._connected = True
        self._last_msg_ms = int(now_ms)

    def record_disconnect(self) -> None:
        self._connected = False

    def record_message(self, now_ms: int) -> None:
        """Yalnız bağlıyken sayılır: kopukken gelen artık mesaj sayılmaz."""
        if not self._connected:
            return
        self._last_msg_ms = int(now_ms)
        self._messages_total += 1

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

        return FeedHealth(
            status=status,
            is_tradable=status == STATUS_CONNECTED,
            latency_ms=self._latency_ms,
            last_msg_age_ms=age,
            streams=self._streams,
            messages_total=self._messages_total,
            updated_at_ms=int(now_ms),
        )


def allows_trading(health: FeedHealth) -> bool:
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
    return True
