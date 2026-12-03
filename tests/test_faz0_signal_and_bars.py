"""T0.4 — sinyal geçerliliği (F4) ve T0.5 — zaman tabanlı bar/ATR (F5).

F4 (ölçüldü): Mehmet'in stop'u `liq.avg × 1,001` sabit, giriş ise bounce'un ilk
tick'i. Bounce <%0,10 iken stop girişin **üstünde** kalıyor, pozisyon bir sonraki
`bookTicker`'da anında kapanıyordu (50× kaldıraçta her seferinde ~%1 özkaynak fee).

F5 (ölçüldü): `deque(maxlen=120)` bookTicker tick'leri 120 tick ≈ 0,04 sn → "ATR"
gerçek 1 dakikalık ATR'nin ~1/100'ü. TREND rejimi erişilemez, takip stopu fiyatın
hemen yanında. Bu testler ATR'nin artık **barlardan** geldiğini doğrular.
"""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

from src.backend.bars import (
    ATR_PERIOD,
    Bar,
    BarAggregator,
    atr_from_bars,
    realized_vol_from_bars,
    regime_from_bars,
)
from src.backend.feed import BookTickerEvent, ForceOrderEvent
from src.backend.signal_guard import MIN_RISK_PCT, validate_signal
from src.backend.traders.mehmet import FitilciMehmet

COMPONENTS = Path(__file__).resolve().parents[1] / "src"


# ---------------------------------------------------------------- F4: Mehmet
@pytest.mark.parametrize(
    "bounce_pct",
    [0.0003, 0.0006, 0.0010, 0.0015],
    ids=["+0.03%", "+0.06%", "+0.10%", "+0.15%"],
)
def test_mehmet_does_not_emit_signals_with_stop_on_wrong_side(bounce_pct):
    """Rapor F4'ün 4 senaryosu: stop girişin üstünde kalacaksa sinyal YOK."""
    mehmet = FitilciMehmet()
    liq = 60_000.0
    asyncio.run(
        mehmet.on_event(ForceOrderEvent("BTCUSDT", "SELL", liq, liq, 10, 600_000, 1_000))
    )
    mid = liq * (1 + bounce_pct)
    signal = asyncio.run(
        mehmet.on_event(BookTickerEvent("BTCUSDT", mid - 0.5, 1, mid + 0.5, 1, 1_100))
    )
    assert signal is None, f"+%{bounce_pct * 100:.2f} bounce ile geçersiz stop'lu sinyal üretildi"


def test_mehmet_emits_signal_when_bounce_is_large_enough():
    mehmet = FitilciMehmet()
    liq = 60_000.0
    asyncio.run(
        mehmet.on_event(ForceOrderEvent("BTCUSDT", "SELL", liq, liq, 10, 600_000, 1_000))
    )
    mid = liq * 1.004  # %0,4 bounce → stop geçerli
    signal = asyncio.run(
        mehmet.on_event(BookTickerEvent("BTCUSDT", mid - 0.5, 1, mid + 0.5, 1, 1_100))
    )
    assert signal is not None
    assert signal.stop_loss < mid, "LONG stop girişin altında olmalı"


def test_mehmet_keeps_wick_pending_while_bounce_is_small():
    """Küçük bounce sinyali yakmaz: sonraki (büyük) tick'te hâlâ denenebilmeli."""
    mehmet = FitilciMehmet()
    liq = 60_000.0
    asyncio.run(
        mehmet.on_event(ForceOrderEvent("BTCUSDT", "SELL", liq, liq, 10, 600_000, 1_000))
    )
    small = liq * 1.0005
    assert asyncio.run(
        mehmet.on_event(BookTickerEvent("BTCUSDT", small - 0.5, 1, small + 0.5, 1, 1_100))
    ) is None
    big = liq * 1.004
    assert asyncio.run(
        mehmet.on_event(BookTickerEvent("BTCUSDT", big - 0.5, 1, big + 0.5, 1, 1_200))
    ) is not None


# ------------------------------------------------------- T0.4: genel kapı
@pytest.mark.parametrize(
    "side,entry,stop,expected",
    [
        ("LONG", 100.0, 99.0, True),
        ("LONG", 100.0, 100.5, False),   # stop girişin üstünde → anında kapanır
        ("LONG", 100.0, 100.0, False),   # sıfır mesafe
        ("SHORT", 100.0, 101.0, True),
        ("SHORT", 100.0, 99.5, False),
        ("LONG", 0.0, 99.0, False),      # uydurma referans fiyat
        ("LONG", 100.0, None, True),     # stopsuz sinyal serbest (TP/zaman stopu yönetir)
    ],
)
def test_validate_signal_side_and_distance_rules(side, entry, stop, expected):
    assert validate_signal(side, entry, stop).ok is expected


def test_validate_signal_enforces_min_risk_distance():
    """%0,05 risk mesafesi (fee seviyesi) kabul edilmez."""
    result = validate_signal("LONG", 60_000.0, 59_970.0)  # %0,05
    assert result.ok is False
    assert "risk mesafesi" in result.reason
    ok = validate_signal("LONG", 60_000.0, 60_000.0 * (1 - MIN_RISK_PCT * 2))
    assert ok.ok is True


def test_validate_signal_uses_spread_floor():
    """Spread genişse stop 3 spread'den yakın olamaz."""
    entry, stop = 100.0, 99.8  # %0,2 mesafe (yüzde kuralını geçer)
    assert validate_signal("LONG", entry, stop).ok is True
    assert validate_signal("LONG", entry, stop, spread=0.01).ok is True   # 0,03 < 0,20
    assert validate_signal("LONG", entry, stop, spread=0.1).ok is False  # 0,30 > 0,20


