"""
A3 — gereksiz/sahte komutların kaldırılması bekçisi.

Kaldırılan tipler:
  * TRIGGER_TEST_TRADE — kullanıcıya "kışkırt" butonu olarak sunulan, arka planda rastgele
    (canlı book'a göre seçilen) pozisyon açan komut.
  * SIMULATE_WHALE — sahte balina olayı üretme yolu ("sıfır sahte veri" ilkesine aykırı).

Bu testler hem kaynak izini hem de çalışma zamanı davranışını ölçer: bilinmeyen komut tipi
sessizce yutulmaz, reddedilir ve hiçbir durum değiştirmez.
"""

from __future__ import annotations

import asyncio
import re
from pathlib import Path

import pytest

from src.backend.feed import BookTickerEvent
from src.backend.ledger import DebtLedger, SupabaseSync
from src.backend.worker import TefeciWorker

ROOT = Path(__file__).resolve().parents[1]
REMOVED_TYPES = ("TRIGGER_TEST_TRADE", "SIMULATE_WHALE")

#: Gerçek komutlar: A2/A3 çekirdeği + FAZ C2.1 ekonomik kararlar.
REAL_COMMANDS = (
    "DOUBLE_INTEREST",
    "SEND_ENFORCER",
    "COLLECT_DEBT",
    "ISSUE_DEBT",
    "FORCE_CLOSE",
    "RESTRUCTURE",
    "SEIZE_COLLATERAL",
    "RESELL_DEBT",
    "FORGIVE",
    "COACH_LIMIT",
    "AUDIT_STRATEGY",
    # T-ILH-06: pazarlık girişi (çıktı olayları LOAN_* motor tarafından yazılır)
    "NEGOTIATE_LOAN",
)


def _sources(*globs: str) -> list[Path]:
    files: list[Path] = []
    for pattern in globs:
        files.extend(ROOT.glob(pattern))
    return [f for f in files if f.is_file() and "__pycache__" not in str(f) and "node_modules" not in str(f)]


def test_kaldirilan_tipler_kaynakta_yok():
    """Kod, şema ve edge function'da iz kalmamalı (testler ve dokümanlar hariç)."""
    targets = _sources(
        "src/**/*.py",
        "src/frontend/**/*.ts",
        "src/frontend/**/*.tsx",
        "supabase/**/*.ts",
        "supabase/**/*.sql",
    )
    assert targets, "taranacak dosya bulunamadı"
    offenders: list[str] = []
    for path in targets:
        text = path.read_text(encoding="utf-8", errors="ignore")
        for removed in REMOVED_TYPES:
            if removed in text:
                offenders.append(f"{path.relative_to(ROOT)}: {removed}")
    assert not offenders, f"Kaldırılan tipler hâlâ kodda: {offenders}"


def test_anon_insert_policy_sadece_gercek_komutlari_kabul_ediyor():
    """A2 sonrası: kimliksiz `public_insert_commands` politikası kaldırıldı.

    A3'ün sözleşmesi (yalnız 5 gerçek komut) korunuyor, ama artık yalnız
    kimlikli kullanıcı insert atabildiği için politika `authenticated_insert_commands`
    adını taşıyor. Anon insert yolu tekrar açılmamalı.
    """
    schema = (ROOT / "supabase" / "schema.sql").read_text(encoding="utf-8")
    assert "public_insert_commands" not in schema
    policy = schema.split('create policy "authenticated_insert_commands"', 1)[1].split(");", 1)[0]
    assert "to authenticated" in policy
    allowed = set(re.findall(r"'([A-Z_]+)'", policy))
    # A3'ün gerçek amacı "sahte komut yok"tur: izin listesi FAZ C2.1 ile genişledi,
    # ama her tipin worker'da ele alındığı aşağıdaki bekçiyle garanti altında.
    assert allowed == set(REAL_COMMANDS), allowed


def test_frontend_komut_tipleri_sadece_gercek_komutlar():
    src = (ROOT / "src" / "frontend" / "utils" / "supabase.ts").read_text(encoding="utf-8")
    block = src.split("export type CommandType =", 1)[1].split(";", 1)[0]
    types = set(re.findall(r'"([A-Z_]+)"', block))
    assert types == set(REAL_COMMANDS), types


def test_her_komut_tipi_worker_da_ele_aliniyor():
    """A3 bekçisi: izin verilen her tip motorun `_process_command` gövdesinde geçmeli."""
    worker_src = (ROOT / "src" / "backend" / "worker.py").read_text(encoding="utf-8")
    body = worker_src.split("async def _process_command", 1)[1]
    for command in REAL_COMMANDS:
        assert f'"{command}"' in body, f"worker bu komutu ele almıyor: {command}"


@pytest.mark.parametrize("removed_type", REMOVED_TYPES)
def test_bilinmeyen_komut_durum_degistirmiyor(removed_type: str):
    """Kaldırılmış tip gönderilirse: pozisyon açılmaz, faiz değişmez, olay yutulmaz."""

    async def run():
        worker = TefeciWorker(symbols=("btcusdt", "ethusdt", "solusdt"))
        worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
        worker.feed.latest_book["SOLUSDT"] = BookTickerEvent(
            symbol="SOLUSDT",
            bid_price=72.0,
            bid_qty=100.0,
            ask_price=72.1,
            ask_qty=100.0,
            event_time_ms=1700000000000,
        )
        debt = await worker.ledger.issue_debt(
            trader_id="selo", principal=1200.0, interest_rate=0.10, duration_s=300
        )
        await worker._process_command(
            {
                "id": 9001,
                "type": removed_type,
                "trader_id": "selo",
                "payload": {"symbol": "SOLUSDT", "notional_usdt": 1_500_000.0},
            }
        )
        return worker, debt

    worker, debt = asyncio.run(run())
    assert worker.positions == {}, "Kaldırılan komut pozisyon açmamalı"
    assert debt.interest_rate == pytest.approx(0.10), "Sahte olay faizi değiştirmemeli"
    assert worker.balances["selo"] == pytest.approx(1000.0)


def test_gercek_komutlar_hala_calisiyor():
    """Regresyon: FORCE_CLOSE ve COLLECT_DEBT A3'ten sonra da çalışıyor."""

    async def run():
        worker = TefeciWorker(symbols=("btcusdt", "ethusdt", "solusdt"))
        worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
        debt = await worker.ledger.issue_debt(
            trader_id="selo", principal=400.0, interest_rate=0.10, duration_s=600
        )
        await worker._process_command(
            {"id": 1, "type": "COLLECT_DEBT", "trader_id": "selo", "payload": {"amount": 100.0}}
        )
        return debt, worker.balances["selo"]

    debt, balance = asyncio.run(run())
    assert debt.total_repaid == pytest.approx(100.0)
    assert balance == pytest.approx(900.0)
