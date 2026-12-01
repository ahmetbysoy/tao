"""Faz B — Adaptasyon motoru testleri (B1–B5).

Kanıtlanan sözleşmeler:
  * aynı işlem geçmişi → aynı metrik/parametre (rastgelelik yok),
  * kötü performans riski çeker, iyi performans kontrollü büyütür,
  * rejim (TREND/RANGE/STORM) trader davranışını değiştirir,
  * borç baskısı > 60 trader'ı agresifleştirir,
  * parametreler PARAM_BOUNDS dışına çıkamaz,
  * adaptasyon gerçekten işlem boyutunu/kaldıracı etkiler ve olay üretir.
"""

import pathlib

import pytest

from src.backend.ledger import DebtLedger, SupabaseSync
from src.backend.feed import BookTickerEvent
from src.backend.regime import RANGE, STORM, TREND, detect_regime
from src.backend.traders import TradeSignal
from src.backend.traders.calibration import (
    MIN_SAMPLES,
    PARAM_BOUNDS,
    RECALIBRATE_EVERY_TRADES,
    calibrate,
    clamp_params,
)
from src.backend.traders.perf import TradeRecord, compute_metrics
from src.backend.worker import TefeciWorker

ROOT = pathlib.Path(__file__).resolve().parents[1]


def _records(pnls):
    return [
        TradeRecord(
            trader_id="selo",
            symbol="BTCUSDT",
            side="LONG",
            leverage=20,
            pnl=float(p),
            regime="RANGE",
            closed_ms=1_700_000_000_000 + i,
        )
        for i, p in enumerate(pnls)
    ]


def _worker():
    worker = TefeciWorker(symbols=("btcusdt", "ethusdt", "solusdt"))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    return worker


# ---------------------------------------------------------------- B1: metrikler


def test_perf_metrics_are_deterministic():
    pnls = [10.0, -5.0, 20.0, -20.0, 5.0]
    first = compute_metrics(_records(pnls), starting_equity=1000.0)
    second = compute_metrics(_records(pnls), starting_equity=1000.0)

    assert first == second
    assert first.n == 5
    assert first.wins == 3 and first.losses == 2
    assert first.win_rate == pytest.approx(0.6)
    assert first.net_pnl == pytest.approx(10.0)
    assert first.expectancy == pytest.approx(2.0)
    # Equity: 1010, 1005, 1025, 1005, 1010 → peak 1025, dip 1005 → %1.95
    assert first.max_drawdown_pct == pytest.approx(1.95, abs=0.01)
    assert first.max_drawdown_pct > 0
    assert isinstance(first.sharpe, float)

    # Boş geçmis bölme hatası üretmez.
    empty = compute_metrics([], starting_equity=1000.0)
    assert (empty.n, empty.win_rate, empty.sharpe, empty.max_drawdown_pct) == (0, 0.0, 0.0, 0.0)


# ---------------------------------------------------------------- B4: rejim


def test_regime_comes_from_real_price_series():
    trending = [100.0 * (1.001 ** i) for i in range(40)]
    flat = [100.0, 100.1, 99.9, 100.05, 100.0] * 8
    stormy = [100.0, 104.0, 97.0, 105.0, 96.0, 104.5, 97.5, 105.5] * 5

    assert detect_regime(trending) == TREND
    assert detect_regime(flat) == RANGE
    assert detect_regime(stormy) == STORM
    # forceOrder yoğunluğu tek başına STORM üretir.
    assert detect_regime(flat, forceorder_count=6) == STORM
    # Yetersiz veri → nötr varsayılan (uydurma rejim yok).
    assert detect_regime([100.0, 100.1, 100.2]) == RANGE
    # Determinizm: 50 kez aynı cevap.
    assert {detect_regime(stormy) for _ in range(50)} == {STORM}


def test_two_regimes_produce_different_behaviour():
    trader_a = _worker().trader_map["selo"]
    trader_b = _worker().trader_map["selo"]
    assert trader_a.perf.n == 0 and trader_b.perf.n == 0  # aynı başlangıç durumu

    params_range, reasons_range = calibrate(trader_a.params, trader_a.perf, RANGE, 0)
    params_storm, reasons_storm = calibrate(trader_b.params, trader_b.perf, STORM, 0)

    assert params_range != params_storm
    assert params_storm["max_lev"] < params_range["max_lev"]
    assert params_storm["sl_tightness"] < params_range["sl_tightness"]
    assert params_storm["margin_scale"] < params_range["margin_scale"]
    assert any("STORM" in r for r in reasons_storm)
    assert reasons_range == []


