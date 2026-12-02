"""D1.1 — Worker parite testi (çevrimdışı) ve kayıtlı drift tablosu.

Raporun istediği gibi testin amacı "eşit olduklarını kanıtlamak" değil,
**neyin ne kadar kaydığını sayı olarak sabitlemek**: iki worker farklı strateji
uyguluyor ve bu tablo D1'in gerekçesi.

Kapsam:
  * Python trader sabitleri ↔ TS `TRADER_PROFILES` (4 parametre, sayısal).
  * Bileşik faiz tavanı: TS `min(maxPrincipal, principal*(1+rate))` ifadesi ile
    Python `DebtRecord.compound_if_due` aynı sonucu vermeli (D1.4b).
  * Asimetri bekçisi: borç ödeme köprüsü ve adaptasyon yalnız Python'da; TS'te
    bu işaretçiler yok. D1 tamamlanınca bu test kırılacak — bilinçli.
"""

import pathlib
import re

import pytest

from src.backend.ledger import MAX_COMPOUND_MULTIPLIER, DebtRecord
from src.backend.traders.kemal import TahtaKemal
from src.backend.traders.mehmet import FitilciMehmet
from src.backend.traders.nuri import FonlamaNuri
from src.backend.traders.selo import SeloRoket
from src.backend.traders.sevil import MadamSevil

ROOT = pathlib.Path(__file__).resolve().parents[1]
EDGE = (ROOT / "supabase" / "functions" / "tefeci-worker" / "index.ts").read_text(encoding="utf-8")

TRADER_CLASSES = {
    "selo": SeloRoket,
    "mehmet": FitilciMehmet,
    "kemal": TahtaKemal,
    "nuri": FonlamaNuri,
    "sevil": MadamSevil,
}


def _ts_profiles() -> dict[str, dict[str, float]]:
    """TS `TRADER_PROFILES` bloğunu okur (yalnız sayısal alanlar)."""
    block = EDGE.split("const TRADER_PROFILES", 1)[1].split("\n};", 1)[0]
    profiles: dict[str, dict[str, float]] = {}
    for key in TRADER_CLASSES:
        if not re.search(rf"\b{key}\s*:\s*\{{", block):
            continue
        chunk = block.split(f"{key}:", 1)[1].split("},", 1)[0]
        values: dict[str, float] = {}
        for field in ("baseLeverage", "marginFraction", "slPct", "tpPct"):
            match = re.search(rf"{field}\s*:\s*([0-9.]+)", chunk)
            if match:
                values[field] = float(match.group(1))
        profiles[key] = values
    return profiles


def test_python_and_ts_profiles_exist_for_all_five_traders():
    ts = _ts_profiles()
    assert set(ts) == set(TRADER_CLASSES), ts
    for tid, cls in TRADER_CLASSES.items():
        assert cls.base_leverage > 0, tid


def test_leverage_drift_is_recorded_not_hidden():
    """Kayıtlı drift: Mehmet 50x (Python) vs 25 (TS). D1 gerekçesinin sayısı."""
    ts = _ts_profiles()
    python_leverage = {tid: cls.base_leverage for tid, cls in TRADER_CLASSES.items()}
    drift = {
        tid: (python_leverage[tid], int(ts[tid]["baseLeverage"]))
        for tid in TRADER_CLASSES
        if ts[tid].get("baseLeverage") is not None
        and python_leverage[tid] != int(ts[tid]["baseLeverage"])
    }
    # Ölçülen gerçek: üç trader'da kaldıraç kayması var (rapor yalnız Mehmet'i
    # yazmıştı; Nuri ve Sevil de sapıyor). Tablo sabit — sessizce değişmesin.
    assert drift == {"mehmet": (50, 25), "nuri": (25, 15), "sevil": (8, 10)}, drift