def test_validate_signal_checks_take_profit_side():
    assert validate_signal("LONG", 100.0, 99.0, take_profit=102.0).ok is True
    assert validate_signal("LONG", 100.0, 99.0, take_profit=99.5).ok is False
    assert validate_signal("SHORT", 100.0, 101.0, take_profit=98.0).ok is True
    assert validate_signal("SHORT", 100.0, 101.0, take_profit=101.5).ok is False


def test_worker_rejects_invalid_signal_and_emits_event():
    src = (COMPONENTS / "backend" / "worker.py").read_text(encoding="utf-8")
    assert "validate_signal(" in src, "worker son sözü söylemiyor"
    assert "SIGNAL_INVALID" in src, "ret olayı yazılmıyor (sessiz ret yasak)"
    assert "_signal_invalid_notified" in src, "olay spam koruması yok"


# --------------------------------------------------------- T0.5: bar / ATR
def _bars(prices: list[float], interval: int = 60_000) -> list[Bar]:
    """Her fiyat bir bar; bar içinde ±2$ aralık olsun ki True Range sıfır olmasın."""
    agg = BarAggregator(interval_ms=interval)
    for i, price in enumerate(prices):
        agg.add_price(price - 2, ts_ms=i * interval)
        agg.add_price(price + 2, ts_ms=i * interval + 10)
    return list(agg.closed_bars)


def test_bar_aggregator_closes_bars_on_interval_boundary():
    agg = BarAggregator(interval_ms=1_000)
    agg.add_price(100.0, 1_000)
    agg.add_price(105.0, 1_500)
    agg.add_price(95.0, 1_999)
    assert agg.current is not None and agg.current.high == 105.0
    closed = agg.add_price(101.0, 2_000)  # yeni bar → öncekini kapatır
    assert closed is not None
    assert (closed.open, closed.high, closed.low, closed.close) == (100.0, 105.0, 95.0, 95.0)
    assert agg.closed_bars[-1].start_ms == 1_000


def test_out_of_order_tick_does_not_reopen_closed_bar():
    agg = BarAggregator(interval_ms=1_000)
    agg.add_price(100.0, 2_000)
    assert agg.add_price(50.0, 1_000) is None  # geçmiş bar geri açılmaz
    assert agg.current.close == 100.0


def test_atr_is_zero_until_enough_bars():
    """Uydurma ATR yok: 14 bar dolmadan 0.0 (çıkış merdiveni 'hold' der)."""
    assert atr_from_bars([]) == 0.0
    assert atr_from_bars(_bars([100.0 + i for i in range(ATR_PERIOD - 1)])) == 0.0
    assert atr_from_bars(_bars([100.0 + i for i in range(ATR_PERIOD + 5)])) > 0


def test_bar_atr_is_two_orders_of_magnitude_bigger_than_tick_atr():
    """F5'in özü: 1 dk bar ATR'si tick ATR'sinden ≥100× büyük olmalı."""
    from src.backend.exit_ladder import atr_from_prices

    # 1 dk barlar: her bar ±10$ (≈ %0,017) aralıkla
    bars = []
    price = 60_000.0
    for i in range(ATR_PERIOD + 2):
        bars.append(Bar(i * 60_000, price, price + 10, price - 10, price + 2))
        price += 1
    bar_atr = atr_from_bars(bars)
    # tick penceresi: aynı fiyatın 120 tick'i, milisaniyelik gürültü
    tick_prices = [60_000.0 + (0.01 if i % 2 else -0.01) for i in range(120)]
    tick_atr = atr_from_prices(tick_prices)
    assert bar_atr > tick_atr * 100, f"bar_atr={bar_atr} tick_atr={tick_atr}"


def test_worker_atr_comes_from_one_minute_bars():
    src = (COMPONENTS / "backend" / "worker.py").read_text(encoding="utf-8")
    assert "bars_1m" in src and "atr_from_bars(" in src
    assert "atr_from_prices([px for _, px in window])" not in src, (
        "worker hâlâ tick penceresinden ATR üretiyor (F5)"
    )


def test_regime_from_bars_separates_trend_storm_and_range():
    def series(start: float, step: float, n: int = 30, rng: float = 0.05) -> list[Bar]:
        return [
            Bar(i * 60_000, start + i * step, start + i * step + rng,
                start + i * step - rng, start + i * step)
            for i in range(n)
        ]

    trend = regime_from_bars(series(100.0, 0.05))
    assert trend.regime == "TREND" and trend.net_move_pct > 0

    down = regime_from_bars(series(100.0, -0.05))
    assert down.regime == "TREND" and down.net_move_pct < 0

    # Testere dişi: net hareket 0 ama her barda %4 aralık → STORM
    storm_bars = [
        Bar(i * 60_000, 100.0, 102.0, 98.0, 100.0) for i in range(30)
    ]
    assert regime_from_bars(storm_bars).regime == "STORM"

    flat = [
        Bar(i * 60_000, 100.0, 100.05, 99.95, 100.0)
        for i in range(30)
    ]
    assert regime_from_bars(flat).regime == "RANGE"


def test_regime_requires_minimum_bars():
    vote = regime_from_bars([Bar(0, 100, 101, 99, 100)])
    assert vote.regime == "UNKNOWN"
    assert realized_vol_from_bars([]) == 0.0


def test_worker_regime_behaviour_is_unchanged_pending_decision():
    """Bar tabanlı rejim yalnız raporlanır; davranışı değiştirmek B-4 kararıdır."""
    src = (COMPONENTS / "backend" / "worker.py").read_text(encoding="utf-8")
    assert "regime_vote" in src
    assert "self.current_regime = candidate" in src, "tick rejimi hâlâ davranışı sürüyor"
