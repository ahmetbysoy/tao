"""
Data accuracy unit tests for TAO Visual Intelligence Revolution (FAZ 1–7).
Validates EMA, VWAP, realized volatility, price-bucketed real market liquidation density,
Price/OI Pearson correlation, Max Drawdown %, and Profit Factor.
"""

import math
from src.backend.quant_analytics import (
    align_price_oi_correlation,
    analyze_trade_decisions,
    bucket_market_liquidations,
    classify_oi_price_divergence,
    compute_bollinger_bands,
    compute_ema,
    compute_liquidation_cluster_timeline,
    compute_max_drawdown_pct,
    compute_pearson_correlation,
    compute_profit_factor,
    compute_realized_volatility_pct,
    compute_vwap,
)


def test_ema_and_vwap_accuracy_on_real_style_candles():
    candles = [
        {"high": 102.0, "low": 98.0, "close": 100.0, "volume": 10.0},
        {"high": 106.0, "low": 100.0, "close": 104.0, "volume": 30.0},
        {"high": 108.0, "low": 102.0, "close": 106.0, "volume": 60.0},
    ]
    ema3 = compute_ema([c["close"] for c in candles], period=3)
    # k = 2/(3+1) = 0.5 -> [100, 102, 104]
    assert ema3 == [100.0, 102.0, 104.0]

    vwap = compute_vwap(candles)
    # Typical prices: 100.0 (vol 10), 103.333333 (vol 30), 105.333333 (vol 60)
    expected_final = (100.0 * 10 + (310.0 / 3) * 30 + (316.0 / 3) * 60) / 100.0
    assert math.isclose(vwap[-1], expected_final, rel_tol=1e-4)
    assert vwap[0] == 100.0


def test_realized_volatility_zero_on_flat_and_positive_on_moves():
    assert compute_realized_volatility_pct([100.0, 100.0, 100.0, 100.0]) == 0.0
    vol = compute_realized_volatility_pct([100.0, 102.0, 99.0, 103.5, 101.0])
    assert vol > 1.0


def test_market_liquidation_bucketing_separates_symbol_and_sides():
    items = [
        {"symbol": "BTCUSDT", "price": 60010.0, "notionalUsdt": 150000.0, "liquidatedSide": "LONG", "timestampMs": 1000},
        {"symbol": "BTCUSDT", "price": 60040.0, "notionalUsdt": 50000.0, "liquidatedSide": "SHORT", "timestampMs": 2000},
        {"symbol": "BTCUSDT", "price": 61200.0, "notionalUsdt": 400000.0, "liquidatedSide": "SHORT", "timestampMs": 3000},
        {"symbol": "ETHUSDT", "price": 2000.0, "notionalUsdt": 900000.0, "liquidatedSide": "LONG", "timestampMs": 4000},
    ]
    btc_buckets = bucket_market_liquidations(items, symbol="BTCUSDT", reference_price=60000.0, bucket_pct=0.0025)
    # Step = 150 -> 60010 and 60040 fall in same bucket (60000..60150), 61200 in separate higher bucket
    assert len(btc_buckets) == 2
    # Sorted high price -> low price
    assert btc_buckets[0]["priceLevel"] > btc_buckets[1]["priceLevel"]
    assert btc_buckets[0]["shortLiqUsdt"] == 400000.0
    assert btc_buckets[0]["intensity01"] == 1.0
    assert btc_buckets[1]["longLiqUsdt"] == 150000.0
    assert btc_buckets[1]["shortLiqUsdt"] == 50000.0
    assert btc_buckets[1]["intensity01"] == 0.5


def test_pearson_correlation_and_trader_drawdown_profit_factor():
    assert compute_pearson_correlation([1, 2, 3, 4, 5], [10, 20, 30, 40, 50]) == 1.0
    assert compute_pearson_correlation([1, 2, 3, 4, 5], [50, 40, 30, 20, 10]) == -1.0

    # Equity path: 1000 -> 1250 (peak) -> 1000 (dd 20%) -> 900 (dd 28%) -> 1100
    pnls = [250.0, -250.0, -100.0, 200.0]
    assert compute_max_drawdown_pct(pnls, start_capital=1000.0) == 28.0
    # Gross win = 450, gross loss = 350 -> PF = 1.29
    assert compute_profit_factor(pnls) == 1.29


