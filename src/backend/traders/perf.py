"""BA / B1 — Performans metrikleri (deterministik, bağımlılıksız).

Aynı işlem listesi → aynı metrik. Yuvarlama sabittir; rastgelelik, zaman, ağ yok.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Iterable, List, Sequence

#: Bir trader'ın hatırladığı en fazla işlem (FIFO).
HISTORY_LIMIT = 200


@dataclass(frozen=True, slots=True)
class TradeRecord:
    """Kapanmış tek işlem — kalibrasyonun tek girdisi."""

    trader_id: str
    symbol: str
    side: str
    leverage: int
    pnl: float
    regime: str = "RANGE"
    closed_ms: int = 0


def _round(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


@dataclass(slots=True)
class PerfMetrics:
    n: int = 0
    wins: int = 0
    losses: int = 0
    net_pnl: float = 0.0
    gross_profit: float = 0.0
    gross_loss: float = 0.0
    max_drawdown_pct: float = 0.0
    expectancy: float = 0.0
    sharpe: float = 0.0

    @property
    def win_rate(self) -> float:
        return _round(self.wins / self.n, 4) if self.n else 0.0

    @property
    def profit_factor(self) -> float:
        if self.gross_loss <= 0:
            return _round(self.gross_profit, 4) if self.gross_profit > 0 else 0.0
        return _round(self.gross_profit / self.gross_loss, 4)


def compute_metrics(records: Sequence[TradeRecord], starting_equity: float = 1000.0) -> PerfMetrics:
    """İşlem geçmişinden win-rate, beklenti, Sharpe ve max drawdown üretir."""
    metrics = PerfMetrics()
    if not records:
        return metrics

    pnls: List[float] = [float(r.pnl) for r in records]
    metrics.n = len(pnls)
    metrics.wins = sum(1 for p in pnls if p > 0)
    metrics.losses = sum(1 for p in pnls if p < 0)
    metrics.net_pnl = _round(sum(pnls))
    metrics.gross_profit = _round(sum(p for p in pnls if p > 0))
    metrics.gross_loss = _round(abs(sum(p for p in pnls if p < 0)))
    metrics.expectancy = _round(metrics.net_pnl / metrics.n)

    # Sharpe: ortalama / (population std). Std ~0 ise 0 (bölme yok).
    mean = sum(pnls) / metrics.n
    variance = sum((p - mean) ** 2 for p in pnls) / metrics.n
    std = math.sqrt(variance)
    metrics.sharpe = _round(mean / std) if std > 1e-9 else 0.0

    # Max drawdown: başlangıç sermayesinden başlayan equity eğrisi üzerinde.
    equity = float(starting_equity)
    peak = equity
    worst = 0.0
    for p in pnls:
        equity += p
        peak = max(peak, equity)
        if peak > 0:
            worst = max(worst, (peak - equity) / peak)
    metrics.max_drawdown_pct = _round(worst * 100.0, 2)
    return metrics


def trim_history(records: Iterable[TradeRecord], limit: int = HISTORY_LIMIT) -> List[TradeRecord]:
    """Son `limit` işlemi tutar (deterministik, FIFO)."""
    items = list(records)
    return items[-limit:] if len(items) > limit else items