# ---------------------------------------------------------------- B2/B3: kalibrasyon


def test_bad_performance_de_risks_and_good_performance_grows():
    base = clamp_params({"margin_scale": 1.0, "max_lev": 20.0, "sl_tightness": 1.0})

    bad = compute_metrics(_records([-10.0] * MIN_SAMPLES), starting_equity=1000.0)
    good = compute_metrics(_records([10.0] * MIN_SAMPLES), starting_equity=1000.0)

    bad_params, bad_reasons = calibrate(base, bad, RANGE, 0)
    good_params, good_reasons = calibrate(base, good, RANGE, 0)

    assert bad_params["margin_scale"] < base["margin_scale"]
    assert bad_params["max_lev"] < base["max_lev"]
    assert any("kötü performans" in r for r in bad_reasons)

    assert good_params["margin_scale"] > base["margin_scale"]
    assert any("iyi performans" in r for r in good_reasons)

    # Veri yoksa kalibrasyon gerekçe üretmez (uydurma yok).
    none_params, none_reasons = calibrate(base, compute_metrics([]), RANGE, 0)
    assert none_params == base and none_reasons == []


def test_debt_pressure_above_60_turns_trader_aggressive():
    base = clamp_params({"margin_scale": 1.0, "max_lev": 20.0, "sl_tightness": 1.0})
    metrics = compute_metrics([])

    calm, calm_reasons = calibrate(base, metrics, RANGE, 59)
    pressed, pressed_reasons = calibrate(base, metrics, RANGE, 61)

    assert calm == base and calm_reasons == []
    assert pressed["margin_scale"] > base["margin_scale"]
    assert pressed["max_lev"] > base["max_lev"]
    assert pressed["sl_tightness"] < base["sl_tightness"]
    assert any("borç baskısı" in r.lower() for r in pressed_reasons)


