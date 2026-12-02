"""T-ILH-01 — Kredi notu (AAA→D) ve tahsilat beklentisi.

Kaynak: `ahmetbysoy/tefeci` → `strategyBrain.ts:54-81` `evaluateCreditRating()`.
Orada not tek fonksiyondan türetiliyordu (kazanma oranı, toplam PnL, ardışık
kayıp) ve her kademenin bir **tahsilat yüzdesi** vardı (AAA %98 … D %25). Bu,
"borç verirken riski fiyatla" mekaniğinin ölçülebilir çekirdeği.

TAO'da şu an `tefeci_ledger.reputation` tek skaler: trader bazlı risk farkı yok.
Bu modül notu türetir, `tefeci_economy` de teklif fiyatlamasında kullanır.

Kademe tablosu (kabul kriterindeki eşikler: %65 / %58 / %52 / %45):

| Not | Koşul (yeterli sicil varsa)   | Tahsilat |
|-----|-------------------------------|----------|
| AAA | kazanma ≥ %65                 | %98      |
| AA  | ≥ %58                         | %94      |
| A   | ≥ %52                         | %88      |
| BBB | ≥ %45                         | %80      |
| BB  | ≥ %38                         | %70      |
| B   | < %38                         | %55      |
| D   | ≥ 6 ardışık kayıp / PnL iflas | %25      |

Ardışık kayıplar kademeyi aşağı çeker (2 → 1, 3 → 2, 4+ → 3 kademe).
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.credit import (
    CALIBRATION_MIN_TRADES,
    RATINGS,
    collection_rate_pct,
    consecutive_losses,
    credit_limit_multiplier,
    evaluate_credit,
    price_offer,
)

REPO = Path(__file__).resolve().parents[1]
ECONOMY_SRC = REPO / "src" / "backend" / "tefeci_economy.py"


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"#.*", "", text))


# --- kademe eşikleri --------------------------------------------------------

@pytest.mark.parametrize(
    "wins,losses,expected",
    [
        (70, 30, "AAA"),   # %70
        (65, 35, "AAA"),   # tam eşik
        (60, 40, "AA"),    # %60
        (54, 46, "A"),     # %54
        (47, 53, "BBB"),   # %47
        (40, 60, "BB"),    # %40
        (20, 80, "B"),     # %20
    ],
)
def test_rating_thresholds(wins, losses, expected):
    r = evaluate_credit(win_count=wins, loss_count=losses, total_pnl=100.0, consecutive_losses=0)
    assert r.rating == expected


def test_insufficient_history_is_neutral_not_aaa():
    """Sicil yoksa cömert not vermeyiz — nötr BBB + gerekçe."""
    r = evaluate_credit(win_count=1, loss_count=1, total_pnl=0.0, consecutive_losses=0)
    assert r.rating == "BBB"
    assert "sicil" in r.reason.lower()
    assert CALIBRATION_MIN_TRADES >= 5


def test_collection_rate_is_monotonic_across_ratings():
    rates = [collection_rate_pct(r) for r in RATINGS]
    assert rates == sorted(rates, reverse=True), "not düştükçe tahsilat oranı düşmeli"
    assert rates[0] == 98
    assert rates[-1] == 25


# --- ardışık kayıp etkisi ---------------------------------------------------

def test_consecutive_losses_downgrade_rating():
    base = evaluate_credit(win_count=70, loss_count=30, total_pnl=500.0, consecutive_losses=0)
    drop2 = evaluate_credit(win_count=70, loss_count=30, total_pnl=500.0, consecutive_losses=2)
    drop3 = evaluate_credit(win_count=70, loss_count=30, total_pnl=500.0, consecutive_losses=3)
    assert base.rating == "AAA"
    assert RATINGS.index(drop2.rating) == RATINGS.index("AAA") + 1
    assert RATINGS.index(drop3.rating) == RATINGS.index("AAA") + 2


def test_six_consecutive_losses_is_default_rating():
    r = evaluate_credit(win_count=80, loss_count=20, total_pnl=900.0, consecutive_losses=6)
    assert r.rating == "D"
    assert collection_rate_pct(r.rating) == 25


def test_negative_pnl_downgrades_one_step():
    good = evaluate_credit(win_count=70, loss_count=30, total_pnl=500.0, consecutive_losses=0)
    bad = evaluate_credit(win_count=70, loss_count=30, total_pnl=-120.0, consecutive_losses=0)
    assert RATINGS.index(bad.rating) == RATINGS.index(good.rating) + 1


def test_rating_floor_never_below_D():
    r = evaluate_credit(win_count=10, loss_count=90, total_pnl=-5000.0, consecutive_losses=5)
    assert r.rating == "D"


def test_consecutive_losses_helper_counts_tail():
    assert consecutive_losses([5.0, -1.0, -2.0, -3.0]) == 3
    assert consecutive_losses([-1.0, 2.0]) == 0
    assert consecutive_losses([]) == 0


# --- fiyatlama --------------------------------------------------------------

def test_price_offer_depends_on_rating():
    cheap = price_offer(0.10, "AAA")
    costly = price_offer(0.10, "D")
    assert cheap < 0.10 < costly or costly > cheap
    assert costly > cheap
    # AAA indirimli, D cezalı
    assert cheap == pytest.approx(0.07, abs=0.03)


def test_credit_limit_multiplier_shrinks_with_risk():
    assert credit_limit_multiplier("AAA") > credit_limit_multiplier("BBB")
    assert credit_limit_multiplier("BBB") > credit_limit_multiplier("D")
    assert credit_limit_multiplier("D") > 0


def test_evaluate_is_deterministic():
    a = evaluate_credit(win_count=57, loss_count=43, total_pnl=320.5, consecutive_losses=1)
    b = evaluate_credit(win_count=57, loss_count=43, total_pnl=320.5, consecutive_losses=1)
    assert a == b


def test_no_randomness_in_module():
    src = (REPO / "src" / "backend" / "credit.py").read_text(encoding="utf-8")
    assert "random" not in src.lower()


# --- entegrasyon ------------------------------------------------------------

def test_economy_pricing_uses_credit_module():
    flat = _flat(ECONOMY_SRC.read_text(encoding="utf-8"))
    assert "price_offer(" in flat, "teklif fiyatlaması kredi notunu kullanmıyor"


def test_worker_exposes_credit_endpoint():
    worker_src = _flat((REPO / "src" / "backend" / "worker.py").read_text(encoding="utf-8"))
    assert "/api/credit" in worker_src, "kredi notu API'den okunamıyor"
    assert "evaluate_credit(" in worker_src, "worker notu hesaplamıyor"
