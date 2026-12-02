"""Algorithmic trader strategy engines."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Optional

from src.backend.exchange_sim import Side
from src.backend.flow import FlowTracker
from src.backend.feed import MarketEvent
from src.backend.traders.calibration import (
    DEFAULT_PARAMS,
    MIN_SAMPLES,
    RECALIBRATE_EVERY_MS,
    RECALIBRATE_EVERY_TRADES,
    calibrate,
    clamp_params,
    describe_change,
)
from src.backend.traders.perf import (
    HISTORY_LIMIT,
    PerfMetrics,
    TradeRecord,
    compute_metrics,
    trim_history,
)


@dataclass(frozen=True, slots=True)
class TradeSignal:
    trader_id: str
    symbol: str
    side: Side
    leverage: int
    margin_fraction: float  # Fraction of available capital to risk (0.05 - 0.50)
    stop_loss: Optional[float]
    take_profit: Optional[float]
    reason: str
    signal_snapshot: Dict[str, float | str]


class BaseTrader:
    trader_id: str = "base"
    nickname: str = "Base"
    archetype: str = "Algoritmik Trader"
    base_leverage: int = 20

    # --- T-ILH-06: pazarlık profili -------------------------------------
    #: 0 = yumuşak (çok taviz verir), 2 = inatçı (az taviz verir).
    bargain_stubbornness: float = 1.0
    #: 0-1: nakit aciliyeti; yüksekse daha kolay anlaşır (metin tonunu da etkiler).
    urgency: float = 0.5
    #: True → hiç pazarlık etmez, ilk teklifi kabul eder.
    no_bargain: bool = False

    #: Pozisyon büyüklüğü için izin verilen üst marj (execute_order ile aynı sınır).
    max_margin_fraction: float = 0.50
    min_margin_fraction: float = 0.05

    def __init__(self) -> None:
        # T-ILH-04: worker paylaşılan akış izleyicisini buraya bağlar (opsiyonel;
        # bağlı değilse trader akış teyidi olmadan çalışır — geriye dönük uyum).
        self.flow: Optional[FlowTracker] = None
        self.last_veto: Dict[str, str] = {}
        self.fear_trades_remaining: int = 0
        # C2.1 COACH_LIMIT: kalıcı parametre değişimi yerine 3 işlemlik kaldıraç tavanı.
        self.lev_ceiling: float = 0.0
        self.lev_ceiling_trades: int = 0
        self.mood: str = "focused"  # focused | greedy | panicked | busted

        # --- B1/B2: adaptasyon durumu -------------------------------------
        self.params: Dict[str, float] = clamp_params(
            {**DEFAULT_PARAMS, "max_lev": float(self.base_leverage)}
        )
        self.trade_history: list[TradeRecord] = []
        self.perf: PerfMetrics = PerfMetrics()
        self.regime: str = "RANGE"
        self.debt_pressure_pct: int = 0
        self.calibration_count: int = 0
        self.last_calibration_ms: int = 0
        self.last_calibration_reason: str = ""
        self.last_calibration_change: str = ""
        self._n_at_last_calibration: int = 0

    def trigger_fear(self, trades: int = 3) -> None:
        self.fear_trades_remaining = trades
        self.mood = "panicked"

    def apply_lev_ceiling(self, pct_of_max: float = 0.8, trades: int = 3) -> float:
        """C2.1 COACH_LIMIT — max_lev'in %80'i `trades` işlem boyunca tavan olur."""
        self.lev_ceiling = round(max(2.0, float(self.params["max_lev"]) * pct_of_max), 2)
        self.lev_ceiling_trades = max(1, int(trades))
        return self.lev_ceiling

    def adjust_leverage(self, desired_leverage: int) -> int:
        if self.fear_trades_remaining > 0:
            self.fear_trades_remaining -= 1
            if self.fear_trades_remaining == 0 and self.mood == "panicked":
                self.mood = "focused"
            return max(2, desired_leverage // 2)
        if self.lev_ceiling_trades > 0:
            lev = min(desired_leverage, int(self.lev_ceiling))
            self.lev_ceiling_trades -= 1
            if self.lev_ceiling_trades == 0:
                self.lev_ceiling = 0.0
            return max(2, lev)
        return desired_leverage

    # --- B1: performans hafızası -----------------------------------------

    def record_trade(self, record: TradeRecord, starting_equity: float = 1000.0) -> PerfMetrics:
        """Kapanmış işlemi hafızaya ekler ve metrikleri yeniden hesaplar."""
        self.trade_history = trim_history([*self.trade_history, record], HISTORY_LIMIT)
        self.perf = compute_metrics(self.trade_history, starting_equity=starting_equity)
        return self.perf

    # --- B3: uyarlanmış risk parametreleri --------------------------------

    def effective_margin_fraction(self, requested: float) -> float:
        """Trader'ın istediği marjı adapte edilmiş ölçekle çarpar ve sınırlar."""
        scaled = requested * self.params["margin_scale"]
        return round(min(self.max_margin_fraction, max(self.min_margin_fraction, scaled)), 4)

    def capped_leverage(self, desired: int) -> int:
        """Kaldıracı adapte edilmiş üst sınıra indirir (asla 2'nin altına inmez)."""
        return max(2, min(int(desired), int(round(self.params["max_lev"]))))

    def entry_stop_loss(self, side: Side, entry_price: float, default_stop: Optional[float]) -> Optional[float]:
        """Stop mesafesini `sl_tightness` ile ölçekler (<1 = daha dar stop)."""
        if default_stop is None or entry_price <= 0:
            return default_stop
        tightness = self.params["sl_tightness"]
        if abs(tightness - 1.0) < 1e-9:
            return default_stop
        if side == "LONG":
            return round(entry_price - (entry_price - default_stop) * tightness, 8)
        return round(entry_price + (default_stop - entry_price) * tightness, 8)

    # --- B2/B5: kalibrasyon tetikleyicisi --------------------------------

    def maybe_recalibrate(self, now_ms: int, regime: str, pressure_pct: float) -> bool:
        """Yeterli veri varsa ve tetikleyici dolduysa parametreleri günceller.

        Tetikleyiciler: 20 yeni işlem veya 5 dakika. Değişiklik olduysa True.
        """
        self.regime = regime
        self.debt_pressure_pct = int(max(0, min(100, pressure_pct)))

        if self.perf.n < MIN_SAMPLES:
            return False

        due_by_trades = (self.perf.n - self._n_at_last_calibration) >= RECALIBRATE_EVERY_TRADES
        due_by_time = (
            self.last_calibration_ms > 0
            and (now_ms - self.last_calibration_ms) >= RECALIBRATE_EVERY_MS
        )
        if not (due_by_trades or due_by_time):
            return False

        before = dict(self.params)
        after, reasons = calibrate(self.params, self.perf, regime, float(self.debt_pressure_pct))
        self.params = after
        self.last_calibration_ms = now_ms
        self._n_at_last_calibration = self.perf.n
        self.last_calibration_reason = "; ".join(reasons)
        self.last_calibration_change = describe_change(before, after)
        if after != before:
            self.calibration_count += 1
            return True
        return False

    async def on_event(self, event: MarketEvent) -> Optional[TradeSignal]:
        raise NotImplementedError