def test_drawdown_guard_cuts_risk():
    base = clamp_params({"margin_scale": 1.0, "max_lev": 20.0, "sl_tightness": 1.0})
    pnls = [50.0, -120.0] * (MIN_SAMPLES // 2)  # derin düşüş üreten gerçek seri
    metrics = compute_metrics(_records(pnls), starting_equity=1000.0)
    assert metrics.max_drawdown_pct > 15.0
    # Net beklenti 0 civarı olduğu için kalibrasyon ölçütü drawdown korumasıdır.
    guarded, reasons = calibrate(base, metrics, RANGE, 0)
    assert guarded["margin_scale"] < base["margin_scale"]
    assert any("drawdown" in r.lower() for r in reasons)


def test_params_never_escape_bounds_under_repeated_calibration():
    params = clamp_params({"margin_scale": 1.0, "max_lev": 20.0, "sl_tightness": 1.0})
    good = compute_metrics(_records([100.0] * MIN_SAMPLES), starting_equity=1000.0)

    for _ in range(200):
        params, _ = calibrate(params, good, RANGE, 100)
        for key, (low, high) in PARAM_BOUNDS.items():
            assert low <= params[key] <= high

    # Agresif yönde tavan: margin_scale 1.50 ve max_lev 75'te durur.
    assert params["margin_scale"] == pytest.approx(PARAM_BOUNDS["margin_scale"][1])
    assert params["max_lev"] == pytest.approx(PARAM_BOUNDS["max_lev"][1])


def test_recalibration_needs_samples_then_fires_every_window():
    trader = _worker().trader_map["selo"]
    now = 1_700_000_000_000

    assert trader.maybe_recalibrate(now, RANGE, 0) is False  # veri yok

    for i in range(MIN_SAMPLES - 1):
        trader.record_trade(_records([-1.0] * (i + 1))[-1])
    assert trader.maybe_recalibrate(now, RANGE, 0) is False  # eşik altı

    trader.record_trade(_records([-1.0] * MIN_SAMPLES)[-1])
    assert trader.perf.n == MIN_SAMPLES
    assert trader.maybe_recalibrate(now, RANGE, 0) is True
    assert trader.params["margin_scale"] < 1.0
    assert trader.last_calibration_change  # günlük için okunur fark
    assert trader.calibration_count == 1

    # Aynı veriyle hemen tekrar tetiklenmez; 20 işlem sonra tekrar tetiklenir.
    assert trader.maybe_recalibrate(now + 1, RANGE, 0) is False
    for _ in range(RECALIBRATE_EVERY_TRADES):
        trader.record_trade(_records([-1.0])[0])
    assert trader.maybe_recalibrate(now + 2, RANGE, 0) is True
    assert trader.calibration_count == 2


# ---------------------------------------------------------------- B3/B5: işlem etkisi


@pytest.mark.asyncio
async def test_execute_order_applies_adapted_margin_and_leverage_cap():
    worker = _worker()
    worker.feed.latest_book["BTCUSDT"] = BookTickerEvent(
        symbol="BTCUSDT",
        bid_price=100.0,
        ask_price=100.1,
        bid_qty=500.0,
        ask_qty=500.0,
        event_time_ms=1,
    )
    selo = worker.trader_map["selo"]

    base_params = dict(selo.params)
    signal = TradeSignal(
        trader_id="selo",
        symbol="BTCUSDT",
        side="LONG",
        leverage=50,
        margin_fraction=0.35,
        stop_loss=99.0,
        take_profit=101.0,
        reason="adaptasyon testi",
        signal_snapshot={},
    )
    pos = await worker.execute_order(signal)
    assert pos is not None
    # Adapte edilmiş kaldıraç üst sınırı uygulandı (varsayılan 75 → 50 kalır ama cap ≤ 75).
    assert pos.leverage <= int(selo.params["max_lev"])

    # Trader'ın kaldıraç sınırı elle düşürülünce emir de düşer.
    selo.params["max_lev"] = 10.0
    worker.balances["selo"] = 1000.0
    worker.positions.clear()
    pos2 = await worker.execute_order(signal)
    assert pos2 is not None and pos2.leverage == 10

    # Marj ölçeği gerçek pozisyon boyutunu değiştirir.
    worker.positions.clear()
    worker.balances["selo"] = 1000.0
    big = await worker.execute_order(signal)
    worker.positions.clear()
    worker.balances["selo"] = 1000.0
    selo.params = clamp_params({**base_params, "margin_scale": 0.5})
    small = await worker.execute_order(signal)
    assert big is not None and small is not None
    assert small.isolated_margin < big.isolated_margin


@pytest.mark.asyncio
async def test_adaptation_writes_log_event_when_params_change():
    worker = _worker()
    written = []

    async def fake_insert(event_type, trader_id, message, payload=None):
        written.append((event_type, trader_id, message, payload or {}))

    worker.ledger.sync.insert_event = fake_insert  # type: ignore[assignment]
    selo = worker.trader_map["selo"]
    for i in range(MIN_SAMPLES):
        selo.record_trade(_records([-5.0] * MIN_SAMPLES)[i])
    selo.debt_pressure_pct = 0

    changed = await worker._recalibrate_trader(selo)
    assert changed is True
    assert written and written[-1][0] == "STRATEGY_ADAPTATION"
    assert written[-1][1] == "selo"
    payload = written[-1][3]
    assert payload["params"]["max_lev"] < 75
    assert payload["trades"] == MIN_SAMPLES
    assert "regime" in payload

    # Değişiklik yoksa günlük kirletilmez.
    written.clear()
    assert await worker._recalibrate_trader(selo) is False
    assert written == []


@pytest.mark.asyncio
async def test_debt_pressure_is_fed_from_real_ledger():
    worker = _worker()
    await worker.ledger.issue_debt(
        trader_id="selo",
        principal=1000.0,
        interest_rate=0.10,
        compounding_period_s=60,
        duration_s=600,
    )
    pressure = await worker._refresh_trader_pressure("selo")
    assert pressure > 0
    assert worker.trader_map["selo"].debt_pressure_pct == pressure
    # Borcu olmayan trader'ın baskısı sıfırdır.
    assert await worker._refresh_trader_pressure("nuri") == 0
