"""T0.4 — sinyal geçerlilik kapısı.

Neden: `mehmet.py` stop'u likidasyon fiyatına sabitliyordu (`liq.avg × 1,001`) ama
giriş **bounce sonrası ilk tick**. Bounce yeterince büyük değilse stop girişin
**üstünde** (LONG) kalıyor ve bir sonraki `bookTicker`'da pozisyon anında kapanıyor.
Rapor F4 bunu 5 senaryoda ölçtü: +%0,03 … +%0,10 bounce → hepsi anında stop.

Bu modül saf: saat ve fiyat dışarıdan verilir, rastgelelik yok. Kural tek yerde:

  * LONG  → `stop < entry` **ve** `take_profit > entry`
  * SHORT → `stop > entry` **ve** `take_profit < entry`
  * minimum risk mesafesi: `|entry - stop| ≥ max(min_risk_pct × entry, 3 × spread)`
  * sıfır/negatif fiyat yasak (uydurma referansla emir açılmaz)

Kapı **iki yerde** çalışır: trader sinyal üretirken (erken, ucuz) ve
`worker.execute_order` içinde (son söz). İkincisi olmadan gelecekteki bir trader
aynı hatayı sessizce tekrar açabilir.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

#: Stop'un girişe minimum uzaklığı (fiyatın oranı). %0,15 = 0,0015.
MIN_RISK_PCT = 0.0015
#: Spread çarpanı: stop en az 3 spread uzakta olmalı (mikro gürültüde tetiklenmesin).
MIN_SPREAD_MULT = 3.0


@dataclass(frozen=True, slots=True)
class ValidityResult:
    ok: bool
    reason: str = ""

    def __bool__(self) -> bool:  # pragma: no cover - kısayol
        return self.ok


def _is_long(side: str) -> bool:
    return str(side).upper() in ("LONG", "BUY")


def validate_signal(
    side: str,
    entry: float,
    stop_loss: Optional[float],
    take_profit: Optional[float] = None,
    spread: Optional[float] = None,
    min_risk_pct: float = MIN_RISK_PCT,
) -> ValidityResult:
    """Sinyal emre dönüşebilir mi?

    Args:
        side: "LONG"/"BUY" ya da "SHORT"/"SELL".
        entry: Referans giriş fiyatı (worker'da güncel mid).
        stop_loss: Stop fiyatı. `None` → stop denetimi atlanır (TP tarafı yine denetlenir).
        take_profit: Hedef (varsa taraf ve mesafe denetlenir).
        spread: `ask - bid`; verilirse stop en az `3 × spread` uzakta olmalı.
        min_risk_pct: Fiyatın oranı olarak minimum risk mesafesi.

    Returns:
        `ValidityResult(ok, reason)` — `reason` Türkçe, olay payload'ına yazılır.
    """
    if entry is None or entry <= 0:
        return ValidityResult(False, "geçersiz referans fiyat (entry <= 0)")
    if stop_loss is None:
        # Stopsuz sinyal **yasak değil**: pozisyon TP/zaman stopuyla yönetilir
        # (mevcut oyun davranışı). Yalnız TP tarafı denetlenir; davranış değişmesin.
        if take_profit is not None:
            if take_profit <= 0:
                return ValidityResult(False, "take-profit geçersiz")
            if _is_long(side) and take_profit <= entry:
                return ValidityResult(False, "LONG hedefi girişin altında")
            if not _is_long(side) and take_profit >= entry:
                return ValidityResult(False, "SHORT hedefi girişin üstünde")
        return ValidityResult(True, "")
    if stop_loss <= 0:
        return ValidityResult(False, "stop geçersiz (<= 0)")
    if take_profit is not None and take_profit <= 0:
        return ValidityResult(False, "take-profit geçersiz")

    long_side = _is_long(side)
    if long_side and stop_loss >= entry:
        return ValidityResult(
            False, f"LONG stop girişin üstünde/eşit (stop={stop_loss:.6f} ≥ entry={entry:.6f})"
        )
    if not long_side and stop_loss <= entry:
        return ValidityResult(
            False, f"SHORT stop girişin altında/eşit (stop={stop_loss:.6f} ≤ entry={entry:.6f})"
        )

    if take_profit is not None:
        if long_side and take_profit <= entry:
            return ValidityResult(False, "LONG hedefi girişin altında")
        if not long_side and take_profit >= entry:
            return ValidityResult(False, "SHORT hedefi girişin üstünde")
        if abs(take_profit - entry) <= abs(entry - stop_loss) * 0.0:
            return ValidityResult(False, "hedef mesafesi sıfır")

    risk = abs(entry - stop_loss)
    min_risk = max(min_risk_pct * entry, 0.0)
    if spread is not None and spread > 0:
        min_risk = max(min_risk, MIN_SPREAD_MULT * spread)
    if risk < min_risk:
        return ValidityResult(
            False,
            f"risk mesafesi çok küçük ({risk:.6f} < {min_risk:.6f}; "
            f"%{min_risk_pct * 100:.2f} ya da {MIN_SPREAD_MULT:.0f}×spread)",
        )
    return ValidityResult(True, "")
