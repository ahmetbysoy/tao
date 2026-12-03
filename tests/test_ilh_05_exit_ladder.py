"""T-ILH-05 — Çıkış merdiveni (R-kademeli stop yönetimi).

Kaynak: `ahmetbysoy/tefeci` → `positionManager.ts` `manageOpenPositions()`.
Orada pozisyon üç kademede yönetiliyordu:
  * **+1R** → stop maliyete çekilir, üstüne komisyon yastığı (%0,08) eklenir
  * **+1,6R** → ATR tabanlı takip stopu devreye girer (1,5 ATR)
  * **8 dakika** → zaman stopu: kâr da zarar da olsa kapat
  * **hedef** → 2,2 × ATR

TAO'da şu an yalnız sabit SL/TP var; pozisyon "kur ve unut" modunda. Bu görev
pozisyonu canlı yönetime geçirir. Tasarım kararı: tüm karar mantığı saf
`plan_exit()` fonksiyonunda — worker sadece uygular, test saat/ATR enjekte eder.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.exit_ladder import (
    BREAKEVEN_R,
    FEE_CUSHION_PCT,
    TIME_STOP_MS,
    TRAIL_ATR_MULT,
    TRAIL_START_R,
    atr_from_prices,
    plan_exit,
    r_multiple,
    take_profit_from_atr,
)

REPO = Path(__file__).resolve().parents[1]
WORKER_SRC = REPO / "src" / "backend" / "worker.py"


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"#.*", "", text))


# --- R katsayısı ------------------------------------------------------------

def test_r_multiple_long_and_short():
    # LONG: giriş 100, stop 98 → risk 2; fiyat 104 → +2R
    assert r_multiple("LONG", 100.0, 98.0, 104.0) == pytest.approx(2.0)
    # SHORT: giriş 100, stop 102 → risk 2; fiyat 96 → +2R
    assert r_multiple("SHORT", 100.0, 102.0, 96.0) == pytest.approx(2.0)
    # Zarardaki taraf negatif
    assert r_multiple("LONG", 100.0, 98.0, 99.0) == pytest.approx(-0.5)


def test_r_multiple_is_none_safe_on_zero_risk():
    assert r_multiple("LONG", 100.0, 100.0, 105.0) == 0.0


# --- ATR --------------------------------------------------------------------

def test_atr_from_prices_is_mean_absolute_move():
    # |101-100|=1, |103-101|=2, |102-103|=1 → ortalama 4/3
    assert atr_from_prices([100.0, 101.0, 103.0, 102.0]) == pytest.approx(4 / 3, rel=1e-6)
    assert atr_from_prices([100.0]) == 0.0


def test_take_profit_uses_2_2_atr():
    # LONG giriş 100, ATR 2 → TP 104.4
    assert take_profit_from_atr("LONG", 100.0, 2.0) == pytest.approx(104.4)
    assert take_profit_from_atr("SHORT", 100.0, 2.0) == pytest.approx(95.6)
    assert take_profit_from_atr("LONG", 100.0, 0.0) is None


# --- merdiven kademeleri ----------------------------------------------------

def test_below_1r_holds_with_original_stop():
    p = plan_exit("LONG", 100.0, 98.0, 101.5, atr=1.0, hold_ms=0)
    assert p.action == "hold"
    assert p.stage == "risk"
    assert p.stop_loss == 98.0


def test_plus_1r_moves_stop_to_breakeven_with_fee_cushion():
    p = plan_exit("LONG", 100.0, 98.0, 102.2, atr=1.0, hold_ms=0)
    assert p.action == "move_stop"
    assert p.stage == "breakeven"
    # Maliyet + komisyon yastığı: 100 * (1 + 0.0008)
    assert p.stop_loss == pytest.approx(100.0 * (1 + FEE_CUSHION_PCT))
    assert "maliyet" in p.reason or "başabaş" in p.reason


def test_plus_1_6r_switches_to_atr_trailing():
    # risk 2, fiyat 104 → +2R, ATR 1 → trail = 104 - 1.5*1 = 102.5
    p = plan_exit("LONG", 100.0, 98.0, 104.0, atr=1.0, hold_ms=0)
    assert p.action == "move_stop"
    assert p.stage == "trailing"
    assert p.stop_loss == pytest.approx(104.0 - TRAIL_ATR_MULT * 1.0)
    assert "takip" in p.reason


def test_trailing_never_loosens_an_existing_stop():
    # Mevcut stop 103.0; trail 102.5 → gevşetme yok, elde tut
    p = plan_exit("LONG", 100.0, 103.0, 104.0, atr=1.0, hold_ms=0)
    assert p.action == "hold"
    assert p.stop_loss == 103.0


def test_short_side_ladder_is_mirrored():
    # SHORT: giriş 100, stop 102, risk 2; fiyat 96.5 → +1.75R, ATR 1 → trail 98.0
    p = plan_exit("SHORT", 100.0, 102.0, 96.5, atr=1.0, hold_ms=0)
    assert p.action == "move_stop"
    assert p.stage == "trailing"
    assert p.stop_loss == pytest.approx(96.5 + TRAIL_ATR_MULT * 1.0)


def test_time_stop_closes_after_8_minutes():
    p = plan_exit("LONG", 100.0, 98.0, 100.1, atr=1.0, hold_ms=TIME_STOP_MS)
    assert p.action == "exit"
    assert "zaman" in p.reason.lower()


def test_time_stop_does_not_fire_before_8_minutes():
    p = plan_exit("LONG", 100.0, 98.0, 100.1, atr=1.0, hold_ms=TIME_STOP_MS - 1)
    assert p.action == "hold"


def test_missing_stop_returns_hold_without_crashing():
    p = plan_exit("LONG", 100.0, None, 105.0, atr=1.0, hold_ms=0)
    assert p.action == "hold"
    assert p.stop_loss is None


def test_zero_atr_does_not_emit_trailing_stop():
    p = plan_exit("LONG", 100.0, 98.0, 106.0, atr=0.0, hold_ms=0)
    # ATR yoksa takip kademesi atlanır, +1R kuralı yine uygulanır
    assert p.stage == "breakeven"
    assert p.action == "move_stop"


def test_constants_match_documented_ladder():
    assert BREAKEVEN_R == 1.0
    assert TRAIL_START_R == 1.6
    assert TRAIL_ATR_MULT == 1.5
    assert TIME_STOP_MS == 8 * 60 * 1000
    assert FEE_CUSHION_PCT == pytest.approx(0.0008)


# --- worker entegrasyonu ----------------------------------------------------

def test_worker_uses_plan_exit_in_position_management():
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert "plan_exit(" in flat, "worker çıkış merdivenini kullanmıyor"
    assert "TIME_STOP_MS" in flat or "hold_ms" in flat, "zaman stopu bağlı değil"
    # T0.5 (3 Ara 2026): ATR artık 1 dakikalık barlardan gelir — tick penceresi
    # 120 tick ≈ 0,04 sn olduğu için "ATR" gerçek ATR'nin ~1/100'üydü (rapor F5).
    assert "atr_from_bars(" in flat, "ATR barlardan hesaplanmıyor"
    assert "bars_1m" in flat, "1 dk bar toplayıcı worker'a bağlı değil"
    assert "atr_from_prices([px for _, px in window])" not in flat


@pytest.mark.asyncio
async def test_worker_moves_stop_when_position_reaches_target_r():
    """Davranış: +1,6R'de stop ATR takibine geçer, gerekçe loglanır."""
    from src.backend.exchange_sim import Position
    from src.backend.ledger import DebtLedger, SupabaseSync
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    # T0.5: ATR 1 USDT olacak şekilde 14 adet 1 dakikalık bar (high-low = 1)
    bars = worker.bars_1m.setdefault(
        "BTCUSDT", __import__("src.backend.bars", fromlist=["BarAggregator"]).BarAggregator()
    )
    from src.backend.bars import Bar

    for i in range(20):
        bars.add_bar(Bar(i * 60_000, 100.0, 100.5, 99.5, 100.0))

    pos = Position(
        position_id="pos_test",
        trader_id="selo",
        symbol="BTCUSDT",
        side="LONG",
        entry_price=100.0,
        qty=1.0,
        leverage=10,
        isolated_margin=50.0,
        liquidation_price=90.0,
        entry_fee=0.0,
        stop_loss=98.0,
        opened_at_ms=int(__import__("time").time() * 1000),
    )
    worker.positions[pos.position_id] = pos

    await worker._manage_position(pos, 104.0)  # +2R
    assert pos.stop_loss > 98.0
    assert pos.stop_loss == pytest.approx(104.0 - TRAIL_ATR_MULT * 1.0)


@pytest.mark.asyncio
async def test_worker_time_stop_closes_position():
    from src.backend.exchange_sim import Position
    from src.backend.ledger import DebtLedger, SupabaseSync
    from src.backend.worker import TefeciWorker
    import time as _time

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    worker.balances["selo"] = 1000.0

    pos = Position(
        position_id="pos_old",
        trader_id="selo",
        symbol="BTCUSDT",
        side="LONG",
        entry_price=100.0,
        qty=1.0,
        leverage=10,
        isolated_margin=50.0,
        liquidation_price=90.0,
        entry_fee=0.0,
        stop_loss=98.0,
        opened_at_ms=int(_time.time() * 1000) - TIME_STOP_MS - 1000,
    )
    worker.positions[pos.position_id] = pos

    await worker._manage_position(pos, 100.5)
    assert pos.position_id not in worker.positions, "8 dakikayı geçen pozisyon kapanmalı"