def test_oi_price_divergence_regimes_and_aligned_correlation():
    assert classify_oi_price_divergence(0.45, -0.8, 0.2)["regime"] == "short_covering"
    assert classify_oi_price_divergence(0.55, 0.9, 1.4)["regime"] == "overcrowded_long"
    assert classify_oi_price_divergence(-0.6, 1.1, -0.2)["regime"] == "aggressive_short"
    assert classify_oi_price_divergence(-0.7, -0.9, 0.1)["regime"] == "long_deleveraging"
    assert classify_oi_price_divergence(0.05, 0.1, 0.2)["regime"] == "balanced"

    candles = [
        {"ts": 1000, "close": 60000.0},
        {"ts": 2000, "close": 60500.0},
        {"ts": 3000, "close": 61000.0},
        {"ts": 4000, "close": 61500.0},
    ]
    oi_pts = [
        {"ts": 1050, "oi_usd": 1_000_000.0},
        {"ts": 2010, "oi_usd": 1_200_000.0},
        {"ts": 2990, "oi_usd": 1_400_000.0},
        {"ts": 4020, "oi_usd": 1_600_000.0},
    ]
    assert align_price_oi_correlation(candles, oi_pts) == 1.0


def test_bollinger_bands_and_trade_decision_attribution():
    flat = [100.0] * 5
    bb_flat = compute_bollinger_bands(flat, period=5, std_mult=2.0)
    assert len(bb_flat) == 1
    assert bb_flat[0]["upper"] == 100.0
    assert bb_flat[0]["lower"] == 100.0
    assert bb_flat[0]["bandwidth_pct"] == 0.0

    # Window [98, 100, 102, 100] -> mean=100, variance=(4+0+4+0)/4=2, sd=sqrt(2)
    bb_var = compute_bollinger_bands([98.0, 100.0, 102.0, 100.0], period=4, std_mult=2.0)
    assert len(bb_var) == 1
    assert math.isclose(bb_var[0]["upper"], 100.0 + 2 * math.sqrt(2), rel_tol=1e-4)
    assert math.isclose(bb_var[0]["lower"], 100.0 - 2 * math.sqrt(2), rel_tol=1e-4)

    positions = [
        {"status": "closed", "pnl": 40.0, "reason_entry": "Canlı Orderbook OBI +0.32"},
        {"status": "closed", "pnl": -10.0, "reason_entry": "Orderbook duvar kırılımı"},
        {"status": "closed", "pnl": -85.0, "reason_entry": "Nuri Tilt hatası"},
        {"status": "open", "pnl": 999.0, "reason_entry": "Orderbook açık poz"},
    ]
    summary = {row["key"]: row for row in analyze_trade_decisions(positions)}
    assert summary["orderbook_flow"]["count"] == 2
    assert summary["orderbook_flow"]["win_rate_pct"] == 50.0
    assert summary["orderbook_flow"]["total_pnl"] == 30.0
    assert summary["tilt_flaw"]["count"] == 1
    assert summary["tilt_flaw"]["total_pnl"] == -85.0


def test_liquidation_cluster_timeline_conserves_totals():
    events = [
        {"timestamp_ms": 1_000_000, "liquidated_side": "LONG", "notional_usdt": 150_000.0, "price": 62000.0},
        {"timestamp_ms": 1_001_000, "liquidated_side": "LONG", "notional_usdt": 250_000.0, "price": 61900.0},
        {"timestamp_ms": 1_016_000, "liquidated_side": "SHORT", "notional_usdt": 180_000.0, "price": 62500.0},
    ]
    tl = compute_liquidation_cluster_timeline(events, slices=8)
    assert len(tl) == 8
    assert math.isclose(sum(s["long_usd"] for s in tl), 400_000.0)
    assert math.isclose(sum(s["short_usd"] for s in tl), 180_000.0)
    assert sum(s["count"] for s in tl) == 3
    assert tl[0]["count"] == 2
    assert tl[0]["peak_price"] == 61900.0
    assert tl[-1]["peak_price"] == 62500.0

