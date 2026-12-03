"""T0.5 — zaman tabanlı barlar ve gerçek ATR.

Neden: `worker._price_window` `deque(maxlen=120)` ile **tick** biriktiriyordu.
`bookTicker` saniyede ~2.500 mesaj attığı için 120 tick ≈ **0,04 saniye**.
`exit_ladder.atr_from_prices()` bu pencereden ATR üretince "ATR" gerçek 1 dakikalık
ATR'den ~100× küçük çıkıyordu (rapor F5: BTC 0,017 $ vs 10,17 $). Sonuç: TREND
rejimi fiilen erişilemez, takip stopu fiyatın hemen yanına gelir, B-1 (TP = 2,2×ATR)
bu ATR ile TP'yi %0,0001 yapardı.

Bu modül **saf ve deterministtir**: zaman dışarıdan (`now_ms`) verilir, rastgelelik yok.
Bar'lar oluşmadan ATR **0** döner — uydurma sayı üretmek yerine "bilmiyorum" der ve
çıkış merdiveni `hold` kararı verir.

Barlar mum kapanışıyla üretilir; kapanmamış bar ATR'ye girmez (sızıntı yok).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Sequence

__all__ = [
    "Bar",
    "BarAggregator",
    "ATR_PERIOD",
    "atr_from_bars",
    "realized_vol_from_bars",
    "RegimeVote",
    "regime_from_bars",
]

#: Wilder ATR periyodu (14 bar).
ATR_PERIOD = 14


@dataclass(frozen=True, slots=True)
class Bar:
    """Tek bir OHLC barı. `start_ms` bar'ın açılış zamanı (interval sınırına hizalı)."""

    start_ms: int
    open: float
    high: float
    low: float
    close: float

    @property
    def true_range(self) -> float:
        return self.high - self.low


class BarAggregator:
    """Fiyat tick'lerinden sabit aralıklı OHLC barları üretir. Saf, ağsız."""

    def __init__(self, interval_ms: int = 60_000, max_bars: int = 600) -> None:
        if interval_ms <= 0:
            raise ValueError("interval_ms > 0 olmalı")
        self.interval_ms = int(interval_ms)
        self.max_bars = max(1, int(max_bars))
        self._bars: List[Bar] = []
        self._current: Optional[Bar] = None

    # -- durum ---------------------------------------------------------
    @property
    def closed_bars(self) -> Sequence[Bar]:
        return tuple(self._bars)

    @property
    def current(self) -> Optional[Bar]:
        return self._current

    def _bucket(self, ts_ms: int) -> int:
        return (int(ts_ms) // self.interval_ms) * self.interval_ms

    # -- besleme -------------------------------------------------------
    def add_price(self, price: float, ts_ms: int) -> Optional[Bar]:
        """Tick ekler. Bar kapandıysa kapanan barı döndürür (aksi halde None)."""
        if price is None or price <= 0:
            return None
        bucket = self._bucket(ts_ms)
        closed: Optional[Bar] = None

        if self._current is None:
            self._current = Bar(bucket, price, price, price, price)
            return None

        if bucket > self._current.start_ms:
            closed = self._current
            self._bars.append(closed)
            if len(self._bars) > self.max_bars:
                self._bars = self._bars[-self.max_bars :]
            self._current = Bar(bucket, price, price, price, price)
            return closed

        if bucket < self._current.start_ms:
            # Geç gelen (out-of-order) tick: geçmiş barı geri açmayız, yok sayarız.
            return None

        cur = self._current
        self._current = Bar(
            cur.start_ms, cur.open, max(cur.high, price), min(cur.low, price), price
        )
        return None

    def add_bar(self, bar: Bar) -> None:
        """Dışarıdan hazır bar eklemek (replay/backtest ve testler için)."""
        self._bars.append(bar)
        if len(self._bars) > self.max_bars:
            self._bars = self._bars[-self.max_bars :]


def atr_from_bars(bars: Sequence[Bar], period: int = ATR_PERIOD) -> float:
    """Kapanmış barlardan basit ATR (True Range ortalaması).

    Yeterli bar yoksa **0.0** döner: "ATR yok" demek, uyduruk küçük sayı üretmekten
    iyidir (çıkış merdiveni bu durumda `hold` der).
    """
    if not bars or len(bars) < period:
        return 0.0
    trs = [max(b.true_range, 0.0) for b in bars[-period:]]
    value = sum(trs) / len(trs)
    return float(value) if value > 0 else 0.0


def realized_vol_from_bars(bars: Sequence[Bar]) -> float:
    """Bar başına **ortalama True Range / kapanış** (volatilite ölçüsü).

    Kapanış-kapanış getirisinin standart sapması yanıltıcıydı: testere dişi bir
    piyasada kapanışlar aynı kalır, sapma 0 çıkar, ama fiyat her barlarda %4 sıçrar.
    True Range tabanlı ölçü bu durumu STORM olarak görür — olması gereken de bu.
    """
    if not bars:
        return 0.0
    values = [
        (bar.true_range / bar.close)
        for bar in bars
        if bar.close > 0 and bar.true_range > 0
    ]
    if not values:
        return 0.0
    return float(sum(values) / len(values))


@dataclass(frozen=True, slots=True)
class RegimeVote:
    """Bar tabanlı rejim önerisi (davranışı değiştirmez, ölçüm/karşılaştırma için)."""

    regime: str
    realized_vol: float
    net_move_pct: float
    samples: int

    def as_dict(self) -> dict:
        return {
            "regime": self.regime,
            "realized_vol": self.realized_vol,
            "net_move_pct": self.net_move_pct,
            "samples": self.samples,
        }


def regime_from_bars(
    bars: Sequence[Bar],
    trend_move_pct: float = 0.005,
    storm_vol: float = 0.004,
    min_bars: int = 5,
) -> RegimeVote:
    """Bar tabanlı rejim oku (TREND / STORM / RANGE).

    Eşikler **bar** verisi için tanımlıdır (tick verisi için değil!): bir barda
    %0,4 true-range = STORM; pencere net hareketi %0,5 = TREND. Bu fonksiyon
    şimdilik yalnız raporlama/karşılaştırma için kullanılıyor: `worker.current_regime`
    davranışını değiştirmek denge kararıdır (bkz. `docs/KARARLAR.md` B-4).
    """
    if not bars or len(bars) < min_bars:
        return RegimeVote("UNKNOWN", 0.0, 0.0, len(bars or ()))

    window = bars[-min(len(bars), 60) :]
    first, last = window[0].open, window[-1].close
    net_move = (last - first) / first if first > 0 else 0.0
    vol = realized_vol_from_bars(window)

    if vol >= storm_vol:
        regime = "STORM"
    elif abs(net_move) >= trend_move_pct:
        regime = "TREND"
    else:
        regime = "RANGE"
    return RegimeVote(regime, vol, net_move * 100.0, len(window))
