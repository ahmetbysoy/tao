"""T-ILH-07 — Sicil kaydı: R-katı, MFE/MAE ve "Niye girdi / Ne oldu / Öneri".

Kaynak: `ahmetbysoy/tefeci` → `types/index.ts:153-177` + `tradingEngine.ts:687-777`.
Orada her kapanış kaydı **teşhis** taşıyor: neden girildi, ne oldu, bir sonraki
sefer ne yapmalı ("kaldıraç fazla + iğne mark price'ı deldi → kaldıracı %60'a
çek"). TAO'nun `ClosedTradeLog`'unda yalnız serbest metin `reason_entry/exit` var.

TAO'ya uyarlama: teşhis **kural tabanlı sözlükten** üretilir (LLM yok, rastgelelik
yok) ve çıkış nedeni bir enum'a bağlanır; yeni neden eklenirse test kırmızı olur.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from src.backend.logexport import (
    EXIT_DIAGNOSIS,
    ClosedTradeLog,
    classify_exit,
    diagnose,
    export_losses_json,
    export_losses_markdown,
    mfe_mae,
    r_multiple_for_trade,
)

REPO = Path(__file__).resolve().parents[1]


def _log(**over) -> ClosedTradeLog:
    base = dict(
        position_id="pos_1",
        trader_id="selo",
        nickname="Selo",
        symbol="BTCUSDT",
        side="LONG",
        leverage=10,
        entry_price=100.0,
        exit_price=98.0,
        stop_loss=98.0,
        take_profit=110.0,
        net_pnl=-2.5,
        reason_entry="OBI 0.82, RSI 61",
        reason_exit="Stop-Loss tetiklendi",
        mood="focused",
        signal_snapshot={"obi": 0.82},
        closed_at_ms=1_700_000_000_000,
        qty=1.0,
    )
    base.update(over)
    return ClosedTradeLog(**base)


# --- R katsayısı ve MAE/MFE -------------------------------------------------

def test_r_multiple_is_net_pnl_over_initial_risk():
    # Giriş 100, stop 98, qty 1 → risk 2 USDT; net -2.5 → -1.25R
    assert r_multiple_for_trade("LONG", 100.0, 98.0, 1.0, -2.5) == pytest.approx(-1.25)
    assert r_multiple_for_trade("LONG", 100.0, 98.0, 1.0, 4.0) == pytest.approx(2.0)


def test_r_multiple_without_stop_falls_back_to_liquidation_distance():
    # Stop yoksa risk = likidasyon mesafesi (uydurma risk yok)
    r = r_multiple_for_trade("LONG", 100.0, None, 1.0, -5.0, liquidation_price=95.0)
    assert r == pytest.approx(-1.0)
    assert r_multiple_for_trade("LONG", 100.0, None, 1.0, -5.0) == 0.0


def test_mfe_mae_are_in_r_terms_and_signed():
    # LONG giriş 100, stop 98 (risk 2): tepe 104 → +2R, dip 99 → -0.5R
    mfe, mae = mfe_mae("LONG", 100.0, 98.0, best_price=104.0, worst_price=99.0)
    assert mfe == pytest.approx(2.0)
    assert mae == pytest.approx(-0.5)

    # SHORT giriş 100, stop 102: dip 96 → +2R, tepe 101 → -0.5R
    mfe, mae = mfe_mae("SHORT", 100.0, 102.0, best_price=101.0, worst_price=96.0)
    assert mfe == pytest.approx(2.0)
    assert mae == pytest.approx(-0.5)


# --- çıkış sınıflandırma + teşhis -------------------------------------------

@pytest.mark.parametrize(
    "reason,expected",
    [
        ("LİKİDASYON @ $59,000.00 (Liq: $59,100.00)", "LIKIDASYON"),
        ("Stop-Loss tetiklendi", "STOP_LOSS"),
        ("Take-Profit alındı", "TAKE_PROFIT"),
        ("Zaman stopu (8 dk doldu) — pozisyon kapatılıyor", "ZAMAN_STOPU"),
        ("Takip stopu (+2.10R, 1.5×ATR)", "TAKIP_STOPU"),
        ("Tefeci emriyle zorla kapatıldı", "TEFECI_ZORLA"),
        ("bilinmeyen bir şey", "BILINMEYEN"),
    ],
)
def test_classify_exit(reason, expected):
    assert classify_exit(reason) == expected


def test_every_exit_reason_has_diagnosis_and_advice():
    for reason, (why, note) in EXIT_DIAGNOSIS.items():
        assert why, f"{reason} için 'ne oldu' metni yok"
        assert note, f"{reason} için öneri yok"
    assert "LIKIDASYON" in EXIT_DIAGNOSIS


def test_diagnosis_mentions_leverage_advice_for_liquidation():
    why, note = diagnose("LIKIDASYON", r_multiple=-1.0, leverage=50)
    assert "kaldıra" in note.lower()
    assert "50x" in why or "50" in why


def test_diagnostic_text_is_deterministic():
    a = diagnose("STOP_LOSS", r_multiple=-1.0, leverage=10)
    b = diagnose("STOP_LOSS", r_multiple=-1.0, leverage=10)
    assert a == b


# --- kayıt ve dışa aktarma --------------------------------------------------

def test_closed_trade_log_exposes_diagnostic_fields():
    log = _log(exit_reason="STOP_LOSS")
    data = json.loads(export_losses_json([log]))[0]
    for key in (
        "r_multiple",
        "mfe_r",
        "mae_r",
        "exit_reason",
        "why_failed_or_won",
        "improvement_note",
    ):
        assert key in data, f"JSON şemasında {key} yok"


def test_markdown_has_three_diagnosis_sections():
    md = export_losses_markdown([_log(exit_reason="STOP_LOSS")])
    assert "Niye Girdi" in md
    assert "Ne Oldu" in md
    assert "Öneri" in md
    # Eski format korunuyor
    assert "TEFECİ İNTİKAM DEFTERİ" in md
    assert "R" in md


def test_losses_only_in_reports():
    gain = _log(net_pnl=5.0)
    loss = _log(net_pnl=-3.0)
    assert len(json.loads(export_losses_json([gain, loss]))) == 1
    assert "Selo" in export_losses_markdown([loss])
    assert "Selo" not in export_losses_markdown([gain])  # kazanç rapora girmez


def test_no_randomness_in_logexport():
    src = (REPO / "src" / "backend" / "logexport.py").read_text(encoding="utf-8")
    assert "random" not in src.lower()


# --- worker entegrasyonu ----------------------------------------------------

def test_worker_records_diagnosis_on_close():
    worker_src = (REPO / "src" / "backend" / "worker.py").read_text(encoding="utf-8")
    flat = re.sub(r"\s+", " ", re.sub(r"#.*", "", worker_src))
    assert "diagnose(" in flat, "kapanışta teşhis üretilmiyor"
    assert "r_multiple_for_trade(" in flat or "mfe_mae(" in flat, "R/MAE-MFE hesaplanmıyor"
