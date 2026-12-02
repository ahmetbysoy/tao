"""T-ILH-06 — Sınırlı pazarlık motoru (teklif → karşı teklif → anlaşma).

İlham: `ahmetbysoy/tefeci` → `tradingEngine.ts:800-880` + `NegotiationModal.tsx`.
Orada trader karaktere göre karşı teklif veriyordu (tur ≥ 3 → kabul, `selo`
pazarlık etmez, oran ≤ %15 → hemen kabul, karşı teklif `teklif − (3..7)` puan).

TAO'ya uyarlama:
  * **Rastgelelik yok.** Karşı teklif adımı; trader'ın kredi notu (T-ILH-01),
    borç baskısı, karakter katılığı ve tur sayısından **deterministik** türetilir.
  * Oran **teklif edilenden yüksek olamaz** ve **%8 tabanının altına inemez**.
  * Vade uzar ama 25 günü geçmez.
  * Konuşma metni `{rate}` yer tutucusu **doldurulmuş** gelir (TTS'e hazır).

Kurallar (sırayla):
  1. `no_bargain` karakter (selo) → 1. turda kabul.
  2. `round_no >= MAX_ROUND` → kabul (pazarlık sonsuza uzamaz).
  3. `offer_rate <= ACCEPT_RATE` (%15) → hemen kabul.
  4. Aksi hâlde karşı teklif: `rate = max(MIN_RATE, offer - adım)`.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from src.backend.credit import RATINGS

ACCEPT_VERDICT = "KABUL"
COUNTER_VERDICT = "KARSI_TEKLIF"

#: Oran tabanı: hiçbir karşı teklif bunun altına inmez.
MIN_RATE = 0.08
#: Bu oran ve altı teklifler hemen kabul edilir (%15).
ACCEPT_RATE = 0.15
#: En fazla bu turda anlaşma zorunlu.
MAX_ROUND = 3
#: Karşı teklifte vade artışı (gün).
TERM_STEP_DAYS = 5
#: Vade tavanı (gün).
MAX_TERM_DAYS = 25
#: Karşı teklif adımının sınırları (yüzde puan).
MIN_STEP_PP = 3
MAX_STEP_PP = 7


@dataclass(frozen=True, slots=True)
class CounterOffer:
    """Trader'ın cevabı: kabul ya da karşı teklif + konuşma metni."""

    verdict: str
    rate: float
    term_days: int
    round_no: int
    speech: str

    @property
    def accepted(self) -> bool:
        return self.verdict == ACCEPT_VERDICT


def _rating_tier(rating: str) -> int:
    """AAA=0 … D=6 — kötü not tavizi büyütür."""
    try:
        return RATINGS.index(rating)
    except ValueError:
        return len(RATINGS) - 1


def _step_pp(
    credit_rating: str,
    debt_pressure_pct: float,
    stubbornness: float,
) -> int:
    """Karşı teklif adımı (yüzde puan), 3..7 aralığında ve deterministik."""
    tier = _rating_tier(credit_rating)
    pressure_bonus = 2 if float(debt_pressure_pct) >= 60 else (1 if float(debt_pressure_pct) >= 30 else 0)
    rating_bonus = tier // 3  # AAA-AA-A → 0, BBB-BB → 1, B-D → 2
    stubborn_penalty = int(round(max(0.0, min(2.0, float(stubbornness)))))
    step = MIN_STEP_PP + pressure_bonus + rating_bonus - stubborn_penalty
    return max(MIN_STEP_PP, min(MAX_STEP_PP, step))


def counter_offer(
    offer_rate: float,
    offer_term_days: int = 10,
    round_no: int = 1,
    *,
    credit_rating: str = "BBB",
    debt_pressure_pct: float = 0.0,
    stubbornness: float = 1.0,
    no_bargain: bool = False,
) -> CounterOffer:
    """Trader'ın teklife cevabı (saf, deterministik)."""
    rate = round(max(MIN_RATE, min(0.50, float(offer_rate))), 4)
    term = max(1, min(MAX_TERM_DAYS, int(offer_term_days)))
    rnd = max(1, int(round_no))

    if no_bargain or rnd >= MAX_ROUND or rate <= ACCEPT_RATE:
        reason = "pazarlık yok" if no_bargain else ("son tur" if rnd >= MAX_ROUND else "oran iyi")
        return CounterOffer(
            verdict=ACCEPT_VERDICT,
            rate=rate,
            term_days=term,
            round_no=rnd,
            speech=f"Kabul: %{rate * 100:.0f} faizle anlaştık ({reason}).",
        )

    step = _step_pp(credit_rating, debt_pressure_pct, stubbornness) / 100.0
    counter_rate = round(max(MIN_RATE, rate - step), 4)
    counter_term = min(MAX_TERM_DAYS, term + TERM_STEP_DAYS)

    return CounterOffer(
        verdict=COUNTER_VERDICT,
        rate=counter_rate,
        term_days=counter_term,
        round_no=rnd,
        speech=(
            f"%{rate * 100:.0f} çok; %{counter_rate * 100:.0f} yaparım, "
            f"vade {counter_term} gün olsun."
        ),
    )
