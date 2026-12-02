"""T-ILH-02 — Risk hafızası: NORMAL / TEMKİNLİ / BUZDA + 60 sn sembol cooldown.

Kaynak: `ahmetbysoy/tefeci` → `strategyBrain.ts:47-52` + `tradingEngine.ts:606`.
Orada kayıp serisi trader'ı frenliyordu:
  1 kayıp → TEMKİNLİ (kaldıraç ×0,7, risk bütçesi %18)
  2 kayıp → BUZDA   (kaldıraç ×0,45, risk bütçesi %12)
üstüne **60 saniye sembol cooldown'u** ("rövanş yasağı") geliyordu.

TAO'da trader'lar kayıptan sonra aynı agresiflikle devam ediyordu. Bu modül
"kaybeden trader kendini frenler" hissini kurar. Durum worker'da kalıcıdır ve
`events` tablosuna `RISK_MEMORY` anlık görüntüsü olarak yazılır (şema değişikliği
yok — jsonb payload).
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.risk_memory import (
    BUZDA,
    COOLDOWN_MS,
    NORMAL,
    TEMKINLI,
    RiskMemory,
    mode_for,
)

REPO = Path(__file__).resolve().parents[1]
WORKER_SRC = REPO / "src" / "backend" / "worker.py"


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"#.*", "", text))


# --- mod eşlemesi -----------------------------------------------------------

@pytest.mark.parametrize("streak,expected", [(0, NORMAL), (1, TEMKINLI), (2, BUZDA), (5, BUZDA)])
def test_mode_for_streak(streak, expected):
    assert mode_for(streak) == expected


def test_mode_multipliers_are_ordered():
    m = RiskMemory()
    assert m.lev_multiplier("selo") == 1.0
    assert m.risk_budget_pct("selo") == 25
    m.record_result("selo", "BTCUSDT", won=False, now_ms=1_000)
    assert m.mode("selo") == TEMKINLI
    assert m.lev_multiplier("selo") == pytest.approx(0.70)
    assert m.risk_budget_pct("selo") == 18
    m.record_result("selo", "BTCUSDT", won=False, now_ms=COOLDOWN_MS + 2_000)
    assert m.mode("selo") == BUZDA
    assert m.lev_multiplier("selo") == pytest.approx(0.45)
    assert m.risk_budget_pct("selo") == 12


def test_win_resets_to_normal():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=1_000)
    m.record_result("selo", "BTCUSDT", won=False, now_ms=COOLDOWN_MS + 2_000)
    assert m.mode("selo") == BUZDA
    m.record_result("selo", "ETHUSDT", won=True, now_ms=2 * COOLDOWN_MS)
    assert m.mode("selo") == NORMAL
    assert m.lev_multiplier("selo") == 1.0


# --- cooldown ---------------------------------------------------------------

def test_loss_starts_symbol_cooldown():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=10_000)
    assert m.is_on_cooldown("selo", "BTCUSDT", now_ms=10_000 + COOLDOWN_MS - 1) is True
    assert m.is_on_cooldown("selo", "BTCUSDT", now_ms=10_000 + COOLDOWN_MS) is False
    # Cooldown sembole özel: başka sembol serbest
    assert m.is_on_cooldown("selo", "ETHUSDT", now_ms=10_000) is False


def test_win_does_not_start_cooldown():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=True, now_ms=10_000)
    assert m.is_on_cooldown("selo", "BTCUSDT", now_ms=10_001) is False


def test_cooldown_is_per_trader():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=10_000)
    assert m.is_on_cooldown("kemal", "BTCUSDT", now_ms=10_001) is False


def test_cooldown_ms_left_and_purge():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=1_000)
    assert m.cooldown_ms_left("selo", "BTCUSDT", now_ms=1_000) == COOLDOWN_MS
    m.purge_expired(now_ms=1_000 + COOLDOWN_MS + 1)
    assert m.is_on_cooldown("selo", "BTCUSDT", now_ms=1_000 + COOLDOWN_MS + 1) is False


# --- anlık görüntü / kalıcılık ----------------------------------------------

def test_snapshot_shape_and_determinism():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=5_000)
    snap = m.snapshot("selo", "BTCUSDT", now_ms=5_000)
    assert snap["mode"] == TEMKINLI
    assert snap["consecutive_losses"] == 1
    assert snap["lev_multiplier"] == pytest.approx(0.70)
    assert snap["risk_budget_pct"] == 18
    assert snap["cooldown_ms_left"] == COOLDOWN_MS
    assert snap == m.snapshot("selo", "BTCUSDT", now_ms=5_000)


def test_round_trip_persistence():
    m = RiskMemory()
    m.record_result("selo", "BTCUSDT", won=False, now_ms=5_000)
    m.record_result("kemal", "ETHUSDT", won=True, now_ms=6_000)
    restored = RiskMemory.from_dict(m.to_dict())
    assert restored.mode("selo") == TEMKINLI
    assert restored.is_on_cooldown("selo", "BTCUSDT", now_ms=5_500) is True
    assert restored.mode("kemal") == NORMAL


def test_from_dict_tolerates_garbage():
    assert RiskMemory.from_dict({}).mode("selo") == NORMAL
    assert RiskMemory.from_dict(None).mode("kemal") == NORMAL


def test_no_randomness():
    src = (REPO / "src" / "backend" / "risk_memory.py").read_text(encoding="utf-8")
    assert "random" not in src.lower()


# --- worker entegrasyonu ----------------------------------------------------

def test_worker_blocks_signals_during_cooldown():
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert "RiskMemory(" in flat, "worker risk hafızası tutmuyor"
    assert "is_on_cooldown(" in flat, "cooldown kapısı yok"
    assert "RISK_COOLDOWN" in flat, "cooldown olayı yazılmıyor"
    assert "RISK_MEMORY" in flat, "durum kalıcılaştırılmıyor"


def test_worker_applies_mode_multipliers():
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert "lev_multiplier(" in flat, "kaldıraç çarpanı uygulanmıyor"
    assert "risk_budget_pct(" in flat, "risk bütçesi uygulanmıyor"


@pytest.mark.asyncio
async def test_worker_closes_ladder_through_risk_memory():
    """Kapanışta kayıp/zafer risk hafızasına yazılmalı."""
    from src.backend.exchange_sim import Position
    from src.backend.ledger import DebtLedger, SupabaseSync
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    worker.balances["selo"] = 1000.0
    pos = Position(
        position_id="pos_x",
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
    )
    worker.positions[pos.position_id] = pos
    await worker._close_position(pos, 98.0, "Stop-Loss tetiklendi")
    assert worker.risk_memory.mode("selo") == TEMKINLI
    assert worker.risk_memory.is_on_cooldown("selo", "BTCUSDT", now_ms=worker.risk_memory.cooldown_until("selo", "BTCUSDT") - 1)


@pytest.mark.asyncio
async def test_risk_memory_restores_from_events_table():
    """Açılışta son RISK_MEMORY olayı geri yüklenir (worker restart dayanıklılığı)."""
    from src.backend.ledger import DebtLedger
    from src.backend.worker import TefeciWorker

    state = RiskMemory()
    state.record_result("selo", "BTCUSDT", won=False, now_ms=1_000)
    state.record_result("selo", "BTCUSDT", won=False, now_ms=2_000)

    class FakeSync:
        connected = False

        async def fetch_all(self, table, limit=200):
            return [
                {"type": "OPEN_POSITION", "payload": {}},
                {"type": "RISK_MEMORY", "payload": {"state": state.to_dict()}},
            ]

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=FakeSync())
    await worker._restore_risk_memory()
    assert worker.risk_memory.mode("selo") == BUZDA
    assert worker.risk_memory.consecutive_losses("selo") == 2


@pytest.mark.asyncio
async def test_restore_tolerates_missing_rows():
    from src.backend.ledger import DebtLedger
    from src.backend.worker import TefeciWorker

    class FakeSync:
        connected = False

        async def fetch_all(self, table, limit=200):
            return []

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=FakeSync())
    await worker._restore_risk_memory()
    assert worker.risk_memory.mode("selo") == NORMAL
