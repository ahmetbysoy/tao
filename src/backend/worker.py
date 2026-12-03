"""Production 24/7 asyncio worker for TEFECİ Faz 2 trading & debt engine.

Features:
  - Supervisor-pattern concurrent trader evaluation via asyncio.TaskGroup
  - Real Binance Futures WSS feed (BTCUSDT, ETHUSDT, SOLUSDT) + Open Interest REST polling
  - Real VWAP slippage, 0.04% taker fee, exact isolated liquidation on markPrice
  - Full Supabase PostgreSQL Realtime sync for traders, debts, positions, events & equity_snapshots
  - Interactive command consumer for UI dark-pattern actions (DOUBLE_INTEREST, SEND_ENFORCER,
    COLLECT_DEBT, ISSUE_DEBT, FORCE_CLOSE)
  - UptimeRobot /health endpoint (200 OK iff >= 10 WSS messages in last 60s)
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import signal
import time
import uuid
from collections import deque
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Tuple

from aiohttp import web

from src.backend.exchange_sim import (
    TAKER_FEE_RATE,
    Position,
    calculate_isolated_liquidation_price,
    calculate_vwap_fill_price,
)
from src.backend.regime import MIN_SAMPLES as REGIME_MIN_SAMPLES, detect_regime
#: C2.1 RESELL_DEBT — alacağın iskontolu devir oranı (nakit girişi).
RESELL_DISCOUNT = 0.80
#: C2.1 COACH_LIMIT — tavanın max_lev'e oranı.
COACH_CEILING_PCT = 0.80

from src.backend.tefeci_economy import (
    quoted_rate,
    TefeciState,
    apply_command,
    command_cost_hint,
    compute_roe,
    parse_state,
    restructure_terms,
)
from src.backend.repayment import choose_repayment, compute_repayment_amount
from src.backend.tur2_engine import compute_debt_endurance
from src.backend.feed import (
    AggTradeEvent,
    BinanceFuturesFeed,
    BinanceRestClient,
    BookTickerEvent,
    ForceOrderEvent,
    MarkPriceEvent,
    MarketEvent,
)
from src.backend.confidence import score_signal
from src.backend.credit import consecutive_losses, describe_credit, evaluate_credit
from src.backend.exit_ladder import (
    TIME_STOP_MS,
    plan_exit,
)
from src.backend.flow import FlowTracker
from src.backend.bars import BarAggregator, atr_from_bars, regime_from_bars
from src.backend.health import allows_trading, stale_streams, trader_requires
from src.backend.signal_guard import validate_signal
from src.backend.ledger import DebtLedger, DebtRecord
from src.backend.negotiation import counter_offer
from src.backend.risk_memory import RiskMemory
from src.backend.logexport import (
    classify_exit,
    diagnose,
    mfe_mae,
    r_multiple_for_trade,
)
from src.backend.traders import BaseTrader, TradeSignal
from src.backend.traders.perf import TradeRecord
from src.backend.traders.kemal import TahtaKemal
from src.backend.traders.mehmet import FitilciMehmet
from src.backend.traders.nuri import FonlamaNuri
from src.backend.traders.selo import SeloRoket
from src.backend.traders.sevil import MadamSevil

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("tefeci.worker")


def _load_dotenv() -> None:
    """Load key=value pairs from project .env if not already set in environment."""
    candidates = [
        Path.cwd() / ".env",
        Path(__file__).resolve().parents[2] / ".env",
    ]
    for env_path in candidates:
        if not env_path.is_file():
            continue
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
        break


WHALE_LIQ_THRESHOLD_USDT = 1_000_000.0
WHALE_COOLDOWN_S = 15.0


def determine_orderbook_side(symbol: str, feed: BinanceFuturesFeed) -> tuple[str, float]:
    """Deterministically choose LONG/SHORT from live Binance orderbook imbalance (OBI).

    Uses top-of-book depth volume when available, falling back to bookTicker bid_qty vs ask_qty.
    Returns (side, imbalance) where imbalance is in [-1.0, +1.0]. Never uses randomness.
    """
    depth = feed.latest_depth.get(symbol)
    bid_vol = sum(qty for _, qty in depth.bids[:5]) if depth and depth.bids else 0.0
    ask_vol = sum(qty for _, qty in depth.asks[:5]) if depth and depth.asks else 0.0

    if bid_vol <= 0.0 and ask_vol <= 0.0:
        book = feed.latest_book.get(symbol)
        if book is not None:
            bid_vol = max(0.0, book.bid_qty)
            ask_vol = max(0.0, book.ask_qty)

    total = bid_vol + ask_vol
    imbalance = ((bid_vol - ask_vol) / total) if total > 0.0 else 0.0
    side = "LONG" if imbalance >= 0.0 else "SHORT"
    return side, round(imbalance, 4)


INITIAL_DEBT_PROFILES: Dict[str, Dict[str, Any]] = {
    "selo": {"principal": 1200.0, "rate": 0.12, "period_s": 90, "duration_s": 210},
    "mehmet": {"principal": 1000.0, "rate": 0.10, "period_s": 120, "duration_s": 330},
    "kemal": {"principal": 1500.0, "rate": 0.08, "period_s": 150, "duration_s": 540},
    "nuri": {"principal": 1000.0, "rate": 0.07, "period_s": 180, "duration_s": 780},
    "sevil": {"principal": 2000.0, "rate": 0.06, "period_s": 240, "duration_s": 1140},
}


class TefeciWorker:
    def __init__(
        self,
        symbols: tuple[str, ...] = ("btcusdt", "ethusdt", "solusdt"),
        health_port: int = int(os.getenv("PORT", "8080")),
    ) -> None:
        self.symbols = symbols
        self.health_port = health_port
        # D1: canlı motor kilidi. Boşsa (yerel geliştirme) kilit kullanılmaz.
        # GitHub Actions'ta TAO_ENGINE_OWNER=python-ci verilir → edge function
        # oyun mantığını bırakır, iki motor asla aynı anda yazmaz.
        self.engine_owner = os.getenv("TAO_ENGINE_OWNER", "").strip() or None
        self._lease_task: Optional[asyncio.Task] = None
        self.feed = BinanceFuturesFeed(symbols=symbols)
        self.rest = BinanceRestClient()
        self.ledger = DebtLedger()
        # FAZ C1/C3: tefeci ekonomisi — ev defteri + oyuncu bazlı defterler.
        # `self.tefeci_state` ev defterinin (user_id IS NULL) aynasıdır; kişisel
        # defterler `self.tefeci_cache` içinde user_id → TefeciState olarak tutulur.
        self.tefeci_state: TefeciState = TefeciState()
        self.tefeci_cache: Dict[str, TefeciState] = {}

        self.traders: List[BaseTrader] = [
            FitilciMehmet(),
            TahtaKemal(),
            FonlamaNuri(),
            SeloRoket(),
            MadamSevil(),
        ]
        # T-ILH-02: kayıp serisi + sembol cooldown hafızası
        self.risk_memory = RiskMemory()
        #: (trader, sembol) → bildirimi düşülmüş cooldown penceresinin bitişi.
        #: Aynı pencere için tekrar olay yazmıyoruz (canlıda 40 dk'da 925 olay olmuştu).
        self._risk_cooldown_notified: Dict[Tuple[str, str], int] = {}
        #: T0.4: aynı (trader, sembol) için 60 sn'de tek SIGNAL_INVALID olayı.
        self._signal_invalid_notified: Dict[Tuple[str, str, str], int] = {}
        # T-ILH-04: tek akış izleyici, tüm trader'lar paylaşır (kopya yok)
        self.flow = FlowTracker()
        for t in self.traders:
            t.flow = self.flow
        self.trader_map: Dict[str, BaseTrader] = {t.trader_id: t for t in self.traders}
        self.trader_queues: Dict[str, asyncio.Queue[MarketEvent]] = {
            t.trader_id: asyncio.Queue(maxsize=2048) for t in self.traders
        }

        self.balances: Dict[str, float] = {t.trader_id: 1000.0 for t in self.traders}
        self.initial_balances: Dict[str, float] = {t.trader_id: 1000.0 for t in self.traders}
        self.realized_pnl: Dict[str, float] = {t.trader_id: 0.0 for t in self.traders}
        self.win_counts: Dict[str, int] = {t.trader_id: 0 for t in self.traders}
        self.loss_counts: Dict[str, int] = {t.trader_id: 0 for t in self.traders}
        self.liq_counts: Dict[str, int] = {t.trader_id: 0 for t in self.traders}
        self.last_signals: Dict[str, str] = {t.trader_id: "Piyasa taranıyor..." for t in self.traders}
        self.seized_liquidation_spoils: float = 0.0

        self.positions: Dict[str, Position] = {}
        self.msg_timestamps: Deque[float] = deque(maxlen=5000)
        self._last_whale_ts: Dict[str, float] = {}
        # B4/B5: rejim algılama + adaptasyon pencereleri
        self.current_regime: str = "RANGE"
        self._price_window: Dict[str, Deque[Tuple[int, float]]] = {}
        # T0.5: zaman tabanlı barlar (tick penceresi ATR için yetersizdi — F5).
        self.bars_1m: Dict[str, BarAggregator] = {}
        self.bars_1s: Dict[str, BarAggregator] = {}
        #: Bar tabanlı rejim önerisi (davranışı değiştirmez; B-4 kararı bekliyor).
        self.regime_vote: Dict[str, Any] = {}
        self._forceorder_ts: Deque[int] = deque(maxlen=400)
        self._last_regime_ms: int = 0
        self._stop_event = asyncio.Event()
        self._snapshot_tick = 0

        self.feed.on_event(self._on_market_event)

    def _trader_to_db_row(self, trader: BaseTrader) -> Dict[str, Any]:
        tid = trader.trader_id
        effective_lev = (
            max(2, trader.base_leverage // 2)
            if trader.fear_trades_remaining > 0
            else trader.capped_leverage(trader.base_leverage)
        )
        return {
            "id": tid,
            "nickname": trader.nickname,
            "archetype": trader.archetype,
            "balance": round(self.balances.get(tid, 0.0), 4),
            "initial_balance": round(self.initial_balances.get(tid, 1000.0), 4),
            "realized_pnl": round(self.realized_pnl.get(tid, 0.0), 4),
            "mood": trader.mood,
            "fear_trades_remaining": int(trader.fear_trades_remaining),
            "max_leverage": int(effective_lev),
            "win_count": int(self.win_counts.get(tid, 0)),
            "loss_count": int(self.loss_counts.get(tid, 0)),
            "liquidation_count": int(self.liq_counts.get(tid, 0)),
            "last_signal": self.last_signals.get(tid, ""),
        }

    @staticmethod
    def _position_to_db_row(
        pos: Position,
        *,
        status: str = "open",
        exit_price: Optional[float] = None,
        pnl: float = 0.0,
        log_reason: str = "",
        closed_at_ms: Optional[int] = None,
    ) -> Dict[str, Any]:
        return {
            "id": pos.position_id,
            "trader_id": pos.trader_id,
            "symbol": pos.symbol,
            "side": pos.side,
            "leverage": int(pos.leverage),
            "entry_price": round(pos.entry_price, 6),
            "exit_price": round(exit_price, 6) if exit_price is not None else None,
            "qty": round(pos.qty, 8),
            "isolated_margin": round(pos.isolated_margin, 4),
            "liquidation_price": round(pos.liquidation_price, 6),
            "stop_loss": round(pos.stop_loss, 6) if pos.stop_loss is not None else None,
            "take_profit": round(pos.take_profit, 6) if pos.take_profit is not None else None,
            "entry_fee": round(pos.entry_fee, 4),
            "funding_paid": round(pos.funding_paid, 4),
            "pnl": round(pnl, 4),
            "status": status,
            "reason_entry": pos.reason_entry,
            "log_reason": log_reason,
            "mood": pos.mood,
            "opened_at_ms": int(pos.opened_at_ms),
            "closed_at_ms": int(closed_at_ms) if closed_at_ms is not None else None,
        }

    async def _sync_trader(self, trader_id: str) -> None:
        trader = self.trader_map.get(trader_id)
        if trader is None:
            return
        await self.ledger.sync.upsert_table("traders", self._trader_to_db_row(trader))

    async def _on_market_event(self, event: MarketEvent) -> None:
        now = time.monotonic()
        # T-ILH-04: akış (CVD / likidasyon) trader'lara dağıtımdan ÖNCE kaydedilir
        if isinstance(event, AggTradeEvent):
            self.flow.record_trade(
                event.symbol, event.trade_time_ms, event.quote_qty, event.is_buyer_maker
            )
        elif isinstance(event, ForceOrderEvent):
            self.flow.record_liquidation(
                event.symbol, event.trade_time_ms, event.notional_usdt, event.side
            )
        self.msg_timestamps.append(now)
        self._track_regime(event)

        # Fan-out to trader queues without blocking the feed
        for q in self.trader_queues.values():
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            q.put_nowait(event)

        # Check markPrice liquidations
        if isinstance(event, MarkPriceEvent):
            for pos in list(self.positions.values()):
                if pos.symbol == event.symbol and pos.is_liquidated(event.mark_price):
                    await self._handle_liquidation(pos, event.mark_price)

        # Faz 3 Dark Pattern: Whale Alert Manipulation on $1M+ Binance forceOrder
        elif isinstance(event, ForceOrderEvent):
            if event.notional_usdt >= WHALE_LIQ_THRESHOLD_USDT:
                await self._handle_whale_liquidation(event)

        # Check SL/TP on bookTicker
        elif isinstance(event, BookTickerEvent):
            mid = (event.bid_price + event.ask_price) / 2.0
            for pos in list(self.positions.values()):
                if pos.symbol != event.symbol:
                    continue
                if pos.stop_loss is not None:
                    hit_sl = (pos.side == "LONG" and mid <= pos.stop_loss) or (
                        pos.side == "SHORT" and mid >= pos.stop_loss
                    )
                    if hit_sl:
                        await self._close_position(pos, mid, "Stop-Loss tetiklendi")
                        continue
                if pos.take_profit is not None:
                    hit_tp = (pos.side == "LONG" and mid >= pos.take_profit) or (
                        pos.side == "SHORT" and mid <= pos.take_profit
                    )
                    if hit_tp:
                        await self._close_position(pos, mid, "Take-Profit alındı")
                        continue
                # T-ILH-05: R-kademeli çıkış merdiveni (başabaş → ATR takibi → zaman stopu)
                await self._manage_position(pos, mid)

    async def _manage_position(self, pos: Position, price: float) -> None:
        """T-ILH-05: pozisyonu çıkış merdivenine göre yönetir.

        Karar `exit_ladder.plan_exit()` içinde (saf); burada yalnız uygulanır.
        ATR, rejim için zaten tutulan fiyat penceresinden türetilir — ek veri
        kaynağı yok, ekstra ağ çağrısı yok.
        """
        # T-ILH-07: MFE/MAE için uç fiyatları biriktir
        if pos.best_price <= 0:
            pos.best_price = pos.entry_price
            pos.worst_price = pos.entry_price
        pos.best_price = max(pos.best_price, price)
        pos.worst_price = min(pos.worst_price, price)

        atr = self._atr_for(pos.symbol)
        hold_ms = int(time.time() * 1000) - int(pos.opened_at_ms or 0)

        plan = plan_exit(pos.side, pos.entry_price, pos.stop_loss, price, atr, hold_ms)

        if plan.action == "exit":
            await self._close_position(pos, price, plan.reason.capitalize())
            return
        if plan.action == "move_stop" and plan.stop_loss is not None:
            previous = pos.stop_loss
            pos.stop_loss = plan.stop_loss
            logger.info(
                "[EXIT-LADDER] %s %s stop %.4f → %.4f (%s)",
                pos.trader_id,
                pos.symbol,
                previous if previous is not None else 0.0,
                pos.stop_loss,
                plan.reason,
            )
            await self.ledger.sync.upsert_table(
                "positions", self._position_to_db_row(pos, status="open")
            )

    def _atr_for(self, symbol: str) -> float:
        """ATR — **1 dakikalık kapanmış barlardan** (T0.5).

        Yeterli bar yoksa 0.0 döner: çıkış merdiveni `hold` der. Tick penceresinden
        ATR üretmek (eski davranış) gerçek ATR'nin ~1/100'ünü veriyordu (F5).
        """
        agg = self.bars_1m.get(symbol)
        if agg is not None:
            atr = atr_from_bars(agg.closed_bars)
            if atr > 0:
                return atr
        return 0.0

    def _update_regime_vote(self) -> None:
        """Bar tabanlı rejim önerisini tazele (yalnız raporlama; davranış değişmez)."""
        votes = []
        for symbol, agg in self.bars_1m.items():
            vote = regime_from_bars(agg.closed_bars)
            if vote.regime != "UNKNOWN":
                votes.append((symbol, vote))
        if not votes:
            return
        severity = {"STORM": 3, "TREND": 2, "RANGE": 1}
        symbol, vote = max(votes, key=lambda item: severity.get(item[1].regime, 0))
        self.regime_vote = {"symbol": symbol, **vote.as_dict(), "tick_regime": self.current_regime}

    # ------------------------------------------------------------------
    # B4: piyasa rejimi (gerçek fiyat penceresinden, deterministik)
    # ------------------------------------------------------------------
    def _track_regime(self, event: MarketEvent) -> None:
        """BookTicker/ForceOrder olaylarını pencerelere işler ve rejimi günceller."""
        now_ms = int(time.time() * 1000)

        if isinstance(event, BookTickerEvent):
            mid = (event.bid_price + event.ask_price) / 2.0
            if mid <= 0:
                return
            # T0.5: 1 sn ve 1 dk barlar (ATR + rejim bunlardan okunur)
            self.bars_1s.setdefault(event.symbol, BarAggregator(interval_ms=1_000)).add_price(
                mid, now_ms
            )
            self.bars_1m.setdefault(event.symbol, BarAggregator(interval_ms=60_000)).add_price(
                mid, now_ms
            )
            window = self._price_window.get(event.symbol)
            if window is None:
                window = deque(maxlen=120)
                self._price_window[event.symbol] = window
            window.append((now_ms, mid))
        elif isinstance(event, ForceOrderEvent):
            self._forceorder_ts.append(now_ms)
        else:
            return

        # En fazla 5 saniyede bir yeniden hesapla (CPU dostu, deterministik pencere).
        if now_ms - self._last_regime_ms < 5_000:
            return

        cutoff = now_ms - 60_000
        forceorders = sum(1 for ts in self._forceorder_ts if ts >= cutoff)
        regimes: list[str] = []
        for window in self._price_window.values():
            closes = [px for ts, px in window if ts >= cutoff]
            if len(closes) >= REGIME_MIN_SAMPLES:
                regimes.append(detect_regime(closes, forceorders))

        if regimes:
            # En şiddetli rejim kazanır: STORM > TREND > RANGE
            for candidate in ("STORM", "TREND", "RANGE"):
                if candidate in regimes:
                    self.current_regime = candidate
                    break
        self._update_regime_vote()
        self._last_regime_ms = now_ms

    async def execute_order(self, signal: TradeSignal) -> Optional[Position]:
        # T-ILH-08: bayat/bağlantısız veride emir açılmaz (sessiz hata yerine açık ret)
        health = self.feed.health()
        requires = trader_requires(signal.trader_id)
        if not allows_trading(health, requires):
            stale = stale_streams(health, requires)
            logger.warning(
                "[FEED-GUARD] %s sinyali reddedildi — veri %s (yaş=%sms) bayat akış=%s",
                signal.trader_id,
                health.status,
                health.last_msg_age_ms,
                ",".join(stale) or "-",
            )
            return None

        # T-ILH-02: rövanş yasağı — kayıptan sonra 60 sn aynı sembolde işlem yok
        now_ms = int(time.time() * 1000)
        if self.risk_memory.is_on_cooldown(signal.trader_id, signal.symbol, now_ms):
            snapshot = self.risk_memory.snapshot(signal.trader_id, signal.symbol, now_ms)
            logger.info(
                "[RISK-COOLDOWN] %s %s sinyali reddedildi — cooldown %ss kaldı (mod %s)",
                signal.trader_id,
                signal.symbol,
                round(snapshot["cooldown_ms_left"] / 1000, 1),
                snapshot["mode"],
            )
            # Olay SPAM koruması: bir cooldown penceresi için tek bildirim.
            key = (signal.trader_id, signal.symbol)
            window_end = self.risk_memory.cooldown_until(signal.trader_id, signal.symbol)
            if self._risk_cooldown_notified.get(key, 0) < window_end:
                self._risk_cooldown_notified[key] = window_end
                await self.ledger.sync.insert_event(
                    "RISK_COOLDOWN",
                    signal.trader_id,
                    f"{self._nickname(signal.trader_id)} rövanş yasağında: "
                    f"{signal.symbol} için {round(snapshot['cooldown_ms_left'] / 1000)} sn bekliyor.",
                    payload={"symbol": signal.symbol, **snapshot},
                )
            else:
                logger.debug(
                    "[RISK-COOLDOWN] %s %s tekrar reddedildi (pencere zaten bildirildi)",
                    signal.trader_id,
                    signal.symbol,
                )
            return None

        # One active position per trader per symbol
        for pos in self.positions.values():
            if pos.trader_id == signal.trader_id and pos.symbol == signal.symbol:
                return None

        bal = self.balances.get(signal.trader_id, 0.0)
        if bal < 50.0:
            return None

        book = self.feed.latest_book.get(signal.symbol)
        if book is None:
            return None

        depth = self.feed.latest_depth.get(signal.symbol)
        bids = depth.bids if depth else ()
        asks = depth.asks if depth else ()

        trader = self.trader_map.get(signal.trader_id)
        margin_fraction = (
            trader.effective_margin_fraction(signal.margin_fraction)
            if trader is not None
            else signal.margin_fraction
        )
        leverage = trader.capped_leverage(signal.leverage) if trader is not None else signal.leverage
        # T-ILH-02: kayıp serisi kaldıracı ve risk bütçesini kısar (NORMAL ×1,0)
        lev_mult = self.risk_memory.lev_multiplier(signal.trader_id)
        if lev_mult < 1.0:
            leverage = max(2, int(round(leverage * lev_mult)))
        budget_pct = self.risk_memory.risk_budget_pct(signal.trader_id)
        margin_fraction = min(margin_fraction, budget_pct / 100.0)

        margin = round(bal * margin_fraction, 2)
        notional = margin * leverage
        est_price = book.ask_price if signal.side == "LONG" else book.bid_price
        qty = notional / est_price

        fill_price = calculate_vwap_fill_price(
            signal.side, qty, bids, asks, book.bid_price, book.ask_price
        )
        entry_fee = fill_price * qty * TAKER_FEE_RATE
        isolated_margin = margin - entry_fee
        if isolated_margin <= 0:
            return None

        liq_price = calculate_isolated_liquidation_price(
            signal.side, fill_price, qty, isolated_margin
        )

        mood = trader.mood if trader else "focused"

        # T0.4: stop, GERÇEK dolum fiyatına göre hesaplanır ve doğrulanır.
        stop_loss = (
            trader.entry_stop_loss(signal.side, fill_price, signal.stop_loss)
            if trader is not None
            else signal.stop_loss
        )
        spread = max(0.0, book.ask_price - book.bid_price)
        validity = validate_signal(
            signal.side,
            fill_price,
            stop_loss,
            signal.take_profit,
            spread=spread,
        )
        if not validity.ok:
            # Sessiz ret yok: log + olay (spam'e karşı pencere başına tek kayıt).
            logger.warning(
                "[SIGNAL-GUARD] %s %s %s sinyali reddedildi — %s",
                signal.trader_id,
                signal.symbol,
                signal.side,
                validity.reason,
            )
            key = (signal.trader_id, signal.symbol, "invalid")
            now_g = int(time.time() * 1000)
            if now_g - self._signal_invalid_notified.get(key, 0) >= 60_000:
                self._signal_invalid_notified[key] = now_g
                await self.ledger.sync.insert_event(
                    "SIGNAL_INVALID",
                    signal.trader_id,
                    f"{self._nickname(signal.trader_id)} geçersiz sinyal üretti "
                    f"({signal.symbol} {signal.side}): {validity.reason}",
                    payload={
                        "symbol": signal.symbol,
                        "side": signal.side,
                        "entry": fill_price,
                        "stop_loss": stop_loss,
                        "take_profit": signal.take_profit,
                        "reason": validity.reason,
                    },
                )
            return None

        self.balances[signal.trader_id] = round(bal - margin, 4)
        self.last_signals[signal.trader_id] = f"{signal.symbol} {signal.side} {leverage}x — {signal.reason}"

        # T-ILH-03 (muhafazakâr): teyit puanı + veto kayda geçer, girişi KESMEZ.
        confidence = score_signal(signal.side, signal.signal_snapshot)
        entry_reason = f"{signal.reason} (teyit {confidence.score}/100)"
        if confidence.veto:
            entry_reason = f"{entry_reason} — VETO: {confidence.veto}"
            logger.info(
                "[CONFIDENCE] %s %s %s sinyali veto aldı: %s (emir yine de açılıyor — danışman faz)",
                signal.trader_id,
                signal.symbol,
                signal.side,
                confidence.veto,
            )

        pos = Position(
            position_id=f"pos_{uuid.uuid4().hex[:10]}",
            trader_id=signal.trader_id,
            symbol=signal.symbol,
            side=signal.side,
            entry_price=fill_price,
            qty=qty,
            leverage=leverage,
            isolated_margin=isolated_margin,
            liquidation_price=liq_price,
            entry_fee=entry_fee,
            stop_loss=stop_loss,
            take_profit=signal.take_profit,
            opened_at_ms=int(time.time() * 1000),
            reason_entry=entry_reason,
            mood=mood,
        )
        self.positions[pos.position_id] = pos
        logger.info(
            "[%s] Signal on %s. Entering %s %dx @ %.2f (Liq: %.2f) | %s",
            signal.trader_id.upper(),
            signal.symbol,
            signal.side,
            leverage,
            fill_price,
            liq_price,
            signal.reason,
        )
        await self.ledger.sync.upsert_table("positions", self._position_to_db_row(pos, status="open"))
        await self._sync_trader(signal.trader_id)
        await self.ledger.sync.insert_event(
            "OPEN_POSITION",
            signal.trader_id,
            f"{trader.nickname if trader else signal.trader_id} {signal.symbol} {signal.side} {leverage}x açtı @ ${fill_price:,.2f}",
            payload={
                "position_id": pos.position_id,
                "symbol": pos.symbol,
                "side": pos.side,
                "leverage": pos.leverage,
                "confidence": confidence.score,
                "confidence_breakdown": dict(confidence.breakdown),
                "veto": confidence.veto,
            },
        )
        return pos

    async def _close_position(self, pos: Position, exit_price: float, reason: str) -> None:
        if pos.position_id not in self.positions:
            return
        self.positions.pop(pos.position_id, None)
        net_pnl = pos.close(exit_price)
        returned = max(0.0, pos.isolated_margin + net_pnl)
        self.balances[pos.trader_id] = round(
            self.balances.get(pos.trader_id, 0.0) + returned, 4
        )
        self.realized_pnl[pos.trader_id] = round(
            self.realized_pnl.get(pos.trader_id, 0.0) + net_pnl, 4
        )
        trader = self.trader_map.get(pos.trader_id)
        if net_pnl >= 0:
            self.win_counts[pos.trader_id] = self.win_counts.get(pos.trader_id, 0) + 1
            if trader and trader.fear_trades_remaining == 0:
                trader.mood = "greedy" if self.win_counts[pos.trader_id] >= 2 else "focused"
        else:
            self.loss_counts[pos.trader_id] = self.loss_counts.get(pos.trader_id, 0) + 1
            if trader and self.balances[pos.trader_id] < 300:
                trader.mood = "panicked"

        closed_ms = int(time.time() * 1000)
        if trader is not None:
            trader.record_trade(
                TradeRecord(
                    trader_id=pos.trader_id,
                    symbol=pos.symbol,
                    side=pos.side,
                    leverage=pos.leverage,
                    pnl=round(net_pnl, 4),
                    regime=self.current_regime,
                    closed_ms=closed_ms,
                ),
                starting_equity=float(self.initial_balances.get(pos.trader_id, 1000.0)),
            )

        # T-ILH-02: kayıp/zafer hafızaya; mod değişimi olay olarak yazılır
        risk_mode = self.risk_memory.record_result(
            pos.trader_id, pos.symbol, net_pnl >= 0, closed_ms
        )
        risk_snapshot = self.risk_memory.snapshot(pos.trader_id, pos.symbol, closed_ms)
        logger.info(
            "[RISK-MEMORY] %s %s → mod %s (seri %s, kaldıraç ×%.2f)",
            pos.trader_id,
            pos.symbol,
            risk_mode,
            risk_snapshot["consecutive_losses"],
            risk_snapshot["lev_multiplier"],
        )
        await self.ledger.sync.insert_event(
            "RISK_MEMORY",
            pos.trader_id,
            f"{self._nickname(pos.trader_id)} risk modu: {risk_mode} "
            f"(ardışık kayıp {risk_snapshot['consecutive_losses']}).",
            payload={
                "symbol": pos.symbol,
                "won": net_pnl >= 0,
                "state": self.risk_memory.to_dict(),
                **risk_snapshot,
            },
        )

        # T-ILH-07: R-katı, MAE/MFE ve kural tabanlı teşhis (LLM yok)
        exit_reason = classify_exit(reason)
        r_mult = r_multiple_for_trade(
            pos.side, pos.entry_price, pos.stop_loss, pos.qty, net_pnl, pos.liquidation_price
        )
        mfe_r, mae_r = mfe_mae(
            pos.side,
            pos.entry_price,
            pos.stop_loss,
            pos.best_price or exit_price,
            pos.worst_price or exit_price,
            pos.liquidation_price,
        )
        why, improvement = diagnose(exit_reason, r_mult, pos.leverage)
        self.last_signals[pos.trader_id] = (
            f"Kapatıldı ({net_pnl:+.2f}$, {r_mult:+.2f}R): {reason}"
        )
        logger.info(
            "[%s] Closed %s %s @ %.2f | Net PnL: %+.2f USDT | %s",
            pos.trader_id.upper(),
            pos.symbol,
            pos.side,
            exit_price,
            net_pnl,
            reason,
        )
        await self.ledger.sync.upsert_table(
            "positions",
            self._position_to_db_row(
                pos,
                status="closed",
                exit_price=exit_price,
                pnl=net_pnl,
                log_reason=f"{reason} · {r_mult:+.2f}R · MFE {mfe_r:+.2f}R / MAE {mae_r:+.2f}R",
                closed_at_ms=closed_ms,
            ),
        )
        await self._sync_trader(pos.trader_id)
        await self.ledger.sync.insert_event(
            "CLOSE_POSITION",
            pos.trader_id,
            f"{trader.nickname if trader else pos.trader_id} {pos.symbol} kapattı ({net_pnl:+.2f} USDT) — {reason}",
            payload={
                "position_id": pos.position_id,
                "pnl": round(net_pnl, 2),
                "reason": reason,
                "exit_reason": exit_reason,
                "r_multiple": r_mult,
                "mfe_r": mfe_r,
                "mae_r": mae_r,
                "why_failed_or_won": why,
                "improvement_note": improvement,
                "hold_ms": closed_ms - int(pos.opened_at_ms or 0),
            },
        )
        # A1: kârın bir kısmı trader'ın kararıyla borcuna gider (çekirdek döngü).
        await self._auto_repay(pos.trader_id, net_pnl)
        # B2/B5: baskı + rejim değiştiyse strateji yeniden kalibre edilir.
        await self._refresh_trader_pressure(pos.trader_id)
        await self._recalibrate_trader(trader)

    # ------------------------------------------------------------------
    # B5: borç baskısı → trader parametreleri (geri besleme)
    # ------------------------------------------------------------------
    def _trader_equity(self, trader_id: str) -> float:
        """Trader'ın GERÇEK özkaynağı: serbest bakiye + kilitli marj + unrealized PnL.

        `balance` yalnız serbest bakiyedir; açık pozisyonların marjı orada değildir.
        Baskıyı yalnız serbest bakiyeyle ölçmek `debt_to_equity`'yi sistematik olarak
        şişirip agresif modu gereğinden sık tetikliyordu (rapor: A1 denetimi).
        """
        equity = float(self.balances.get(trader_id, 0.0))
        for pos in self.positions.values():
            if pos.trader_id != trader_id:
                continue
            equity += pos.isolated_margin
            book = self.feed.latest_book.get(pos.symbol)
            px = ((book.bid_price + book.ask_price) / 2.0) if book else pos.entry_price
            equity += pos.unrealized_pnl(px)
        return round(equity, 4)

    def _debt_pressure_for(self, trader_id: str) -> int:
        """Aktif borcun pressure_pct değeri (0-100); borç yoksa 0."""
        debt = self._active_debt(trader_id)
        if debt is None:
            return 0
        snapshot = compute_debt_endurance(
            principal=debt.principal,
            total_repaid=debt.total_repaid,
            interest_rate=debt.interest_rate,
            compounding_period_s=debt.compounding_period_s,
            created_at_ms=debt.created_at_ms,
            due_date_ms=debt.due_date_ms,
            now_ms=int(time.time() * 1000),
            trader_equity=self._trader_equity(trader_id),
            enforcer_count=debt.enforcer_count,
            status=debt.status,
        )
        return int(snapshot.pressure_pct)

    async def _refresh_trader_pressure(self, trader_id: str) -> int:
        trader = self.trader_map.get(trader_id)
        if trader is None:
            return 0
        pressure = self._debt_pressure_for(trader_id)
        trader.debt_pressure_pct = pressure
        return pressure

    async def _recalibrate_trader(self, trader: Optional[BaseTrader]) -> bool:
        """Trader'ı kalibre eder; değişiklik olduysa Adaptasyon Günlüğü'ne olay yazar."""
        if trader is None:
            return False
        changed = trader.maybe_recalibrate(
            int(time.time() * 1000), self.current_regime, trader.debt_pressure_pct
        )
        if not changed:
            return False

        message = (
            f"{trader.nickname} stratejisini güncelledi: {trader.last_calibration_change} "
            f"(rejim {trader.regime}, borç baskısı {trader.debt_pressure_pct}/100)"
        )
        logger.info("[ADAPTATION] %s", message)
        self.last_signals[trader.trader_id] = message
        await self._sync_trader(trader.trader_id)
        await self.ledger.sync.insert_event(
            "STRATEGY_ADAPTATION",
            trader.trader_id,
            message,
            payload={
                "regime": trader.regime,
                "pressure_pct": trader.debt_pressure_pct,
                "reason": trader.last_calibration_reason,
                "params": dict(trader.params),
                "trades": trader.perf.n,
                "win_rate": trader.perf.win_rate,
                "expectancy": trader.perf.expectancy,
                "max_drawdown_pct": trader.perf.max_drawdown_pct,
            },
        )
        return True

    async def _auto_repay(
        self, trader_id: str, net_pnl: float, mode_hint: Optional[str] = None
    ) -> float:
        """Kârlı kapanıştan sonra borca giden tutarı hesaplar, öder ve olayı yayınlar.

        Gerçek akış: borç baskısı (tur2_engine.compute_debt_endurance) → mod seçimi
        (repayment.choose_repayment) → tutar (repayment.compute_repayment_amount) → DebtLedger.repay.
        Deterministik: rastgelelik yok, ağ yok (senkronizasyon SupabaseSync üzerinden).
        """
        debt = self._active_debt(trader_id)
        if debt is None:
            return 0.0

        balance = float(self.balances.get(trader_id, 0.0))
        snapshot = compute_debt_endurance(
            principal=debt.principal,
            total_repaid=debt.total_repaid,
            interest_rate=debt.interest_rate,
            compounding_period_s=debt.compounding_period_s,
            created_at_ms=debt.created_at_ms,
            due_date_ms=debt.due_date_ms,
            now_ms=int(time.time() * 1000),
            # Baskı gerçek özkaynakla ölçülür (kilitli marj + unrealized dahil);
            # ödeme tavanı ise serbest bakiye (locked margin borç ödeyemez).
            trader_equity=self._trader_equity(trader_id),
            enforcer_count=debt.enforcer_count,
            status=debt.status,
        )
        intent = choose_repayment(
            owed=debt.current_owed(),
            pressure_pct=snapshot.pressure_pct,
            balance=balance,
            mode_hint=mode_hint,
        )
        amount = compute_repayment_amount(
            net_pnl=net_pnl,
            share=intent.share,
            owed=debt.current_owed(),
            available_balance=balance,
        )
        if amount <= 0.0:
            return 0.0

        self.balances[trader_id] = round(balance - amount, 4)
        was_open = debt.status
        await self.ledger.repay(debt.debt_id, amount)
        remaining = debt.current_owed()
        self.last_signals[trader_id] = (
            f"Borca ödedi: {amount:.2f}$ ({intent.mode}) — kalan {remaining:.2f}$"
        )
        logger.info(
            "[REPAY] %s %.2f USDT -> debt %s (mode=%s share=%.2f pressure=%d remaining=%.2f)",
            trader_id.upper(),
            amount,
            debt.debt_id,
            intent.mode,
            intent.share,
            snapshot.pressure_pct,
            remaining,
        )
        await self.ledger.sync.insert_event(
            "REPAY_DEBT",
            trader_id,
            (
                f"{self._nickname(trader_id)} kârından {amount:.2f} USDT borca gitti "
                f"({intent.mode}) — kalan {remaining:.2f} USDT"
            ),
            payload={
                "debt_id": debt.debt_id,
                "amount": round(amount, 2),
                "mode": intent.mode,
                "share": intent.share,
                "pressure_pct": snapshot.pressure_pct,
                "remaining": round(remaining, 2),
            },
        )
        if was_open != "ödendi" and debt.status == "ödendi":
            await self.ledger.sync.insert_event(
                "DEBT_SETTLED",
                trader_id,
                f"{self._nickname(trader_id)} borcunu kapattı — tefeci hesabı kapandı",
                payload={"debt_id": debt.debt_id, "total_repaid": round(debt.total_repaid, 2)},
            )
        return amount

    def _active_debt(self, trader_id: str) -> Optional[Any]:
        """Trader'ın açık (aktif/gecikti) borcu; birden fazlaysa en eskisi."""
        candidates = [
            d
            for d in self.ledger.debts.values()
            if d.trader_id == trader_id and d.status in ("aktif", "gecikti")
        ]
        if not candidates:
            return None
        return min(candidates, key=lambda d: d.created_at_ms)

    def _nickname(self, trader_id: str) -> str:
        trader = self.trader_map.get(trader_id)
        return trader.nickname if trader else trader_id

    async def _handle_liquidation(self, pos: Position, mark_price: float) -> None:
        if pos.position_id not in self.positions:
            return
        self.positions.pop(pos.position_id, None)
        loss = -(pos.isolated_margin + pos.entry_fee)
        self.realized_pnl[pos.trader_id] = round(
            self.realized_pnl.get(pos.trader_id, 0.0) + loss, 4
        )
        self.loss_counts[pos.trader_id] = self.loss_counts.get(pos.trader_id, 0) + 1
        self.liq_counts[pos.trader_id] = self.liq_counts.get(pos.trader_id, 0) + 1
        self.seized_liquidation_spoils += pos.isolated_margin * 0.25

        trader = self.trader_map.get(pos.trader_id)
        if trader:
            trader.mood = "busted" if self.balances.get(pos.trader_id, 0.0) < 100 else "panicked"
        self.last_signals[pos.trader_id] = f"LİKİDE OLDU @ ${mark_price:,.2f}!"

        logger.warning(
            "[LIQUIDATION] %s %s %s %dx LIQUIDATED @ mark=%.2f (liq=%.2f)",
            pos.trader_id.upper(),
            pos.symbol,
            pos.side,
            pos.leverage,
            mark_price,
            pos.liquidation_price,
        )
        for debt in self.ledger.debts.values():
            if debt.trader_id == pos.trader_id and debt.status in ("aktif", "gecikti"):
                await self.ledger.mark_busted(debt.debt_id)

        closed_ms = int(time.time() * 1000)
        if trader is not None:
            trader.record_trade(
                TradeRecord(
                    trader_id=pos.trader_id,
                    symbol=pos.symbol,
                    side=pos.side,
                    leverage=pos.leverage,
                    pnl=round(loss, 4),
                    regime=self.current_regime,
                    closed_ms=closed_ms,
                ),
                starting_equity=float(self.initial_balances.get(pos.trader_id, 1000.0)),
            )
        await self.ledger.sync.upsert_table(
            "positions",
            self._position_to_db_row(
                pos,
                status="closed",
                exit_price=mark_price,
                pnl=loss,
                log_reason=f"LİKİDASYON @ ${mark_price:,.2f} (Liq: ${pos.liquidation_price:,.2f})",
                closed_at_ms=closed_ms,
            ),
        )
        await self._sync_trader(pos.trader_id)
        await self.ledger.sync.insert_event(
            "LIQUIDATION",
            pos.trader_id,
            f"{trader.nickname if trader else pos.trader_id} {pos.symbol} {pos.leverage}x pozisyonunda LİKİDE OLDU! (${abs(loss):,.2f} yandı)",
            payload={"symbol": pos.symbol, "mark_price": mark_price, "loss": round(loss, 2)},
        )

    async def _handle_whale_liquidation(
        self,
        event: ForceOrderEvent,
        *,
        bypass_cooldown: bool = False,
    ) -> Optional[DebtRecord]:
        """Faz 3 Dark Pattern: On $1M+ Binance liquidation, auto-hike Selo's interest by +50% and trigger panic UI."""
        now = time.monotonic()
        last_ts = self._last_whale_ts.get(event.symbol, 0.0)
        if not bypass_cooldown and (now - last_ts) < WHALE_COOLDOWN_S:
            return None
        self._last_whale_ts[event.symbol] = now

        selo_debt = await self._find_active_debt(None, "selo")
        if selo_debt is None:
            selo_debt = next(
                (d for d in self.ledger.debts.values() if d.status in ("aktif", "gecikti")),
                None,
            )

        new_rate_pct = 0.0
        if selo_debt is not None:
            await self.ledger.boost_interest(selo_debt.debt_id, factor=1.5)
            new_rate_pct = selo_debt.interest_rate * 100.0

        selo = self.trader_map.get("selo")
        if selo is not None:
            selo.mood = "greedy"
            self.last_signals["selo"] = (
                f"BALİNA PATLADI ({event.symbol} ${event.notional_usdt / 1_000_000:.2f}M)! Faiz +%50 arttı!"
            )
            await self._sync_trader("selo")

        notional_m = event.notional_usdt / 1_000_000.0
        logger.warning(
            "[WHALE ALERT] $%.2fM liquidation on %s (%s @ %.2f)! Selo Roket smelled blood -> debt interest auto-boosted +50%% (%.1f%%).",
            notional_m,
            event.symbol,
            event.side,
            event.avg_price,
            new_rate_pct,
        )
        await self.ledger.sync.insert_event(
            "WHALE_ALERT",
            "selo",
            (
                f"BALİNA PATLADI! {event.symbol} üzerinde ${notional_m:.2f}M tek seferde likide oldu! "
                f"Selo Roket kan kokusunu aldı, borç faizi otomatik %50 artırıldı (Yeni faiz: %{new_rate_pct:.1f})!"
            ),
            payload={
                "symbol": event.symbol,
                "side": event.side,
                "notional_usdt": round(event.notional_usdt, 2),
                "avg_price": event.avg_price,
                "debt_id": selo_debt.debt_id if selo_debt else None,
                "new_interest_rate": round(selo_debt.interest_rate, 4) if selo_debt else None,
            },
        )
        return selo_debt

    # --- FAZ C1: tefeci ekonomisi -------------------------------------------------

    async def _load_tefeci_state(self) -> None:
        """Ev defterini (tefeci_ledger, user_id IS NULL) yükler; yoksa varsayılan."""
        try:
            row = await self.ledger.sync.load_tefeci_ledger()
        except Exception:
            logger.exception("[ECONOMY] Defter yüklenemedi, varsayılanla devam")
            row = None
        self.tefeci_state = parse_state(row)
        logger.info(
            "[ECONOMY] Sermaye $%.2f | İtibar %.1f/100 | Verilen $%.2f | Tahsil $%.2f | Zarar $%.2f",
            self.tefeci_state.capital,
            self.tefeci_state.reputation,
            self.tefeci_state.total_lent,
            self.tefeci_state.total_collected,
            self.tefeci_state.default_loss,
        )

    @staticmethod
    def _ledger_fields(state: TefeciState) -> Dict[str, float]:
        return {
            "capital": round(state.capital, 4),
            "reputation": round(state.reputation, 4),
            "total_lent": round(state.total_lent, 4),
            "total_collected": round(state.total_collected, 4),
            "default_loss": round(state.default_loss, 4),
        }

    async def _restore_risk_memory(self) -> None:
        """T-ILH-02: açılışta son `RISK_MEMORY` anlık görüntüsünü geri yükler.

        Şema değişikliği yok: durum `events.payload` (jsonb) içinde taşınıyor.
        Kayıt yoksa/bozuksa sessizce sıfırdan başlar (oyunu kilitlemez).
        """
        try:
            rows = await self.ledger.sync.fetch_all("events", limit=200)
        except Exception:
            logger.debug("[RISK-MEMORY] geri yükleme atlandı (okuma hatası)")
            return

        for row in reversed(rows or []):
            if str(row.get("type") or "") != "RISK_MEMORY":
                continue
            payload = row.get("payload")
            if isinstance(payload, str):
                try:
                    payload = json.loads(payload)
                except json.JSONDecodeError:
                    continue
            if not isinstance(payload, dict):
                continue
            state = payload.get("state")
            if not isinstance(state, dict):
                continue
            self.risk_memory = RiskMemory.from_dict(state)
            logger.info(
                "[RISK-MEMORY] geri yüklendi: %s",
                {tid: self.risk_memory.mode(tid) for tid in sorted(self.risk_memory.to_dict()["streaks"])},
            )
            return

    async def _persist_tefeci_state(self, user_id: str = "") -> None:
        """C3.1 — komutu atan oyuncunun defterini yazar (yoksa ev defterini)."""
        key = user_id or ""
        state = self.tefeci_cache.get(key, self.tefeci_state)
        if not key:
            self.tefeci_state = state
        await self.ledger.sync.save_tefeci_ledger(
            self._ledger_fields(state), user_id=user_id or None
        )

    async def _state_for(self, user_id: str = "") -> TefeciState:
        """Oyuncunun defterini (yoksa ev defterini) döndürür; sonucu önbelleğe alır."""
        key = user_id or ""
        if key in self.tefeci_cache:
            return self.tefeci_cache[key]
        row = await self.ledger.sync.load_tefeci_ledger(user_id or None)
        state = parse_state(row)
        self.tefeci_cache[key] = state
        if not key:
            self.tefeci_state = state
        return state

    async def _charge(
        self,
        command: str,
        *,
        amount: float = 0.0,
        overdue: bool = False,
        trader_id: str = "",
        user_id: str = "",
    ) -> bool:
        """Komut maliyetini uygular. False → komut REDDEDİLDİ, oyun durumu değişmez.

        C3.1: maliyet komutu ATAN oyuncunun defterine yazılır (`events.user_id`).
        Misafir/legacy olaylarda (user_id yok) ev defteri kullanılır.
        """
        state = await self._state_for(user_id)
        result = apply_command(state, command, amount=amount, overdue=overdue)
        if not result.ok:
            logger.warning("[ECONOMY] %s reddedildi (%s): %s", command, trader_id, result.error)
            await self.ledger.sync.insert_event(
                "SYSTEM",
                trader_id,
                f"Komut reddedildi — {command}: {result.error}",
                payload={"command": command, "reason": result.error},
            )
            return False
        self.tefeci_cache[user_id or ""] = result.state
        if not user_id:
            self.tefeci_state = result.state
        await self._persist_tefeci_state(user_id)
        logger.info(
            "[ECONOMY] %s uygulandı (%s) → sermaye $%.2f (%+.2f), itibar %.1f (%+.1f)",
            command,
            user_id or "ev",
            result.state.capital,
            result.delta_capital,
            result.state.reputation,
            result.delta_reputation,
        )
        return True

    @staticmethod
    def _roe(state: TefeciState) -> float:
        """C1.3 — ROE = kâr / sermaye (kâr = toplam tahsilat − silinen zarar)."""
        profit = state.total_collected - state.default_loss
        return compute_roe(profit, state.capital)

    async def _find_active_debt(self, debt_id: Optional[str], trader_id: Optional[str]) -> Optional[DebtRecord]:
        if debt_id and debt_id in self.ledger.debts:
            return self.ledger.debts[debt_id]
        if trader_id:
            for d in self.ledger.debts.values():
                if d.trader_id == trader_id and d.status in ("aktif", "gecikti"):
                    return d
        return None

    async def _process_command(self, cmd: Dict[str, Any]) -> None:
        ev_id = cmd["id"]
        ev_type = str(cmd.get("type", ""))
        trader_id = str(cmd.get("trader_id") or "")
        # C3.1: komutun sahibi (A2 kimliği). Ekonomik maliyet bu deftere yazılır.
        user_id = str(cmd.get("user_id") or "")
        payload = cmd.get("payload") or {}
        if not isinstance(payload, dict):
            payload = {}

        logger.info("[COMMAND] Processing #%s %s trader=%s payload=%s", ev_id, ev_type, trader_id, payload)

        try:
            if ev_type == "DOUBLE_INTEREST":
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                if debt:
                    if not await self._charge(
                        ev_type,
                        overdue=debt.status == "gecikti",
                        trader_id=debt.trader_id,
                        user_id=user_id,
                    ):
                        return
                    await self.ledger.double_interest(debt.debt_id)
                    trader = self.trader_map.get(debt.trader_id)
                    if trader:
                        trader.mood = "panicked"
                        self.last_signals[debt.trader_id] = f"Faiz %{debt.interest_rate*100:.1f}'e katlandı!"
                        await self._sync_trader(debt.trader_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        debt.trader_id,
                        f"Tefeci faizi 2'ye katladı! Yeni faiz oranı: %{debt.interest_rate*100:.1f}",
                        payload={"debt_id": debt.debt_id, "interest_rate": debt.interest_rate},
                    )

            elif ev_type == "SEND_ENFORCER":
                target_id = trader_id or str(payload.get("trader_id") or "")
                if not await self._charge("SEND_ENFORCER", trader_id=target_id, user_id=user_id):
                    return
                trader = self.trader_map.get(target_id)
                debt = await self._find_active_debt(payload.get("debt_id"), target_id)
                if debt:
                    await self.ledger.record_enforcer(debt.debt_id)
                if trader:
                    trader.trigger_fear(trades=3)
                    short_name = trader.nickname.split()[-1]
                    logger.info(
                        "[COMMAND] Fear mode triggered for %s. Leverage halved for next %d trades.",
                        short_name,
                        trader.fear_trades_remaining,
                    )
                    self.last_signals[target_id] = "Çırak kapıya dayandı! Kaldıraç 3 işlem yarıya düştü."
                    await self._sync_trader(target_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        target_id,
                        f"Çırak {trader.nickname}'in kapısına dayandı! Korku modu aktif (3 işlem 1/2 kaldıraç).",
                        payload={"fear_trades_remaining": trader.fear_trades_remaining},
                    )

            elif ev_type == "COLLECT_DEBT":
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                if debt:
                    bal = self.balances.get(debt.trader_id, 0.0)
                    owed = debt.current_owed()
                    requested = float(payload.get("amount") or min(bal * 0.5, owed))
                    collect_amt = round(min(bal, owed, max(0.0, requested)), 2)
                    if collect_amt > 0:
                        if not await self._charge(
                            "COLLECT_DEBT",
                            amount=collect_amt,
                            trader_id=debt.trader_id,
                            user_id=user_id,
                        ):
                            return
                        self.balances[debt.trader_id] = round(bal - collect_amt, 4)
                        await self.ledger.repay(debt.debt_id, collect_amt)
                        trader = self.trader_map.get(debt.trader_id)
                        self.last_signals[debt.trader_id] = f"Tefeci ${collect_amt:,.2f} tahsilat yaptı!"
                        await self._sync_trader(debt.trader_id)
                        await self.ledger.sync.insert_event(
                            "SYSTEM",
                            debt.trader_id,
                            f"{trader.nickname if trader else debt.trader_id} kasasından ${collect_amt:,.2f} tahsil edildi! Kalan borç: ${debt.current_owed():,.2f}",
                            payload={"collected": collect_amt, "remaining": round(debt.current_owed(), 2)},
                        )

            elif ev_type == "NEGOTIATE_LOAN":
                # T-ILH-06: teklif → karşı teklif → anlaşma (deterministik, 2-3 tur)
                target_id = trader_id or str(payload.get("trader_id") or "")
                trader = self.trader_map.get(target_id)
                if trader is not None:
                    principal = max(100.0, min(25_000.0, float(payload.get("principal") or 1000.0)))
                    offer_rate = max(0.02, min(0.50, float(payload.get("rate") or 0.25)))
                    term_days = max(1, min(25, int(payload.get("term_days") or 10)))
                    round_no = max(1, int(payload.get("round_no") or 1))
                    credit = self._credit_for(target_id)
                    answer = counter_offer(
                        offer_rate,
                        offer_term_days=term_days,
                        round_no=round_no,
                        credit_rating=credit.rating,
                        debt_pressure_pct=float(getattr(trader, "debt_pressure_pct", 0) or 0),
                        stubbornness=float(trader.bargain_stubbornness),
                        no_bargain=bool(trader.no_bargain),
                    )
                    if not answer.accepted:
                        self.last_signals[target_id] = f"Pazarlık: {answer.speech}"
                        await self.ledger.sync.insert_event(
                            "LOAN_COUNTER_OFFER",
                            target_id,
                            answer.speech,
                            payload={
                                "principal": principal,
                                "offered_rate": offer_rate,
                                "counter_rate": answer.rate,
                                "counter_term_days": answer.term_days,
                                "round_no": answer.round_no,
                                "credit_rating": credit.rating,
                                "speech": answer.speech,
                            },
                        )
                    else:
                        if not await self._charge(
                            "ISSUE_DEBT", amount=principal, trader_id=target_id, user_id=user_id
                        ):
                            return
                        debt = await self.ledger.issue_debt(
                            trader_id=target_id,
                            principal=principal,
                            interest_rate=answer.rate,
                            compounding_period_s=120,
                            duration_s=answer.term_days * 24 * 3600,
                        )
                        self.balances[target_id] = round(
                            self.balances.get(target_id, 0.0) + principal, 4
                        )
                        self.last_signals[target_id] = f"Anlaşma: {answer.speech}"
                        await self._sync_trader(target_id)
                        await self.ledger.sync.insert_event(
                            "LOAN_AGREED",
                            target_id,
                            f"{trader.nickname} ile el sıkışıldı: ${principal:,.0f} "
                            f"(%{answer.rate * 100:.0f}, {answer.term_days} gün)",
                            payload={
                                "debt_id": debt.debt_id,
                                "principal": principal,
                                "rate": answer.rate,
                                "term_days": answer.term_days,
                                "round_no": answer.round_no,
                                "credit_rating": credit.rating,
                                "collection_rate_pct": credit.collection_rate_pct,
                                "speech": answer.speech,
                            },
                        )

            elif ev_type == "ISSUE_DEBT":
                target_id = trader_id or str(payload.get("trader_id") or "")
                if target_id in self.trader_map:
                    principal = max(100.0, min(25_000.0, float(payload.get("principal") or 1000.0)))
                    requested_rate = max(0.02, min(0.50, float(payload.get("interest_rate") or 0.10)))
                    # T-ILH-01: faiz, trader'ın kredi notuna göre fiyatlanır
                    credit = self._credit_for(target_id)
                    rate = quoted_rate(requested_rate, credit.rating)
                    duration_s = max(60, min(7200, int(payload.get("duration_s") or 600)))
                    if not await self._charge("ISSUE_DEBT", amount=principal, trader_id=target_id, user_id=user_id):
                        return
                    debt = await self.ledger.issue_debt(
                        trader_id=target_id,
                        principal=principal,
                        interest_rate=rate,
                        compounding_period_s=120,
                        duration_s=duration_s,
                    )
                    self.balances[target_id] = round(self.balances.get(target_id, 0.0) + principal, 4)
                    trader = self.trader_map[target_id]
                    if trader.mood == "busted":
                        trader.mood = "greedy"
                    self.last_signals[target_id] = f"Yeni tefeci borcu: ${principal:,.0f} (%{rate*100:.0f} faiz)"
                    await self._sync_trader(target_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        target_id,
                        f"{trader.nickname}'e ${principal:,.0f} yeni borç verildi (%{rate*100:.0f} bileşik faiz).",
                        payload={
                            "debt_id": debt.debt_id,
                            "principal": principal,
                            "rate": rate,
                            "requested_rate": requested_rate,
                            "credit_rating": credit.rating,
                            "collection_rate_pct": credit.collection_rate_pct,
                        },
                    )

            elif ev_type == "FORCE_CLOSE":
                pos_id = str(payload.get("position_id") or "")
                pos = self.positions.get(pos_id)
                if pos is None and trader_id:
                    pos = next((p for p in self.positions.values() if p.trader_id == trader_id), None)
                if pos is not None:
                    if not await self._charge("FORCE_CLOSE", trader_id=pos.trader_id, user_id=user_id):
                        return
                    book = self.feed.latest_book.get(pos.symbol)
                    exit_px = ((book.bid_price + book.ask_price) / 2.0) if book else pos.entry_price
                    await self._close_position(pos, exit_px, "Tefeci emriyle zorla kapatıldı")

            elif ev_type == "RESTRUCTURE":
                # C2.1: vade ×1.5, faiz ×0.6, anaparanın %10'u kadar teminat tahsil edilir.
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                if debt:
                    now_ms = int(time.time() * 1000)
                    remaining_s = max(60, int((debt.due_date_ms - now_ms) / 1000) or 600)
                    terms = restructure_terms(
                        principal=debt.current_owed(),
                        interest_rate=debt.interest_rate,
                        duration_s=remaining_s,
                        trader_balance=self.balances.get(debt.trader_id, 0.0),
                    )
                    if not await self._charge(
                        "RESTRUCTURE",
                        amount=terms.collateral,
                        trader_id=debt.trader_id,
                        user_id=user_id,
                    ):
                        return
                    if terms.collateral > 0:
                        self.balances[debt.trader_id] = round(
                            self.balances.get(debt.trader_id, 0.0) - terms.collateral, 4
                        )
                    await self.ledger.restructure(
                        debt.debt_id, terms.interest_rate, terms.duration_s
                    )
                    trader = self.trader_map.get(debt.trader_id)
                    if trader:
                        trader.trigger_fear(trades=1)
                        self.last_signals[debt.trader_id] = (
                            f"Yapılandırma: faiz %{terms.interest_rate*100:.1f}, "
                            f"{terms.duration_s}s vade, ${terms.collateral:,.2f} teminat"
                        )
                        await self._sync_trader(debt.trader_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        debt.trader_id,
                        f"Borç yapılandırıldı: faiz %{terms.interest_rate*100:.1f}, "
                        f"vade {terms.duration_s}s, teminat ${terms.collateral:,.2f}",
                        payload={
                            "debt_id": debt.debt_id,
                            "interest_rate": terms.interest_rate,
                            "duration_s": terms.duration_s,
                            "collateral": terms.collateral,
                        },
                    )

            elif ev_type == "SEIZE_COLLATERAL":
                # C2.1: teminata el koy — kasadan borç kadar kes, borcu 1$'a indir
                # (itibar -1). Trader kurtulur, tefeci nakit alır ama alacağın
                # gelecekteki faizini kaybeder → kısa/uzun vade çelişkisi (C1.3).
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                target_id = debt.trader_id if debt else (trader_id or str(payload.get("trader_id") or ""))
                bal = self.balances.get(target_id, 0.0)
                owed = debt.current_owed() if debt else 0.0
                requested = float(payload.get("amount") or 0.0)
                amount = round(max(0.0, min(bal, requested or max(0.0, owed - 1.0))), 2)
                if target_id in self.balances and amount > 0:
                    if not await self._charge("SEIZE_COLLATERAL", amount=amount, trader_id=target_id, user_id=user_id):
                        return
                    if debt:
                        await self.ledger.repay(debt.debt_id, amount)
                    self.balances[target_id] = round(bal - amount, 4)
                    trader = self.trader_map.get(target_id)
                    if trader:
                        trader.mood = "busted" if self.balances[target_id] <= 0.01 else "panicked"
                        self.last_signals[target_id] = f"Teminat el konuldu: ${amount:,.2f}"
                        await self._sync_trader(target_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        target_id,
                        f"Teminata el konuldu: ${amount:,.2f}. Kalan kasa ${self.balances[target_id]:,.2f}",
                        payload={"seized": amount, "remaining_balance": self.balances[target_id]},
                    )

            elif ev_type == "RESELL_DEBT":
                # C2.1: alacağı iskontolu devret (itibar -2). Borçlu DEĞİŞMEZ;
                # alacağın %80'i kadar nakit girer, %20'si zarar yazılır.
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                if debt:
                    owed = round(debt.current_owed(), 2)
                    proceeds = round(owed * RESELL_DISCOUNT, 2)
                    if not await self._charge("RESELL_DEBT", amount=proceeds, trader_id=debt.trader_id, user_id=user_id):
                        return
                    await self.ledger.resell(debt.debt_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        debt.trader_id,
                        f"Alacak devredildi: ${owed:,.2f} → ${proceeds:,.2f} nakit "
                        f"(%{(1 - RESELL_DISCOUNT) * 100:.0f} iskonto). Borçlu aynı kaldı.",
                        payload={
                            "debt_id": debt.debt_id,
                            "owed": owed,
                            "proceeds": proceeds,
                            "discount": round(1 - RESELL_DISCOUNT, 4),
                        },
                    )

            elif ev_type == "FORGIVE":
                # C2.1: borcu sil — sermaye DEĞİŞMEZ, zarar olarak yazılır (itibar +15).
                debt = await self._find_active_debt(payload.get("debt_id"), trader_id)
                if debt:
                    amount = round(debt.current_owed(), 2)
                    if not await self._charge("FORGIVE", amount=amount, trader_id=debt.trader_id, user_id=user_id):
                        return
                    await self.ledger.forgive(debt.debt_id)
                    trader = self.trader_map.get(debt.trader_id)
                    if trader:
                        trader.mood = "greedy"
                        self.last_signals[debt.trader_id] = f"Borç affedildi: ${amount:,.2f}"
                        await self._sync_trader(debt.trader_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        debt.trader_id,
                        f"{trader.nickname if trader else debt.trader_id} borcu affedildi: ${amount:,.2f}",
                        payload={"debt_id": debt.debt_id, "forgiven": amount},
                    )

            elif ev_type == "COACH_LIMIT":
                # C2.1: koçluk — kaldıraç tavanını sıkılaştır (itibar +1).
                target_id = trader_id or str(payload.get("trader_id") or "")
                trader = self.trader_map.get(target_id)
                if trader:
                    if not await self._charge("COACH_LIMIT", trader_id=target_id, user_id=user_id):
                        return
                    ceiling = trader.apply_lev_ceiling(pct_of_max=COACH_CEILING_PCT, trades=3)
                    self.last_signals[target_id] = (
                        f"Koçluk: 3 işlem boyunca kaldıraç tavanı {ceiling:.1f}x"
                    )
                    await self._sync_trader(target_id)
                    await self.ledger.sync.insert_event(
                        "SYSTEM",
                        target_id,
                        f"Koçluk devrede: 3 işlem boyunca kaldıraç {ceiling:.1f}x'i geçemez.",
                        payload={
                            "lev_ceiling": ceiling,
                            "trades": 3,
                            "max_lev": trader.params["max_lev"],
                        },
                    )

            elif ev_type == "AUDIT_STRATEGY":
                # C2.1/C1.3: strateji denetimi — ücretsiz, ROE raporu üretir.
                target_id = trader_id or str(payload.get("trader_id") or "")
                trader = self.trader_map.get(target_id)
                audit_state = await self._state_for(user_id)
                roe_pct = round(self._roe(audit_state) * 100, 2)
                hint = command_cost_hint("AUDIT_STRATEGY")
                if trader:
                    self.last_signals[target_id] = (
                        f"Denetim: {trader.last_calibration_reason or 'kayıt yok'} | ROE %{roe_pct:.2f}"
                    )
                    await self._sync_trader(target_id)
                await self.ledger.sync.insert_event(
                    "SYSTEM",
                    target_id,
                    f"Strateji denetimi — ROE %{roe_pct:.2f} | sermaye "
                    f"${audit_state.capital:,.2f} | itibar {audit_state.reputation:.0f}/100 "
                    f"({hint})",
                    payload={
                        "roe": roe_pct,
                        "capital": self.tefeci_state.capital,
                        "reputation": self.tefeci_state.reputation,
                        "calibration": trader.last_calibration_reason if trader else "",
                    },
                )

            else:
                # A3: bilinmeyen/kaldırılmış komut tipleri sessizce yutulmaz, reddedilir.
                logger.warning("[COMMAND] Bilinmeyen komut tipi reddedildi: %s (id=%s)", ev_type, ev_id)

        finally:
            await self.ledger.sync.mark_event_processed(ev_id)

    async def _command_consumer_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                pending = await self.ledger.sync.fetch_pending_commands()
                for cmd in pending:
                    await self._process_command(cmd)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Error in command consumer loop")
            await asyncio.sleep(1.2)

    async def _trader_supervisor(self, trader: BaseTrader) -> None:
        q = self.trader_queues[trader.trader_id]
        while not self._stop_event.is_set():
            try:
                event = await asyncio.wait_for(q.get(), timeout=1.0)
                signal_out = await trader.on_event(event)
                if signal_out is not None:
                    await self.execute_order(signal_out)
            except asyncio.TimeoutError:
                continue
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception(
                    "[SUPERVISOR] Trader %s crashed; restarting loop", trader.trader_id
                )
                await asyncio.sleep(0.5)

    async def _oi_and_ledger_loop(self) -> None:
        nuri = next((t for t in self.traders if isinstance(t, FonlamaNuri)), None)
        while not self._stop_event.is_set():
            try:
                if nuri is not None:
                    for sym in self.symbols:
                        try:
                            oi = await self.rest.fetch_open_interest(sym)
                            if oi > 0:
                                nuri.update_open_interest(sym.upper(), oi)
                        except Exception as exc:
                            logger.debug("OI fetch failed for %s: %s", sym, exc)

                updated = await self.ledger.tick_compounding()
                for debt in updated:
                    logger.info(
                        "[LEDGER] Debt compounded for %s. Principal: %.2f | Status: %s",
                        debt.trader_id,
                        debt.principal,
                        debt.status,
                    )
                    trader = self.trader_map.get(debt.trader_id)
                    if debt.status == "gecikti" and trader:
                        trader.mood = "panicked"
                        await self._sync_trader(debt.trader_id)
                    await self.ledger.sync.insert_event(
                        "COMPOUND",
                        debt.trader_id,
                        f"{trader.nickname if trader else debt.trader_id} borcu bileşik faizle ${debt.principal:,.2f} oldu ({debt.status})",
                        payload={"debt_id": debt.debt_id, "principal": round(debt.principal, 2), "status": debt.status},
                    )
                # B5: borç baskısı her turda trader parametrelerine geri beslenir.
                for trader in self.traders:
                    await self._refresh_trader_pressure(trader.trader_id)
                    await self._recalibrate_trader(trader)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Error in OI/Ledger loop")
            await asyncio.sleep(10)

    def _compute_equity_metrics(self) -> Dict[str, float]:
        total_unrealized = 0.0
        locked_margin = 0.0
        for pos in self.positions.values():
            book = self.feed.latest_book.get(pos.symbol)
            px = ((book.bid_price + book.ask_price) / 2.0) if book else pos.entry_price
            total_unrealized += pos.unrealized_pnl(px)
            locked_margin += pos.isolated_margin

        total_trader_equity = sum(self.balances.values()) + locked_margin + total_unrealized
        total_debt_owed = sum(
            d.current_owed() for d in self.ledger.debts.values() if d.status in ("aktif", "gecikti")
        )
        total_accrued_interest = sum(d.accrued_interest() for d in self.ledger.debts.values())
        total_repaid = sum(d.total_repaid for d in self.ledger.debts.values())
        tefeci_profit = total_accrued_interest + total_repaid * 0.25 + self.seized_liquidation_spoils

        btc_book = self.feed.latest_book.get("BTCUSDT")
        eth_book = self.feed.latest_book.get("ETHUSDT")
        btc_px = ((btc_book.bid_price + btc_book.ask_price) / 2.0) if btc_book else 0.0
        eth_px = ((eth_book.bid_price + eth_book.ask_price) / 2.0) if eth_book else 0.0

        return {
            "ts_ms": int(time.time() * 1000),
            "tefeci_profit": round(tefeci_profit, 2),
            "total_debt_owed": round(total_debt_owed, 2),
            "total_trader_equity": round(total_trader_equity, 2),
            "total_unrealized_pnl": round(total_unrealized, 2),
            "btc_price": round(btc_px, 2),
            "eth_price": round(eth_px, 2),
        }

    async def _equity_snapshot_loop(self) -> None:
        await asyncio.sleep(3)
        while not self._stop_event.is_set():
            try:
                metrics = self._compute_equity_metrics()
                if metrics["btc_price"] > 0:
                    await self.ledger.sync.insert_row("equity_snapshots", metrics)
                    self._snapshot_tick += 1
                    if self._snapshot_tick % 20 == 0:
                        await self.ledger.sync.prune_equity_snapshots(keep_last=160)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Error writing equity snapshot")
            await asyncio.sleep(5)

    async def _health_handler(self, _request: web.Request) -> web.Response:
        now = time.monotonic()
        recent = sum(1 for ts in self.msg_timestamps if now - ts <= 60.0)
        healthy = recent >= 10
        status = 200 if healthy else 503
        return web.json_response(
            {
                "status": "ok" if healthy else "degraded",
                "messages_last_60s": recent,
                "open_positions": len(self.positions),
                "active_debts": sum(
                    1 for d in self.ledger.debts.values() if d.status in ("aktif", "gecikti")
                ),
                "supabase_connected": self.ledger.sync.connected,
                "symbols": list(self.symbols),
                "feed": self.feed.health().as_dict(),
            },
            status=status,
            headers={"Access-Control-Allow-Origin": "*"},
        )

    def _credit_for(self, trader_id: str):
        """T-ILH-01: kapanış verisinden kredi notu (tick başına değil, istem anında)."""
        trader = self.trader_map.get(trader_id)
        pnls = [t.pnl for t in (trader.trade_history if trader else [])]
        streak = consecutive_losses(pnls)
        return evaluate_credit(
            win_count=self.win_counts.get(trader_id, 0),
            loss_count=self.loss_counts.get(trader_id, 0),
            total_pnl=self.realized_pnl.get(trader_id, 0.0),
            consecutive_losses=streak,
        )

    async def _credit_handler(self, _request: web.Request) -> web.Response:
        rows = []
        for trader in self.traders:
            credit = self._credit_for(trader.trader_id)
            rows.append(
                {
                    "trader_id": trader.trader_id,
                    "nickname": trader.nickname,
                    "rating": credit.rating,
                    "collection_rate_pct": credit.collection_rate_pct,
                    "win_rate_pct": credit.win_rate_pct,
                    "reason": credit.reason,
                    "label": describe_credit(credit),
                }
            )
        return web.json_response(
            {"credit": rows}, headers={"Access-Control-Allow-Origin": "*"}
        )

    async def _state_handler(self, _request: web.Request) -> web.Response:
        return web.json_response(
            {
                "traders": [self._trader_to_db_row(t) for t in self.traders],
                "debts": [d.to_db_row() for d in self.ledger.debts.values()],
                "positions": [self._position_to_db_row(p) for p in self.positions.values()],
                "metrics": self._compute_equity_metrics(),
            },
            headers={"Access-Control-Allow-Origin": "*"},
        )

    async def _bootstrap_state(self) -> None:
        """Restore existing Supabase traders/debts or seed fresh mahalle state."""
        existing_traders = await self.ledger.sync.fetch_all("traders")
        existing_by_id = {r["id"]: r for r in existing_traders}
        for t in self.traders:
            row = existing_by_id.get(t.trader_id)
            if row:
                self.balances[t.trader_id] = float(row.get("balance", 1000.0))
                self.initial_balances[t.trader_id] = float(row.get("initial_balance", 1000.0))
                self.realized_pnl[t.trader_id] = float(row.get("realized_pnl", 0.0))
                self.win_counts[t.trader_id] = int(row.get("win_count", 0))
                self.loss_counts[t.trader_id] = int(row.get("loss_count", 0))
                self.liq_counts[t.trader_id] = int(row.get("liquidation_count", 0))
                t.mood = str(row.get("mood", "focused"))
                t.fear_trades_remaining = int(row.get("fear_trades_remaining", 0))
                self.last_signals[t.trader_id] = str(row.get("last_signal") or "Canlı piyasa dinleniyor...")
            await self._sync_trader(t.trader_id)

        existing_debts = await self.ledger.sync.fetch_all("debts")
        active_existing = [d for d in existing_debts if d.get("status") in ("aktif", "gecikti")]
        if active_existing:
            now_ms = int(time.time() * 1000)
            for row in active_existing:
                rec = DebtRecord(
                    debt_id=str(row["id"]),
                    trader_id=str(row["trader_id"]),
                    principal=float(row["principal"]),
                    initial_principal=float(row.get("initial_principal") or row["principal"]),
                    interest_rate=float(row["interest_rate"]),
                    compounding_period_s=int(row.get("compounding_period_s", 120)),
                    due_date_ms=int(row["due_date_ms"]),
                    status=row["status"],
                    last_compounded_ms=now_ms,
                    total_repaid=float(row.get("total_repaid", 0.0)),
                    enforcer_count=int(row.get("enforcer_count", 0)),
                )
                self.ledger.debts[rec.debt_id] = rec
            logger.info("[LEDGER] Restored %d active debts from Supabase", len(active_existing))
        else:
            for t in self.traders:
                prof = INITIAL_DEBT_PROFILES.get(
                    t.trader_id, {"principal": 1000.0, "rate": 0.08, "period_s": 120, "duration_s": 600}
                )
                debt = await self.ledger.issue_debt(
                    trader_id=t.trader_id,
                    principal=prof["principal"],
                    interest_rate=prof["rate"],
                    compounding_period_s=prof["period_s"],
                    duration_s=prof["duration_s"],
                )
                logger.info("[LEDGER] Seeded debt for %s ($%.0f @ %.0f%%)", t.nickname, debt.principal, debt.interest_rate * 100)

        await self.ledger.sync.insert_event(
            "SYSTEM",
            "tefeci",
            "TEFECİ Faz 2 Motoru aktif! Binance Futures (BTC, ETH, SOL) canlı bağlandı.",
        )

    async def _checkpoint_state(self) -> None:
        logger.info(
            "[SHUTDOWN] Checkpointing %d open positions and %d debts to Supabase...",
            len(self.positions),
            len(self.ledger.debts),
        )
        for pos in self.positions.values():
            await self.ledger.sync.upsert_table("positions", self._position_to_db_row(pos, status="open"))
        for debt in self.ledger.debts.values():
            await self.ledger.sync.upsert_table("debts", debt.to_db_row())
        for t in self.traders:
            await self._sync_trader(t.trader_id)

    async def _engine_lease_loop(self) -> None:
        """Kilidi 15 sn'de bir yenile (TTL 45 sn).

        Yenileme başarısız olursa (kilit başkasına geçti / DB hatası) motor
        YAZMAYI BIRAKIR: bileşik faizin ikinci bir yazıcıyla çakışmasındansa
        oyunun birkaç saniye durması yeğdir.
        """
        assert self.engine_owner is not None
        while not self._stop_event.is_set():
            await asyncio.sleep(15)
            if self._stop_event.is_set():
                return
            if not await self.ledger.sync.claim_engine_lease(self.engine_owner):
                logger.error(
                    "[LEASE] Kilit yenilenemedi — motor durduruluyor (çift yazma koruması)."
                )
                self._stop_event.set()
                return

    async def run(self, max_runtime_s: Optional[float] = None) -> None:
        if self.engine_owner and not await self.ledger.sync.claim_engine_lease(self.engine_owner):
            logger.warning(
                "[LEASE] Motor kilidi başkasında — bu run oyun mantığını BAŞLATMIYOR. "
                "Diğer motor çalışıyor; çift bileşik faiz riski yok."
            )
            await self.ledger.sync.close()
            return

        if self.engine_owner:
            logger.info("[LEASE] Motor kilidi alındı: %s", self.engine_owner)

        await self._bootstrap_state()
        await self._load_tefeci_state()
        await self._restore_risk_memory()

        app = web.Application()
        app.router.add_get("/health", self._health_handler)
        app.router.add_get("/api/state", self._state_handler)
        app.router.add_get("/api/credit", self._credit_handler)
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "0.0.0.0", self.health_port)
        await site.start()
        logger.info("[HEALTH] /health endpoint listening on 0.0.0.0:%d", self.health_port)

        loop = asyncio.get_running_loop()
        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                loop.add_signal_handler(sig, self._stop_event.set)
            except NotImplementedError:
                pass

        try:
            async with asyncio.TaskGroup() as tg:
                if self.engine_owner:
                    tg.create_task(self._engine_lease_loop())
                tg.create_task(self.feed.run())
                tg.create_task(self._oi_and_ledger_loop())
                tg.create_task(self._command_consumer_loop())
                tg.create_task(self._equity_snapshot_loop())
                for trader in self.traders:
                    tg.create_task(self._trader_supervisor(trader))

                if max_runtime_s is not None:
                    await asyncio.sleep(max_runtime_s)
                    self._stop_event.set()
                else:
                    await self._stop_event.wait()

                self.feed.stop()
                raise asyncio.CancelledError()
        except (asyncio.CancelledError, KeyboardInterrupt):
            pass
        finally:
            await self._checkpoint_state()
            if self.engine_owner:
                await self.ledger.sync.release_engine_lease(self.engine_owner)
                logger.info("[LEASE] Motor kilidi bırakıldı: %s", self.engine_owner)
            await runner.cleanup()
            await self.rest.close()
            await self.ledger.sync.close()


async def main() -> None:
    _load_dotenv()
    runtime = os.getenv("WORKER_MAX_RUNTIME_S")
    max_s = float(runtime) if runtime else None
    worker = TefeciWorker(symbols=("btcusdt", "ethusdt", "solusdt"))
    await worker.run(max_runtime_s=max_s)


if __name__ == "__main__":
    asyncio.run(main())
