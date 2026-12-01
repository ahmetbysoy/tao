"""A1 — RepaymentPipeline: kâr → borç köprüsü.

Oyunun çekirdek döngüsü burada kapanır: bir trader (5 AI + oyuncu koltuğu) kâr ettiğinde
kârın bir kısmı **kendi kararıyla** borcuna gider. Otomatik "sihirli" bir ödeme yok,
deterministik bir karar var.

İlkeler:
  * Saf fonksiyonlar: ağ yok, zaman yok, rastgelelik yok (aynı girdi → aynı çıktı).
  * Kâr yalnız POZİTİFSE ödenir; zarar borcu büyütmez (bileşik faiz ayrı işler).
  * Ödeme; kâr payı, kalan borç ve mevcut bakiye ile sınırlanır → bakiye negatife düşmez.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Literal, Optional

RepaymentMode = Literal["aggressive", "balanced", "survival"]

#: Modun kâr payı — tek kaynak (test bunu sabitler).
MODE_SHARE: Dict[str, float] = {
    "aggressive": 0.80,
    "balanced": 0.40,
    "survival": 0.10,
}

#: Borç baskısı bu eşiğin ÜZERİNDE ise trader kendi ipucunu unutur, agresife geçer.
PRESSURE_FORCE_AGGRESSIVE = 60

#: Ödemenin gerçekten yapılabilmesi için gereken en küçük tutar (toz ödeme yok).
MIN_REPAYMENT = 0.01


@dataclass(frozen=True)
class RepaymentIntent:
    """Trader'ın kapanış sonrası borç ödeme kararı."""

    mode: RepaymentMode
    share: float
    reason: str


def choose_repayment(
    owed: float,
    pressure_pct: float,
    balance: float,
    mode_hint: Optional[str] = None,
) -> RepaymentIntent:
    """Borç baskısına ve trader'ın eğilimine göre ödeme modunu seçer (deterministik)."""
    owed = max(0.0, float(owed or 0.0))
    if owed <= 0.0:
        return RepaymentIntent(mode="survival", share=0.0, reason="borç yok")

    pressure = float(pressure_pct or 0.0)
    if pressure > PRESSURE_FORCE_AGGRESSIVE:
        return RepaymentIntent(
            mode="aggressive",
            share=MODE_SHARE["aggressive"],
            reason=f"borç baskısı {pressure:.0f}/100 — agresif moda zorlandı",
        )

    mode: RepaymentMode
    if mode_hint in MODE_SHARE:
        mode = mode_hint  # type: ignore[assignment]
        reason = f"trader eğilimi: {mode}"
    else:
        mode = "balanced"
        reason = "varsayılan denge modu"

    return RepaymentIntent(mode=mode, share=MODE_SHARE[mode], reason=reason)


def compute_repayment_amount(
    net_pnl: float,
    share: float,
    owed: float,
    available_balance: float,
) -> float:
    """Kâr, borç ve bakiye üçlüsünden gerçek ödeme tutarını üretir."""
    net_pnl = float(net_pnl or 0.0)
    share = float(share or 0.0)
    owed = max(0.0, float(owed or 0.0))
    available = max(0.0, float(available_balance or 0.0))

    if net_pnl <= 0.0 or share <= 0.0 or owed <= 0.0:
        return 0.0

    amount = min(net_pnl * share, owed, available)
    if amount < MIN_REPAYMENT:
        return 0.0
    # Kuruş altı gürültüyü kes; kalan borç yine tam sayıya yakın kalsın.
    return round(amount, 2)
