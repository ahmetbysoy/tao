"""T-ILH-04 — CVD (taker alıcı/satıcı baskısı) ve likidasyon patlaması.

İlham: `ahmetbysoy/tefeci` → `binanceFeed.ts:650-700`. Orada 5 dakikalık aggTrade
penceresinden `cvdRatio` (0-1) ve `liquidationBurstSide` üretiliyor; Kemal'in
sahte-duvar vetosu ve Selo'nun momentum teyidi buna bağlıydı.

TAO'da aggTrade tek tek işleniyordu: "1 saniyede 5 × $10k market buy" görülüyor
ama **kümülatif baskı** ölçülmüyordu. Bu modül o boşluğu kapatır.

Performans kuralı (repodaki `recomputeIndicators` hatasını tekrarlamamak için):
  * Pencere toplamı **O(1) amortize** — kuyruk + çalışan toplam (`_buy`, `_sell`).
    Her mesajda diziyi baştan toplamak yasak.
  * Sembol başına kayıt sayısı `MAX_RECORDS_PER_SYMBOL` ile sınırlı.

Saf/değer tipleri: `FlowSnapshot` dondurulmuş dataclass, `as_dict()` JSON'a hazır.
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from typing import Deque, Dict, Optional, Tuple

#: CVD penceresi: 5 dakika.
CVD_WINDOW_MS = 5 * 60 * 1000
#: Likidasyon patlaması penceresi: 30 saniye.
LIQ_BURST_WINDOW_MS = 30 * 1000
#: Sembol başına tutulacak azami aggTrade kaydı (bellek tavanı).
MAX_RECORDS_PER_SYMBOL = 2_000
#: Patlama sayılması için gereken asgari likidasyon notional'ı (USDT).
LIQ_BURST_MIN_NOTIONAL = 5_000.0


@dataclass(frozen=True, slots=True)
class FlowSnapshot:
    """Bir sembolün akış fotoğrafı (0-1 CVD + likidasyon patlaması)."""

    symbol: str
    cvd_ratio: float
    taker_buy_notional: float
    taker_sell_notional: float
    trades: int
    liq_burst_side: Optional[str]
    liq_notional: float
    stale: bool

    def as_dict(self) -> Dict[str, object]:
        return {
            "symbol": self.symbol,
            "cvd_ratio": round(self.cvd_ratio, 4),
            "taker_buy_notional": round(self.taker_buy_notional, 2),
            "taker_sell_notional": round(self.taker_sell_notional, 2),
            "trades": self.trades,
            "liq_burst_side": self.liq_burst_side,
            "liq_notional": round(self.liq_notional, 2),
            "stale": self.stale,
        }


class FlowTracker:
    """Sembol başına aggTrade ve forceOrder akışını O(1) amortize toplar."""

    def __init__(
        self,
        window_ms: int = CVD_WINDOW_MS,
        max_records: int = MAX_RECORDS_PER_SYMBOL,
        liq_window_ms: int = LIQ_BURST_WINDOW_MS,
    ) -> None:
        self.window_ms = int(window_ms)
        self.max_records = int(max_records)
        self.liq_window_ms = int(liq_window_ms)
        #: ts, alıcı notional, satıcı notional
        self._trades: Dict[str, Deque[Tuple[int, float, float]]] = {}
        self._buy: Dict[str, float] = {}
        self._sell: Dict[str, float] = {}
        self._last_ts: Dict[str, int] = {}
        #: ts, side, notional
        self._liqs: Dict[str, Deque[Tuple[int, str, float]]] = {}
        self._liq_long: Dict[str, float] = {}
        self._liq_short: Dict[str, float] = {}
        self._liq_last_ts: Dict[str, int] = {}

    # -- kayıt ---------------------------------------------------------

    def record_trade(
        self, symbol: str, ts_ms: int, quote_qty: float, is_buyer_maker: bool
    ) -> None:
        """Tek aggTrade kaydı. `is_buyer_maker=True` → agresif SATIŞ."""
        notional = max(0.0, float(quote_qty))
        ts = int(ts_ms)
        q = self._trades.get(symbol)
        if q is None:
            q = deque()
            self._trades[symbol] = q
            self._buy[symbol] = 0.0
            self._sell[symbol] = 0.0
        buy = 0.0 if is_buyer_maker else notional
        sell = notional if is_buyer_maker else 0.0
        q.append((ts, buy, sell))
        self._buy[symbol] += buy
        self._sell[symbol] += sell
        self._last_ts[symbol] = max(self._last_ts.get(symbol, 0), ts)
        # Bellek tavanı: en eski kayıt düşerken toplamdan da düşülür.
        while len(q) > self.max_records:
            _, old_buy, old_sell = q.popleft()
            self._buy[symbol] -= old_buy
            self._sell[symbol] -= old_sell

    def record_liquidation(self, symbol: str, ts_ms: int, notional: float, side: str) -> None:
        """forceOrder kaydı. `side` Binance tarafı: SELL → long'lar tasfiye oldu."""
        amount = max(0.0, float(notional))
        if amount <= 0:
            return
        ts = int(ts_ms)
        q = self._liqs.get(symbol)
        if q is None:
            q = deque()
            self._liqs[symbol] = q
            self._liq_long[symbol] = 0.0
            self._liq_short[symbol] = 0.0
        q.append((ts, side, amount))
        if str(side).upper() == "SELL":
            self._liq_long[symbol] += amount
        else:
            self._liq_short[symbol] += amount
        self._liq_last_ts[symbol] = max(self._liq_last_ts.get(symbol, 0), ts)
        while len(q) > self.max_records:
            _, old_side, old_amount = q.popleft()
            if str(old_side).upper() == "SELL":
                self._liq_long[symbol] -= old_amount
            else:
                self._liq_short[symbol] -= old_amount

    # -- temizlik ------------------------------------------------------

    def _evict(self, symbol: str, now_ms: int) -> None:
        cutoff = now_ms - self.window_ms
        q = self._trades.get(symbol)
        if q is not None:
            while q and q[0][0] < cutoff:
                _, old_buy, old_sell = q.popleft()
                self._buy[symbol] -= old_buy
                self._sell[symbol] -= old_sell
        lq = self._liqs.get(symbol)
        if lq is not None:
            lcut = now_ms - self.liq_window_ms
            while lq and lq[0][0] < lcut:
                _, old_side, old_amount = lq.popleft()
                if str(old_side).upper() == "SELL":
                    self._liq_long[symbol] -= old_amount
                else:
                    self._liq_short[symbol] -= old_amount

    def snapshot(self, symbol: str, now_ms: int) -> FlowSnapshot:
        """Anlık akış fotoğrafı. Veri yoksa nötr (0.5) döner."""
        self._evict(symbol, int(now_ms))
        buy = max(0.0, self._buy.get(symbol, 0.0))
        sell = max(0.0, self._sell.get(symbol, 0.0))
        total = buy + sell
        ratio = (buy / total) if total > 0 else 0.5

        liq_long = max(0.0, self._liq_long.get(symbol, 0.0))
        liq_short = max(0.0, self._liq_short.get(symbol, 0.0))
        liq_notional = liq_long + liq_short
        burst: Optional[str] = None
        if liq_notional >= LIQ_BURST_MIN_NOTIONAL:
            burst = "LONG" if liq_long >= liq_short else "SHORT"

        last_ts = self._last_ts.get(symbol)
        stale = last_ts is None or (int(now_ms) - last_ts) > self.window_ms

        q = self._trades.get(symbol)
        return FlowSnapshot(
            symbol=symbol,
            cvd_ratio=ratio,
            taker_buy_notional=buy,
            taker_sell_notional=sell,
            trades=len(q) if q else 0,
            liq_burst_side=burst,
            liq_notional=liq_notional,
            stale=stale,
        )
