"""
TAO Visual Intelligence Revolution — Deterministic Quant Analytics Backend Mirror.
Exact Python counterpart to src/frontend/utils/quantAnalytics.ts used for backend validation
and unit-test data-accuracy verification (zero randomness, zero synthetic data).
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Sequence


def compute_ema(closes: Sequence[float], period: int) -> List[float]:
    if not closes or period <= 0:
        return []
    k = 2.0 / (period + 1.0)
    out: List[float] = []
    ema = float(closes[0])
    for i, c in enumerate(closes):
        val = float(c)
        ema = val if i == 0 else val * k + ema * (1.0 - k)
        out.append(round(ema, 6))
    return out


def compute_vwap(candles: Sequence[Dict[str, float]]) -> List[float]:
    if not candles:
        return []
    cum_pv = 0.0
    cum_vol = 0.0
    out: List[float] = []
    for c in candles:
        typical = (float(c["high"]) + float(c["low"]) + float(c["close"])) / 3.0
        vol = max(0.0, float(c.get("volume", 0.0)))
        cum_pv += typical * vol
        cum_vol += vol
        vwap = (cum_pv / cum_vol) if cum_vol > 0 else typical
        out.append(round(vwap, 6))
    return out


def compute_realized_volatility_pct(closes: Sequence[float], window: int = 30) -> float:
    sliced = list(closes[-max(2, window) :])
    if len(sliced) < 3:
        return 0.0
    rets: List[float] = []
    for i in range(1, len(sliced)):
        if sliced[i - 1] > 0 and sliced[i] > 0:
            rets.append(math.log(sliced[i] / sliced[i - 1]))
    if len(rets) < 2:
        return 0.0
    mean = sum(rets) / len(rets)
    variance = sum((r - mean) ** 2 for r in rets) / (len(rets) - 1)
    return round(math.sqrt(variance) * 100.0, 4)


def bucket_market_liquidations(
    items: Sequence[Dict[str, Any]],
    symbol: str,
    reference_price: float,
    bucket_pct: float = 0.0025,
    max_buckets: int = 16,
) -> List[Dict[str, Any]]:
    filtered = [
        it for it in items if symbol == "ALL" or str(it.get("symbol", "")).upper() == symbol
    ]
    if not filtered:
        return []

    ref_px = reference_price if reference_price > 0 else float(filtered[0]["price"])
    if ref_px <= 0:
        return []
    step = max(ref_px * bucket_pct, 0.0001)

    buckets: Dict[int, Dict[str, Any]] = {}
    for it in filtered:
        px = float(it.get("price", 0.0))
        notional = float(it.get("notionalUsdt", 0.0))
        side = str(it.get("liquidatedSide", "LONG")).upper()
        ts = int(it.get("timestampMs", 0))
        if px <= 0 or notional <= 0:
            continue
        idx = int(math.floor(px / step))
        cur = buckets.setdefault(
            idx,
            {"longLiqUsdt": 0.0, "shortLiqUsdt": 0.0, "eventCount": 0, "latestTimestampMs": 0},
        )
        if side == "LONG":
            cur["longLiqUsdt"] += notional
        else:
            cur["shortLiqUsdt"] += notional
        cur["eventCount"] += 1
        cur["latestTimestampMs"] = max(cur["latestTimestampMs"], ts)

    rows: List[Dict[str, Any]] = []
    decimals = 4 if ref_px < 10 else 2
    for idx, val in buckets.items():
        low = idx * step
        high = (idx + 1) * step
        total = val["longLiqUsdt"] + val["shortLiqUsdt"]
        rows.append(
            {
                "priceLevel": round((low + high) / 2.0, decimals),
                "bucketLow": low,
                "bucketHigh": high,
                "longLiqUsdt": val["longLiqUsdt"],
                "shortLiqUsdt": val["shortLiqUsdt"],
                "totalUsdt": total,
                "eventCount": val["eventCount"],
                "latestTimestampMs": val["latestTimestampMs"],
            }
        )

    rows.sort(key=lambda r: r["totalUsdt"], reverse=True)
    top = sorted(rows[:max_buckets], key=lambda r: r["priceLevel"], reverse=True)
    max_total = max((r["totalUsdt"] for r in top), default=1.0) or 1.0
    for r in top:
        r["intensity01"] = round(r["totalUsdt"] / max_total, 4)
    return top


def compute_pearson_correlation(xs: Sequence[float], ys: Sequence[float]) -> float:
    n = min(len(xs), len(ys))
    if n < 3:
        return 0.0
    mean_x = sum(xs[:n]) / n
    mean_y = sum(ys[:n]) / n
    num = sum((xs[i] - mean_x) * (ys[i] - mean_y) for i in range(n))
    den_x = sum((xs[i] - mean_x) ** 2 for i in range(n))
    den_y = sum((ys[i] - mean_y) ** 2 for i in range(n))
    denom = math.sqrt(den_x * den_y)
    if denom <= 1e-12:
        return 0.0
    return round(max(-1.0, min(1.0, num / denom)), 4)


def compute_max_drawdown_pct(
    closed_pnls: Sequence[float],
    start_capital: float = 1000.0,
) -> float:
    running = start_capital
    peak = start_capital
    max_dd = 0.0
    for pnl in closed_pnls:
        running = max(0.0, running + float(pnl))
        if running > peak:
            peak = running
        if peak > 0:
            dd = ((peak - running) / peak) * 100.0
            if dd > max_dd:
                max_dd = dd
    return round(max_dd, 2)


def compute_profit_factor(closed_pnls: Sequence[float]) -> float:
    gross_win = sum(p for p in closed_pnls if p > 0)
    gross_loss = sum(abs(p) for p in closed_pnls if p < 0)
    if gross_loss > 0:
        return round(min(9.99, gross_win / gross_loss), 2)
    return 9.99 if gross_win > 0 else 0.0


def classify_oi_price_divergence(
    price_delta_pct: float,
    oi_delta_pct: float,
    funding_bps: float,
) -> dict:
    """Mirror of classifyOiPriceDivergence() in quantAnalytics.ts."""
    p = round(price_delta_pct, 2)
    o = round(oi_delta_pct, 2)
    if p >= 0.15 and o <= -0.3:
        return {"regime": "short_covering", "price_delta_pct": p, "oi_delta_pct": o}
    if p >= 0.15 and o >= 0.3 and funding_bps >= 0.8:
        return {"regime": "overcrowded_long", "price_delta_pct": p, "oi_delta_pct": o}
    if p <= -0.15 and o >= 0.3:
        return {"regime": "aggressive_short", "price_delta_pct": p, "oi_delta_pct": o}
    if p <= -0.15 and o <= -0.3:
        return {"regime": "long_deleveraging", "price_delta_pct": p, "oi_delta_pct": o}
    return {"regime": "balanced", "price_delta_pct": p, "oi_delta_pct": o}


def align_price_oi_correlation(
    candles: Sequence[dict],
    oi_points: Sequence[dict],
) -> float:
    """Mirror of computeAlignedPriceOiCorrelation() in quantAnalytics.ts."""
    if len(candles) < 3 or len(oi_points) < 3:
        return 0.0
    aligned_prices = []
    aligned_ois = []
    for pt in oi_points:
        ts = pt["ts"]
        nearest = min(candles, key=lambda c: abs(c["ts"] - ts))
        aligned_prices.append(float(nearest["close"]))
        aligned_ois.append(float(pt["oi_usd"]))
    return compute_pearson_correlation(aligned_prices, aligned_ois)


def compute_bollinger_bands(
    closes: Sequence[float],
    period: int = 20,
    std_mult: float = 2.0,
) -> List[dict]:
    """Mirror of computeBollingerBands() in quantAnalytics.ts."""
    if len(closes) < period or period < 2:
        return []
    out = []
    for i in range(period - 1, len(closes)):
        window = [float(x) for x in closes[i - period + 1 : i + 1]]
        mean = sum(window) / period
        sd = math.sqrt(sum((x - mean) ** 2 for x in window) / period)
        upper = mean + std_mult * sd
        lower = mean - std_mult * sd
        bw = ((upper - lower) / mean * 100.0) if mean > 0 else 0.0
        out.append(
            {
                "upper": round(upper, 6),
                "middle": round(mean, 6),
                "lower": round(lower, 6),
                "bandwidth_pct": round(bw, 3),
            }
        )
    return out


def analyze_trade_decisions(positions: Sequence[dict]) -> List[dict]:
    """Mirror of analyzeTradeDecisions() in quantAnalytics.ts."""
    buckets: dict = {}
    for p in positions:
        if p.get("status") == "open":
            continue
        text = f"{p.get('reason_entry', '')} {p.get('log_reason', '')}".lower()
        if any(k in text for k in ("tilt", "hata", "intikam", "panik")):
            key = "tilt_flaw"
        elif any(k in text for k in ("fitil", "likidasyon", "liq", "wick")):
            key = "liq_wick"
        elif any(k in text for k in ("funding", "fonlama")):
            key = "funding_arb"
        elif any(k in text for k in ("orderbook", "obi", "duvar", "tahta", "kışkırt")):
            key = "orderbook_flow"
        else:
            key = "other_signal"

        b = buckets.setdefault(key, {"key": key, "count": 0, "wins": 0, "total_pnl": 0.0})
        pnl = float(p.get("pnl", 0.0))
        b["count"] += 1
        if pnl > 0:
            b["wins"] += 1
        b["total_pnl"] += pnl

    result = []
    for b in buckets.values():
        c = b["count"]
        result.append(
            {
                "key": b["key"],
                "count": c,
                "wins": b["wins"],
                "win_rate_pct": round((b["wins"] / c) * 100.0, 1) if c else 0.0,
                "total_pnl": round(b["total_pnl"], 2),
                "avg_pnl": round(b["total_pnl"] / c, 2) if c else 0.0,
            }
        )
    return sorted(result, key=lambda x: -x["count"])


def compute_liquidation_cluster_timeline(
    items: Sequence[dict],
    slices: int = 8,
) -> List[dict]:
    """Chronological liquidation cluster evolution mirror of MarketLiquidationMap."""
    if not items or slices < 1:
        return []
    min_ts = min(int(it["timestamp_ms"]) for it in items)
    max_ts = max(int(it["timestamp_ms"]) for it in items)
    span = max(8_000, max_ts - min_ts)
    step = span / slices
    timeline = [
        {
            "start_ms": min_ts + i * step,
            "end_ms": min_ts + (i + 1) * step,
            "long_usd": 0.0,
            "short_usd": 0.0,
            "count": 0,
            "peak_price": 0.0,
        }
        for i in range(slices)
    ]
    max_per_slice = [0.0] * slices
    for it in items:
        idx = min(slices - 1, max(0, int((int(it["timestamp_ms"]) - min_ts) / step)))
        notional = float(it.get("notional_usdt", 0.0))
        if it.get("liquidated_side") == "LONG":
            timeline[idx]["long_usd"] += notional
        else:
            timeline[idx]["short_usd"] += notional
        timeline[idx]["count"] += 1
        if notional >= max_per_slice[idx]:
            max_per_slice[idx] = notional
            timeline[idx]["peak_price"] = float(it.get("price", 0.0))
    return timeline

