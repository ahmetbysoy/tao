"""T-ILH-05 — R-kademeli çıkış merdiveni.

İlham: `ahmetbysoy/tefeci` → `positionManager.ts` `manageOpenPositions()`.
Orada pozisyon "kur ve unut" değil; R katsayısına göre üç kademede yönetiliyor:

| Kademe        | Kural                                                   |
|---------------|---------------------------------------------------------|
| risk          | +1R'ye kadar orijinal stop geçerli                      |
| başabaş       | +1R → stop maliyete çekilir + komisyon yastığı (%0,08)  |
| takip         | +1,6R → stop 1,5 × ATR mesafesinden takip eder          |
| zaman stopu   | 8 dakika → kâr/zarar fark etmez, pozisyon kapanır       |
| hedef         | giriş ± 2,2 × ATR                                       |

Tasarım kararları (TAO'ya uyarlama):
  * Karar mantığı burada **saf**; worker yalnız uygular → saat ve ATR enjekte
    edilebilir, testlerde beklemek gerekmez.
  * Takip stopu asla **gevşetmez** (stop yalnız sıkılaşır): kazanılmış mesafe
    geri verilmez.
  * R katsayısı için risk = |giriş - stop|. Stop yoksa kademe hesaplanmaz
    (uydurma risk mesafesi üretmek yerine `hold`).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional, Sequence

Side = str
Action = Literal["hold", "move_stop", "exit"]
Stage = Literal["risk", "breakeven", "trailing"]

#: Bu R katında stop maliyete çekilir.
BREAKEVEN_R = 1.0
#: Bu R katından itibaren ATR takibi başlar.
TRAIL_START_R = 1.6
#: Takip stopu mesafesi (ATR katı).
TRAIL_ATR_MULT = 1.5
#: Zaman stopu: 8 dakika.
TIME_STOP_MS = 8 * 60 * 1000
#: Komisyon yastığı — stop maliyete çekilirken giriş/çıkış ücretleri karşılansın.
FEE_CUSHION_PCT = 0.0008
#: Hedef mesafesi (ATR katı).
TP_ATR_MULT = 2.2


@dataclass(frozen=True, slots=True)
class ExitPlan:
    """Pozisyon yönetimi için tek adımlık karar."""

    action: Action
    stage: Stage
    stop_loss: Optional[float]
    reason: str = ""


def _is_long(side: Side) -> bool:
    return str(side).upper() in ("LONG", "BUY")


def r_multiple(side: Side, entry: float, stop: Optional[float], price: float) -> float:
    """Kâr/zararı risk birimine çevirir. Risk yoksa 0 döner (bölme yok)."""
    if stop is None:
        return 0.0
    risk = abs(entry - stop)
    if risk <= 0:
        return 0.0
    move = (price - entry) if _is_long(side) else (entry - price)
    return move / risk


def atr_from_prices(closes: Sequence[float]) -> float:
    """Basit ATR: ardışık fiyatların ortalama mutlak değişimi (deterministik)."""
    prices = [float(p) for p in closes if p is not None and p > 0]
    if len(prices) < 2:
        return 0.0
    moves = [abs(cur - prev) for prev, cur in zip(prices, prices[1:])]
    return sum(moves) / len(moves)


def take_profit_from_atr(side: Side, entry: float, atr: float) -> Optional[float]:
    """Girişin ATR katı uzağındaki hedef fiyat; ATR yoksa None."""
    if atr is None or atr <= 0:
        return None
    offset = TP_ATR_MULT * float(atr)
    return entry + offset if _is_long(side) else entry - offset


def plan_exit(
    side: Side,
    entry: float,
    stop_loss: Optional[float],
    price: float,
    atr: float,
    hold_ms: int,
) -> ExitPlan:
    """Pozisyonu bir fiyat güncellemesinde nasıl yöneteceğimizi söyler (saf)."""
    long = _is_long(side)

    # 1. Zaman stopu her şeyden önce gelir: süre dolduysa kademe beklemez.
    if hold_ms >= TIME_STOP_MS:
        return ExitPlan(
            action="exit",
            stage="risk",
            stop_loss=stop_loss,
            reason=f"zaman stopu ({TIME_STOP_MS // 60_000} dk doldu) — pozisyon kapatılıyor",
        )

    # 2. Stop yoksa R hesaplanamaz: uydurma risk mesafesi üretmiyoruz.
    if stop_loss is None:
        return ExitPlan(action="hold", stage="risk", stop_loss=None, reason="stop tanımsız")

    r = r_multiple(side, entry, stop_loss, price)

    # 3. Takip kademesi (+1,6R): 1,5 ATR mesafesinden yeni stop, asla gevşetmez.
    if r >= TRAIL_START_R and atr > 0:
        trail = price - TRAIL_ATR_MULT * atr if long else price + TRAIL_ATR_MULT * atr
        tighter = trail > stop_loss if long else trail < stop_loss
        if tighter:
            return ExitPlan(
                action="move_stop",
                stage="trailing",
                stop_loss=round(trail, 8),
                reason=f"takip stopu (+{r:.2f}R, {TRAIL_ATR_MULT:g}×ATR)",
            )

    # 4. Başabaş kademesi (+1R): maliyet + komisyon yastığı.
    if r >= BREAKEVEN_R:
        cushion = entry * FEE_CUSHION_PCT
        be = entry + cushion if long else entry - cushion
        tighter = be > stop_loss if long else be < stop_loss
        if tighter:
            return ExitPlan(
                action="move_stop",
                stage="breakeven",
                stop_loss=round(be, 8),
                reason=f"stop maliyete çekildi (+{r:.2f}R, komisyon yastığı dahil)",
            )

    return ExitPlan(action="hold", stage="risk", stop_loss=stop_loss, reason="")
