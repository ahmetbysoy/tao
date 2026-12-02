"""T-ILH-04 — CVD (taker alıcı/satıcı baskısı) + likidasyon patlaması katmanı.

Kaynak: `ahmetbysoy/tefeci` → `binanceFeed.ts:650-700`. 5 dakikalık aggTrade
penceresinden `cvdRatio` (0-1) ve `liquidationBurstSide` üretiyordu; Kemal'in
sahte-duvar vetosu ve Selo'nun momentum teyidi buna bağlıydı. TAO'da aggTrade
tek tek işleniyor, **kümülatif baskı ölçülmüyor**.

Tasarım kuralı (repodaki hatayı tekrarlamamak için): pencere toplamı **O(1)
amortize** — kuyruk + çalışan toplam. Her mesajda tam tarama YOK.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.flow import (
    CVD_WINDOW_MS,
    LIQ_BURST_WINDOW_MS,
    MAX_RECORDS_PER_SYMBOL,
    FlowTracker,
)

REPO = Path(__file__).resolve().parents[1]


def _buy(t: FlowTracker, now: int, qty: float = 1000.0, symbol: str = "BTCUSDT") -> None:
    t.record_trade(symbol, ts_ms=now, quote_qty=qty, is_buyer_maker=False)


def _sell(t: FlowTracker, now: int, qty: float = 1000.0, symbol: str = "BTCUSDT") -> None:
    t.record_trade(symbol, ts_ms=now, quote_qty=qty, is_buyer_maker=True)


# --- CVD uçları -------------------------------------------------------------

def test_all_buyers_gives_ratio_one():
    t = FlowTracker()
    for i in range(5):
        _buy(t, 1_000 + i)
    snap = t.snapshot("BTCUSDT", now_ms=2_000)
    assert snap.cvd_ratio == pytest.approx(1.0)
    assert snap.taker_buy_notional == pytest.approx(5000.0)
    assert snap.taker_sell_notional == pytest.approx(0.0)


def test_all_sellers_gives_ratio_zero():
    t = FlowTracker()
    for i in range(5):
        _sell(t, 1_000 + i)
    assert t.snapshot("BTCUSDT", now_ms=2_000).cvd_ratio == pytest.approx(0.0)


def test_balanced_flow_gives_half():
    t = FlowTracker()
    _buy(t, 1_000, 500.0)
    _sell(t, 1_001, 500.0)
    snap = t.snapshot("BTCUSDT", now_ms=2_000)
    assert snap.cvd_ratio == pytest.approx(0.5)
    assert snap.trades == 2


def test_empty_symbol_is_neutral_not_crash():
    snap = FlowTracker().snapshot("SOLUSDT", now_ms=1_000)
    assert snap.cvd_ratio == pytest.approx(0.5)
    assert snap.trades == 0
    assert snap.stale is True


# --- pencere davranışı ------------------------------------------------------

def test_trades_outside_window_are_dropped():
    t = FlowTracker()
    _buy(t, 0)                      # pencere dışı
    _sell(t, CVD_WINDOW_MS + 1_000)  # pencere içi
    snap = t.snapshot("BTCUSDT", now_ms=CVD_WINDOW_MS + 1_000)
    assert snap.taker_buy_notional == 0.0
    assert snap.taker_sell_notional == pytest.approx(1_000.0)
    assert snap.cvd_ratio == pytest.approx(0.0)


def test_window_expiry_is_amortized_not_full_scan():
    """Kuyruk temizliği çalışan toplamı da düşürmeli (yeniden toplama yok)."""
    t = FlowTracker()
    _buy(t, 0, 100.0)
    _buy(t, CVD_WINDOW_MS + 5, 50.0)
    snap = t.snapshot("BTCUSDT", now_ms=CVD_WINDOW_MS + 5)
    assert snap.taker_buy_notional == pytest.approx(50.0), "eski kayıt toplamdan düşmedi"


def test_stale_flag_when_last_trade_older_than_window():
    t = FlowTracker()
    _buy(t, 0)
    assert t.snapshot("BTCUSDT", now_ms=CVD_WINDOW_MS + 1).stale is True
    _buy(t, CVD_WINDOW_MS + 2_000)
    assert t.snapshot("BTCUSDT", now_ms=CVD_WINDOW_MS + 2_500).stale is False


def test_memory_is_bounded_per_symbol():
    t = FlowTracker()
    for i in range(MAX_RECORDS_PER_SYMBOL + 500):
        _buy(t, i % 1_000, 10.0)
    assert len(t._trades["BTCUSDT"]) <= MAX_RECORDS_PER_SYMBOL


# --- likidasyon patlaması ---------------------------------------------------

def test_liquidation_burst_side():
    t = FlowTracker()
    # "SELL" tarafı likidasyon → long'lar tasfiye oldu
    t.record_liquidation("BTCUSDT", ts_ms=1_000, notional=50_000.0, side="SELL")
    t.record_liquidation("BTCUSDT", ts_ms=1_100, notional=80_000.0, side="SELL")
    snap = t.snapshot("BTCUSDT", now_ms=2_000)
    assert snap.liq_burst_side == "LONG"
    assert snap.liq_notional == pytest.approx(130_000.0)


def test_liquidation_burst_expires():
    t = FlowTracker()
    t.record_liquidation("BTCUSDT", ts_ms=1_000, notional=50_000.0, side="BUY")
    snap = t.snapshot("BTCUSDT", now_ms=1_000 + LIQ_BURST_WINDOW_MS + 1)
    assert snap.liq_burst_side is None
    assert snap.liq_notional == 0.0


def test_snapshot_is_json_serializable():
    t = FlowTracker()
    _buy(t, 1_000)
    data = t.snapshot("BTCUSDT", now_ms=1_500).as_dict()
    assert set(data) >= {"cvd_ratio", "taker_buy_notional", "taker_sell_notional", "trades", "liq_burst_side", "stale"}
    assert isinstance(data["cvd_ratio"], float)


def test_flow_module_has_no_randomness():
    src = (REPO / "src" / "backend" / "flow.py").read_text(encoding="utf-8")
    assert "random" not in src.lower()


# --- trader entegrasyonu ----------------------------------------------------

@pytest.mark.asyncio
async def test_kemal_vetoes_wall_when_cvd_is_selling():
    from src.backend.feed import DepthEvent
    from src.backend.traders.kemal import TahtaKemal

    flow = FlowTracker()
    for i in range(4):
        _sell(flow, 1_000 + i, 5_000.0)  # CVD satıcı taraf

    kemal = TahtaKemal()
    kemal.flow = flow
    # Duvardan önce MA için fiyat geçmişi
    from src.backend.feed import BookTickerEvent

    for i in range(6):
        await kemal.on_event(
            BookTickerEvent(
                symbol="BTCUSDT",
                bid_price=100.0,
                bid_qty=1.0,
                ask_price=100.02,
                ask_qty=1.0,
                event_time_ms=1_000 + i * 10,
            )
        )
    signal = await kemal.on_event(
        DepthEvent(
            symbol="BTCUSDT",
            bids=((99.99, 90.0), (99.98, 80.0)),
            asks=((100.01, 4.0), (100.02, 3.0)),
            event_time_ms=2_000,
        )
    )
    assert signal is None, "duvar var ama CVD satıcı → sahte duvar vetosu"
    assert kemal.last_veto.get("BTCUSDT"), "veto gerekçesi kaydedilmeli"


@pytest.mark.asyncio
async def test_kemal_takes_wall_when_cvd_confirms():
    from src.backend.feed import BookTickerEvent, DepthEvent
    from src.backend.traders.kemal import TahtaKemal

    flow = FlowTracker()
    for i in range(4):
        _buy(flow, 1_000 + i, 5_000.0)

    kemal = TahtaKemal()
    kemal.flow = flow
    for i in range(6):
        await kemal.on_event(
            BookTickerEvent(
                symbol="BTCUSDT",
                bid_price=100.0,
                bid_qty=1.0,
                ask_price=100.02,
                ask_qty=1.0,
                event_time_ms=1_000 + i * 10,
            )
        )
    signal = await kemal.on_event(
        DepthEvent(
            symbol="BTCUSDT",
            bids=((99.99, 90.0), (99.98, 80.0)),
            asks=((100.01, 4.0), (100.02, 3.0)),
            event_time_ms=2_000,
        )
    )
    assert signal is not None
    assert "cvd_ratio" in signal.signal_snapshot


@pytest.mark.asyncio
async def test_selo_requires_flow_confirmation():
    from src.backend.feed import AggTradeEvent
    from src.backend.traders.selo import SeloRoket

    # CVD satıcı taraf: 5x 10k market buy'a rağmen pencere satıcı dolu
    flow = FlowTracker()
    for i in range(20):
        _sell(flow, 900 + i, 50_000.0)

    selo = SeloRoket()
    selo.flow = flow
    signals = []
    for i in range(5):
        sig = await selo.on_event(
            AggTradeEvent(
                symbol="BTCUSDT",
                price=100.0,
                qty=150.0,
                quote_qty=15_000.0,
                is_buyer_maker=False,
                trade_time_ms=1_000 + i * 100,
            )
        )
        if sig:
            signals.append(sig)
    assert signals == [], "akış teyidi yoksa Selo sinyal üretmemeli"
