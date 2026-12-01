"""Faz A denetimi — baskı hesabı gerçek özkaynakla mı ölçülüyor?

Raporun bulgusu: `_auto_repay` baskıyı yalnız **serbest bakiye** ile ölçüyordu.
Trader'ın başka sembollerde açık pozisyonu varsa kilitli marj bakiyede görünmez →
`debt_to_equity` şişer → `pressure_pct` 60'ı gereğinden sık geçer → agresif mod
yanlış tetiklenir.

Düzeltme iki kavramı ayırır:
  * baskı → gerçek özkaynak (serbest + kilitli marj + unrealized)
  * ödeme tavanı → serbest bakiye (kilitli marjla borç ödenemez)
"""

import pytest

from src.backend.feed import BookTickerEvent
from src.backend.ledger import DebtLedger, SupabaseSync
from src.backend.traders import TradeSignal
from src.backend.worker import TefeciWorker


def _worker() -> TefeciWorker:
    worker = TefeciWorker(symbols=("btcusdt", "ethusdt", "solusdt"))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    for symbol, bid in (("BTCUSDT", 100.0), ("ETHUSDT", 50.0)):
        worker.feed.latest_book[symbol] = BookTickerEvent(
            symbol=symbol,
            bid_price=bid,
            ask_price=bid + 0.1,
            bid_qty=1000.0,
            ask_qty=1000.0,
            event_time_ms=1,
        )
    return worker


def _signal(symbol: str, margin_fraction: float = 0.35) -> TradeSignal:
    return TradeSignal(
        trader_id="selo",
        symbol=symbol,
        side="LONG",
        leverage=5,
        margin_fraction=margin_fraction,
        stop_loss=None,
        take_profit=None,
        reason="equity testi",
        signal_snapshot={},
    )


@pytest.mark.asyncio
async def test_trader_equity_includes_locked_margin():
    worker = _worker()
    free_before = worker.balances["selo"]

    pos = await worker.execute_order(_signal("BTCUSDT"))
    assert pos is not None

    free_after = worker.balances["selo"]
    assert free_after < free_before  # marj bakiyeden düştü
    equity = worker._trader_equity("selo")
    # Kilitli marj özkaynaktan kaybolmaz: equity ≈ eski bakiye (fee/unrealized farkı)
    assert equity > free_after
    assert equity == pytest.approx(free_after + pos.isolated_margin + pos.unrealized_pnl(100.05), abs=0.01)


@pytest.mark.asyncio
async def test_pressure_uses_equity_not_free_balance():
    worker = _worker()
    await worker.ledger.issue_debt(
        trader_id="selo",
        principal=900.0,
        interest_rate=0.10,
        compounding_period_s=60,
        duration_s=600,
    )
    # Serbest bakiyeyi düşürmek için iki pozisyon aç (kilitli marj artar).
    assert await worker.execute_order(_signal("BTCUSDT")) is not None
    assert await worker.execute_order(_signal("ETHUSDT")) is not None

    pressure = await worker._refresh_trader_pressure("selo")
    free_only = worker.balances["selo"]
    equity = worker._trader_equity("selo")
    assert equity > free_only

    # Aynı borç için baskı, serbest bakiyeyle hesaplandığından DAHA DÜŞÜK olmalı.
    from src.backend.tur2_engine import compute_debt_endurance

    debt = worker._active_debt("selo")
    assert debt is not None
    with_equity = compute_debt_endurance(
        principal=debt.principal,
        total_repaid=debt.total_repaid,
        interest_rate=debt.interest_rate,
        compounding_period_s=debt.compounding_period_s,
        created_at_ms=debt.created_at_ms,
        due_date_ms=debt.due_date_ms,
        now_ms=int(__import__("time").time() * 1000),
        trader_equity=equity,
        enforcer_count=debt.enforcer_count,
        status=debt.status,
    )
    with_free = compute_debt_endurance(
        principal=debt.principal,
        total_repaid=debt.total_repaid,
        interest_rate=debt.interest_rate,
        compounding_period_s=debt.compounding_period_s,
        created_at_ms=debt.created_at_ms,
        due_date_ms=debt.due_date_ms,
        now_ms=int(__import__("time").time() * 1000),
        trader_equity=free_only,
        enforcer_count=debt.enforcer_count,
        status=debt.status,
    )
    assert with_equity.pressure_pct <= with_free.pressure_pct
    assert pressure == int(with_equity.pressure_pct)


@pytest.mark.asyncio
async def test_repayment_cap_still_uses_free_balance():
    """Kilitli marj borç ödemek için kullanılamaz — ödeme tavanı serbest bakiye."""
    from src.backend.repayment import compute_repayment_amount

    worker = _worker()
    await worker.ledger.issue_debt(
        trader_id="selo",
        principal=500.0,
        interest_rate=0.10,
        compounding_period_s=60,
        duration_s=600,
    )
    assert await worker.execute_order(_signal("BTCUSDT", margin_fraction=0.45)) is not None
    free = worker.balances["selo"]
    amount = compute_repayment_amount(
        net_pnl=10_000.0, share=0.8, owed=500.0, available_balance=free
    )
    assert amount <= free + 1e-9
    assert amount < worker._trader_equity("selo")
