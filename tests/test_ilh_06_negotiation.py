"""T-ILH-06 — Sınırlı pazarlık (teklif → karşı teklif → anlaşma).

Kaynak: `ahmetbysoy/tefeci` → `tradingEngine.ts:800-880` + `NegotiationModal.tsx`.
Orada trader karakterine göre karşı teklif veriyordu:
  * tur ≥ 3 → kabul (pazarlık uzamaz)
  * `selo` pazarlık etmez (ilk turda kabul)
  * oran ≤ %15 → hemen kabul
  * karşı teklif: `oran = max(8, teklif − (3 + rand0..4))`, `vade = min(25, vade+5)`

TAO farkı (bilinçli): **rastgelelik yok**. Karşı teklif adımı, trader'ın kredi notu
(T-ILH-01), borç baskısı ve karakter katılığından türetilir → aynı girdi, aynı çıktı.

Yeni olay tipleri (onaylı): `LOAN_COUNTER_OFFER`, `LOAN_AGREED`. Oyuncu girişi
`NEGOTIATE_LOAN` komutu. Üçü de python-only: edge function talep etmez
(`PYTHON_ONLY_COMMANDS`), migration + `schema.sql` aynası güncellenir.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.negotiation import (
    ACCEPT_RATE,
    ACCEPT_VERDICT,
    COUNTER_VERDICT,
    MAX_ROUND,
    MAX_TERM_DAYS,
    MIN_RATE,
    counter_offer,
)

REPO = Path(__file__).resolve().parents[1]
WORKER_SRC = REPO / "src" / "backend" / "worker.py"
EDGE_TS = REPO / "supabase" / "functions" / "tefeci-worker" / "index.ts"
SCHEMA = REPO / "supabase" / "schema.sql"
MIGRATION = REPO / "supabase" / "migrations" / "20261204090000_tefeci_negotiation.sql"
#: Oyuncunun atabildiği komut (politikaya girer).
LOAN_COMMAND = "NEGOTIATE_LOAN"
#: Motorun yazdığı çıktı olayları (service-role; oyuncu atamaz).
LOAN_OUTPUT_EVENTS = ("LOAN_COUNTER_OFFER", "LOAN_AGREED")


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"--.*", "", text))


# --- kabul koşulları --------------------------------------------------------

def test_third_round_always_accepts():
    r = counter_offer(0.30, offer_term_days=10, round_no=MAX_ROUND)
    assert r.verdict == ACCEPT_VERDICT
    assert r.rate == pytest.approx(0.30)
    assert r.round_no == MAX_ROUND


def test_premium_rate_is_accepted_immediately():
    r = counter_offer(0.12, offer_term_days=10, round_no=1)
    assert r.verdict == ACCEPT_VERDICT
    assert r.rate == pytest.approx(0.12)
    assert "kabul" in r.speech.lower()


def test_no_bargain_trader_accepts_first_round():
    r = counter_offer(0.30, offer_term_days=10, round_no=1, no_bargain=True)
    assert r.verdict == ACCEPT_VERDICT


# --- karşı teklif -----------------------------------------------------------

def test_counter_offer_lowers_rate_and_extends_term():
    r = counter_offer(0.30, offer_term_days=10, round_no=1)
    assert r.verdict == COUNTER_VERDICT
    assert MIN_RATE <= r.rate < 0.30
    assert r.term_days > 10
    assert r.term_days <= MAX_TERM_DAYS


def test_counter_never_exceeds_offered_rate():
    for offered in (0.16, 0.22, 0.35, 0.49):
        r = counter_offer(offered, offer_term_days=10, round_no=1)
        if r.verdict == COUNTER_VERDICT:
            assert r.rate <= offered


def test_rate_floor_is_never_breached():
    # En tavizkâr karakter + kötü not + yüksek baskı: adım en büyük hâlinde bile taban korunur
    for offered in (0.16, 0.20, 0.25, 0.40):
        r = counter_offer(
            offered, 10, 1, credit_rating="D", debt_pressure_pct=90, stubbornness=0.0
        )
        assert r.rate >= MIN_RATE


def test_term_ceiling_is_respected():
    r = counter_offer(0.30, offer_term_days=MAX_TERM_DAYS, round_no=1)
    assert r.term_days <= MAX_TERM_DAYS


def test_bad_credit_and_high_pressure_soften_the_counter():
    """Kötü not + borç baskısı → trader daha çok taviz verir (adım büyür)."""
    strong = counter_offer(0.30, 10, 1, credit_rating="AAA", debt_pressure_pct=0)
    weak = counter_offer(0.30, 10, 1, credit_rating="D", debt_pressure_pct=80)
    assert weak.rate < strong.rate


def test_stubbornness_reduces_concession():
    soft = counter_offer(0.30, 10, 1, stubbornness=0.0)
    stiff = counter_offer(0.30, 10, 1, stubbornness=2.0)
    assert stiff.rate >= soft.rate


def test_deterministic_same_input_same_output():
    a = counter_offer(0.31, 12, 2, credit_rating="BB", debt_pressure_pct=40, stubbornness=1.2)
    b = counter_offer(0.31, 12, 2, credit_rating="BB", debt_pressure_pct=40, stubbornness=1.2)
    assert a == b


def test_speech_template_is_filled():
    r = counter_offer(0.30, 10, 1)
    assert "{" not in r.speech and "}" not in r.speech
    assert "%" in r.speech
    assert "30" in r.speech or "0.3" in r.speech


def test_accept_rate_constant_matches_game_rule():
    assert ACCEPT_RATE == 0.15
    assert MIN_RATE == 0.08


def test_no_randomness_in_module():
    src = (REPO / "src" / "backend" / "negotiation.py").read_text(encoding="utf-8")
    assert "random" not in src.lower()


# --- trader profilleri ------------------------------------------------------

def test_trader_profiles_expose_bargaining_traits():
    from src.backend.worker import TefeciWorker

    w = TefeciWorker(symbols=("btcusdt",))
    assert w.trader_map["selo"].no_bargain is True
    for tid, trader in w.trader_map.items():
        assert 0.0 <= trader.bargain_stubbornness <= 2.0, f"{tid} katılık aralık dışı"
        assert 0.0 <= trader.urgency <= 1.0, f"{tid} aciliyet aralık dışı"


# --- olay tipleri / sahiplik ------------------------------------------------

def test_migration_registers_negotiation_command():
    assert MIGRATION.exists(), "pazarlık migration'ı yok"
    sql = _flat(MIGRATION.read_text(encoding="utf-8"))
    assert f"'{LOAN_COMMAND}'" in sql, "migration pazarlık komutunu tanımıyor"
    # Çıktı olayları oyuncu tarafından ATILAMAZ → insert politikasında olmamalı
    for output in LOAN_OUTPUT_EVENTS:
        assert f"'{output}'" not in sql, f"{output} oyuncuya açılmamalı"
    assert "to authenticated" in sql
    assert not re.search(r"to anon", sql), "anon rolüne insert yolu açılmamalı"


def test_schema_mirrors_the_negotiation_command():
    sql = _flat(SCHEMA.read_text(encoding="utf-8"))
    assert f"'{LOAN_COMMAND}'" in sql, "schema.sql pazarlık komutunu taşımıyor"


def test_edge_function_leaves_new_events_to_python():
    edge = EDGE_TS.read_text(encoding="utf-8")
    block = edge.split("PYTHON_ONLY_COMMANDS", 1)[1].split("]);", 1)[0]
    for event in (LOAN_COMMAND, *LOAN_OUTPUT_EVENTS):
        assert f'"{event}"' in block, f"edge {event} tipini python'a bırakmıyor"


# --- worker akışı -----------------------------------------------------------

def test_worker_handles_negotiation_command():
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert "NEGOTIATE_LOAN" in flat, "worker pazarlık komutunu tanımıyor"
    assert "counter_offer(" in flat, "karşı teklif hesabı bağlı değil"
    assert "LOAN_COUNTER_OFFER" in flat and "LOAN_AGREED" in flat, "olaylar yazılmıyor"


class _RecordingSync:
    """Ağ yok: olayları belleğe yazan sahte senkron katmanı."""

    connected = False

    def __init__(self) -> None:
        self.events = []

    async def insert_event(self, type_, trader_id, message, payload=None):
        self.events.append({"type": type_, "trader_id": trader_id, "message": message, "payload": payload or {}})

    async def upsert_table(self, table, payload):
        return None

    async def fetch_all(self, table, limit=200):
        return []

    async def load_tefeci_ledger(self, user_id=None):
        return None

    async def save_tefeci_ledger(self, fields, user_id=None):
        return None

    async def mark_event_processed(self, ev_id):
        return None

    async def close(self):
        return None

    def types(self):
        return [e["type"] for e in self.events]


async def _worker_with_sync():
    from src.backend.ledger import DebtLedger
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    sync = _RecordingSync()
    worker.ledger = DebtLedger(sync=sync)
    return worker, sync


@pytest.mark.asyncio
async def test_round_one_produces_counter_offer_event():
    worker, sync = await _worker_with_sync()
    await worker._process_command(
        {
            "id": 1,
            "type": "NEGOTIATE_LOAN",
            "trader_id": "kemal",
            "payload": {"trader_id": "kemal", "principal": 1000.0, "rate": 0.30, "term_days": 10},
        }
    )
    assert "LOAN_COUNTER_OFFER" in sync.types(), "karşı teklif olayı yazılmadı"
    offer = next(e for e in sync.events if e["type"] == "LOAN_COUNTER_OFFER")
    assert offer["payload"]["counter_rate"] < 0.30
    assert offer["payload"]["counter_term_days"] > 10
    assert "{" not in offer["payload"]["speech"]
    assert worker.last_signals["kemal"].startswith("Pazarlık:")


@pytest.mark.asyncio
async def test_third_round_settles_the_loan():
    from src.backend.exchange_sim import TAKER_FEE_RATE  # noqa: F401  (modül yolu kontrolü)
    worker, sync = await _worker_with_sync()
    worker.balances["kemal"] = 1000.0
    await worker._process_command(
        {
            "id": 2,
            "type": "NEGOTIATE_LOAN",
            "trader_id": "kemal",
            "payload": {
                "trader_id": "kemal",
                "principal": 1000.0,
                "rate": 0.28,
                "term_days": 10,
                "round_no": MAX_ROUND,
            },
        }
    )
    assert "LOAN_AGREED" in sync.types(), "anlaşma olayı yazılmadı"
    agreed = next(e for e in sync.events if e["type"] == "LOAN_AGREED")
    assert agreed["payload"]["rate"] == pytest.approx(0.28)
    assert agreed["payload"]["debt_id"]
    assert len(worker.ledger.debts) == 1
    assert worker.balances["kemal"] > 1000.0, "anlaşma sonrası kasa artmalı"


@pytest.mark.asyncio
async def test_selo_accepts_first_offer_without_counter():
    worker, sync = await _worker_with_sync()
    worker.balances["selo"] = 1000.0
    await worker._process_command(
        {
            "id": 3,
            "type": "NEGOTIATE_LOAN",
            "trader_id": "selo",
            "payload": {"trader_id": "selo", "principal": 500.0, "rate": 0.40, "term_days": 5},
        }
    )
    assert "LOAN_COUNTER_OFFER" not in sync.types()
    assert "LOAN_AGREED" in sync.types()
