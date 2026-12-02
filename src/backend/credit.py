"""T-ILH-01 — Kredi notu (AAA→D) ve tahsilat beklentisi.

İlham: `ahmetbysoy/tefeci` → `strategyBrain.ts:54-81` `evaluateCreditRating()`.
Orada not, tek bir türetilmiş fonksiyonla üretiliyordu (kazanma oranı, toplam
PnL, ardışık kayıp) ve **her kademenin bir tahsilat yüzdesi** vardı. Borç veren
için "risk fiyatlaması" oyunun ölçülebilir çekirdeği bu.

TAO'ya uyarlama kararları:
  * Not yalnız **kapanış verisinden** türetilir (kazanma/kayıp sayacı, realize
    PnL, ardışık kayıp). Tick başına yeniden hesaplanmaz → UI gürültüsü olmaz.
  * Yeterli sicil yoksa cömert davranmıyoruz: nötr **BBB** ve gerekçe döner.
  * Saf fonksiyonlar: rastgelelik yok, aynı girdi → aynı not.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Sequence

#: İyiden kötüye kademe sırası (indeks = kademe numarası).
RATINGS: tuple[str, ...] = ("AAA", "AA", "A", "BBB", "BB", "B", "D")

#: Not için gereken en az kapanmış işlem sayısı.
CALIBRATION_MIN_TRADES = 5

#: Kademe → tahsilat beklentisi (%).
COLLECTION_RATES: dict[str, int] = {
    "AAA": 98,
    "AA": 94,
    "A": 88,
    "BBB": 80,
    "BB": 70,
    "B": 55,
    "D": 25,
}

#: Yeterli sicil olmadığında kullanılan nötr not.
NEUTRAL_RATING = "BBB"

#: (alt sınır kazanma oranı, not) — yüksekten düşüğe.
_WIN_RATE_LADDER: tuple[tuple[float, str], ...] = (
    (0.65, "AAA"),
    (0.58, "AA"),
    (0.52, "A"),
    (0.45, "BBB"),
    (0.38, "BB"),
    (0.00, "B"),
)

#: Bu kadar ardışık kayıp doğrudan temerrüt notu (D).
DEFAULT_STREAK = 6

#: Teklif faiz çarpanı (taban faize uygulanır): iyi not indirim, kötü not ceza.
RATE_MULTIPLIERS: dict[str, float] = {
    "AAA": 0.70,
    "AA": 0.80,
    "A": 0.90,
    "BBB": 1.00,
    "BB": 1.15,
    "B": 1.30,
    "D": 2.00,
}

#: Not → borç limiti çarpanı.
LIMIT_MULTIPLIERS: dict[str, float] = {
    "AAA": 1.60,
    "AA": 1.40,
    "A": 1.20,
    "BBB": 1.00,
    "BB": 0.75,
    "B": 0.55,
    "D": 0.30,
}


@dataclass(frozen=True, slots=True)
class CreditRating:
    """Bir trader'ın kredi fotoğrafı."""

    rating: str
    collection_rate_pct: int
    win_rate_pct: float
    reason: str


def consecutive_losses(pnls: Sequence[float]) -> int:
    """Kapanmış işlem listesinin sonundaki ardışık zarar sayısı."""
    count = 0
    for pnl in reversed(list(pnls)):
        if float(pnl) < 0:
            count += 1
        else:
            break
    return count


def _downgrade(rating: str, steps: int) -> str:
    if steps <= 0:
        return rating
    idx = RATINGS.index(rating)
    return RATINGS[min(len(RATINGS) - 1, idx + steps)]


def _steps_for_streak(streak: int) -> int:
    if streak >= 4:
        return 3
    if streak == 3:
        return 2
    if streak == 2:
        return 1
    return 0


def collection_rate_pct(rating: str) -> int:
    """Not → tahsilat beklentisi (%). Bilinmeyen not → en kötü kabul."""
    return COLLECTION_RATES.get(rating, COLLECTION_RATES["D"])


def evaluate_credit(
    win_count: int,
    loss_count: int,
    total_pnl: float,
    consecutive_losses: int = 0,  # noqa: A002 — okunabilirlik için parametre adı
) -> CreditRating:
    """Kapanış verisinden kredi notunu türetir (saf).

    Sıra: ardışık kayıp → taban not (kazanma oranı) → aşağı ayarlar (streak, PnL).
    """
    wins = max(0, int(win_count))
    losses = max(0, int(loss_count))
    total = wins + losses
    streak = max(0, int(consecutive_losses))

    if total < CALIBRATION_MIN_TRADES:
        return CreditRating(
            rating=NEUTRAL_RATING,
            collection_rate_pct=collection_rate_pct(NEUTRAL_RATING),
            win_rate_pct=round(100.0 * wins / total, 1) if total else 0.0,
            reason=f"yetersiz sicil ({total}/{CALIBRATION_MIN_TRADES} işlem) — nötr not",
        )

    if streak >= DEFAULT_STREAK:
        return CreditRating(
            rating="D",
            collection_rate_pct=collection_rate_pct("D"),
            win_rate_pct=round(100.0 * wins / total, 1),
            reason=f"{streak} ardışık kayıp — temerrüt notu",
        )

    win_rate = wins / total
    base = next(rating for threshold, rating in _WIN_RATE_LADDER if win_rate >= threshold)

    steps = _steps_for_streak(streak)
    notes: list[str] = []
    if steps:
        notes.append(f"{streak} ardışık kayıp (-{steps} kademe)")
    if float(total_pnl) < 0:
        steps += 1
        notes.append("toplam PnL negatif (-1 kademe)")

    rating = _downgrade(base, steps)
    reason = "; ".join(notes) if notes else f"kazanma oranı %{win_rate * 100:.1f}"

    return CreditRating(
        rating=rating,
        collection_rate_pct=collection_rate_pct(rating),
        win_rate_pct=round(win_rate * 100.0, 1),
        reason=reason,
    )


def price_offer(base_rate: float, rating: str) -> float:
    """Nota göre taban faizi fiyatla. Sonuç 2 %–50 % aralığına kırpılır."""
    multiplier = RATE_MULTIPLIERS.get(rating, RATE_MULTIPLIERS["D"])
    return round(max(0.02, min(0.50, float(base_rate) * multiplier)), 4)


def credit_limit_multiplier(rating: str) -> float:
    """Not → borç limiti çarpanı (1.0 = taban limit)."""
    return LIMIT_MULTIPLIERS.get(rating, LIMIT_MULTIPLIERS["D"])


def describe_credit(rating: CreditRating, limit_base: Optional[float] = None) -> str:
    """UI/panel için tek satır Türkçe özet."""
    text = (
        f"Not {rating.rating} · tahsilat beklentisi %{rating.collection_rate_pct} "
        f"· kazanma %{rating.win_rate_pct:.1f}"
    )
    if limit_base is not None:
        text += f" · önerilen limit ${limit_base * credit_limit_multiplier(rating.rating):,.0f}"
    return text
