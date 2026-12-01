"""B4 — Piyasa rejimi algılama (TREND / RANGE / STORM).

Gerçek veriden türetilir: markPrice serisi (feed'den gelen mid fiyatlar) ve
forceOrder sayısı. Rastgelelik yok, eşikler sabit, aynı girdi → aynı çıktı.

| Rejim  | Ölçüt                                                     |
|--------|-----------------------------------------------------------|
| STORM  | örnek başına ortalama |getiri| > eşik  VEYA  forceOrder yoğun |
| TREND  | pencere toplam hareketi eşiği aşar ve STORM değil          |
| RANGE  | geri kalan her şey (sıkışık, yönsüz)                       |
"""

from __future__ import annotations

from typing import Literal, Sequence

Regime = Literal["TREND", "RANGE", "STORM"]

TREND: Regime = "TREND"
RANGE: Regime = "RANGE"
STORM: Regime = "STORM"

#: Rejim için gereken en az fiyat örneği.
MIN_SAMPLES = 12
#: Örnek başına ortalama mutlak getiri eşiği (0.12%).
STORM_VOL_PER_SAMPLE = 0.0012
#: Pencere içinde bu kadar forceOrder → STORM.
STORM_FORCEORDER_COUNT = 6
#: Pencerede toplam hareket eşiği (0.4%).
TREND_TOTAL_MOVE = 0.004

REGIME_LABELS = {"TREND": "TREND", "RANGE": "RANGE", "STORM": "STORM"}


def _closes_to_returns(closes: Sequence[float]) -> list[float]:
    out: list[float] = []
    for prev, cur in zip(closes, closes[1:]):
        if prev > 0:
            out.append((cur - prev) / prev)
    return out


def realized_vol_per_sample(closes: Sequence[float]) -> float:
    """Örnek başına ortalama mutlak getiri (deterministik)."""
    returns = _closes_to_returns(closes)
    if not returns:
        return 0.0
    return round(sum(abs(r) for r in returns) / len(returns), 8)


def detect_regime(
    closes: Sequence[float],
    forceorder_count: int = 0,
    *,
    min_samples: int = MIN_SAMPLES,
) -> Regime:
    """Fiyat serisinden rejim çıkarır. Yetersiz veri → RANGE (nötr varsayılan)."""
    prices = [float(c) for c in closes if c > 0]
    if len(prices) < max(2, min_samples):
        return RANGE

    vol = realized_vol_per_sample(prices)
    if vol > STORM_VOL_PER_SAMPLE or forceorder_count >= STORM_FORCEORDER_COUNT:
        return STORM

    first, last = prices[0], prices[-1]
    total_move = (last - first) / first if first > 0 else 0.0
    if abs(total_move) >= TREND_TOTAL_MOVE:
        return TREND
    return RANGE