def test_mehmet_parameter_drift_matches_the_report():
    """Raporun 4 parametrelik drift tablosu kodla doğrulanır."""
    mehmet = TRADER_CLASSES["mehmet"]
    ts = _ts_profiles()["mehmet"]
    assert mehmet.base_leverage == 50 and ts["baseLeverage"] == 25
    assert ts["marginFraction"] == pytest.approx(0.22)
    # Python tarafı yüzde değil çarpan kullanır: SL liq×1.001, TP mid×1.008
    python_source = (ROOT / "src" / "backend" / "traders" / "mehmet.py").read_text(encoding="utf-8")
    assert "1.001" in python_source and "1.008" in python_source
    assert ts["slPct"] == pytest.approx(0.0055) and ts["tpPct"] == pytest.approx(0.011)


def test_only_python_has_repayment_and_adaptation():
    """D1'in ana gerekçesi: köprü + adaptasyon yalnız Python'da."""
    python_worker = (ROOT / "src" / "backend" / "worker.py").read_text(encoding="utf-8")
    assert "_auto_repay" in python_worker
    assert "choose_repayment" in python_worker
    assert "STRATEGY_ADAPTATION" in python_worker

    for marker in ("REPAY_DEBT", "choose_repayment", "STRATEGY_ADAPTATION", "PerfMetrics"):
        assert marker not in EDGE, f"TS tarafında {marker} beklenmiyordu (drift kanıtı)"


# ------------------------------------------------------- D1.4b: faiz tavanı paritesi


def _ts_compound(principal: float, initial: float, rate: float) -> float:
    """TS `tefeci-worker` satır 858-862'nin birebir kopyası."""
    max_principal = initial * 15
    return round(min(max_principal, principal * (1 + rate)), 4)


def test_compound_cap_matches_ts_worker():
    initial = 1000.0
    rate = 0.10
    debt = DebtRecord(
        debt_id="d1",
        trader_id="selo",
        principal=initial,
        interest_rate=rate,
        compounding_period_s=60,
        due_date_ms=10**13,  # vade yok → ceza çarpanı devreye girmesin
        initial_principal=initial,
        created_at_ms=0,
        last_compounded_ms=0,
    )
    assert MAX_COMPOUND_MULTIPLIER == 15.0

    ts_principal = initial
    for step in range(1, 30):
        debt.compound_if_due(now_ms=step * 60_000)
        ts_principal = _ts_compound(ts_principal, initial, rate)
        assert debt.principal == pytest.approx(ts_principal), f"adım {step}"


def test_compound_never_exceeds_fifteen_times_principal():
    debt = DebtRecord(
        debt_id="d2",
        trader_id="selo",
        principal=1_000.0,
        interest_rate=0.12,
        compounding_period_s=90,
        due_date_ms=10**13,
        initial_principal=1_000.0,
        created_at_ms=0,
        last_compounded_ms=0,
    )
    for step in range(1, 400):
        debt.compound_if_due(now_ms=step * 90_000)
        assert debt.principal <= 15_000.0 + 1e-6
    assert debt.principal == pytest.approx(15_000.0, rel=1e-6)


# --------------------------------------------- D1.2: TS oyun mantığı geçiş anahtarı


def test_edge_function_has_cutover_switch():
    """`RENDER_WORKER_URL` set edilirse TS oyun mantığı çalışmamalı."""
    assert "RENDER_WORKER_URL" in EDGE
    # Anahtar, oyun mantığını çalıştıran `runAutonomousTick` çağrısından ÖNCE olmalı;
    # aksi halde koruma işe yaramaz (motor yine döner).
    assert EDGE.index("RENDER_WORKER_URL") < EDGE.index("await runAutonomousTick(")
    assert "Oyun mantığı Python worker" in EDGE
    # Kapı açıkken istek 503 ile döner (sessiz no-op değil).
    assert "status: 503" in EDGE


def test_health_does_not_lie_when_switched_over():
    """D1.2b: geçişte /health Render'ın sağlığını yansıtmalı."""
    assert "/health" in EDGE
    gate = EDGE[EDGE.index("RENDER_WORKER_URL") : EDGE.index("RENDER_WORKER_URL") + 1600]
    assert "health" in gate
    assert "fetch(" in gate
