"""FAZ C1-C2 — Tefeci ekonomisi: sermaye, itibar ve maliyetli komutlar.

Neden ayrı modül?
    Bu kurallar oyunun *ekonomik sözleşmesi*: komut maliyeti, itibar aralığı,
    RESTRUCTURE/FORGIVE gibi kararların sermayeye etkisi. Worker'ın içine
    gömülürse yalnız "entegrasyon" testiyle ölçülebilir hale gelir; burada
    saf fonksiyonlar olarak tutulduğu için `tests/test_faz_c_tefeci.py`
    DB/worker olmadan her kuralı doğrular.

Sözleşme (docs/review/TEFECI_TODO_YENI_ISLER.md → FAZ C1-C2):
    DOUBLE_INTEREST → itibar -5 (yalnız vade aşımında izinli)
    SEND_ENFORCER   → sermaye -250
    COLLECT_DEBT    → sermaye + tahsil edilen, itibar +2
    ISSUE_DEBT      → sermaye - verilen
    FORCE_CLOSE     → itibar -3
    RESTRUCTURE     → faiz ×0.6, vade ×1.5, anaparanın %10'u kadar teminat
    SEIZE_COLLATERAL→ trader bakiyesinden borç kadar kesinti, borç bire iner
    RESELL_DEBT     → borç devri (itibar -2)
    FORGIVE         → borç silinir (default_loss), itibar +15
    COACH_LIMIT     → max_lev üst sınırı (itibar +1)
    AUDIT_STRATEGY  → ücretsiz, yalnız rapor

Değişmezler:
    * `capital >= 0` — sermaye yetmiyorsa komut REDDEDİLİR, state değişmez.
    * `0 <= reputation <= 100`.
    * Reddedilen komut hiçbir alanı değiştirmez (atomik).
"""

from __future__ import annotations

from src.backend.credit import price_offer

from dataclasses import dataclass, replace
from typing import Dict, Optional

DEFAULT_CAPITAL = 10_000.0
DEFAULT_REPUTATION = 50.0
MAX_REPUTATION = 100.0
MIN_REPUTATION = 0.0

#: RESTRUCTURE sözleşmesi
RESTRUCTURE_RATE_FACTOR = 0.6
RESTRUCTURE_DURATION_FACTOR = 1.5
RESTRUCTURE_COLLATERAL_PCT = 0.10


@dataclass(frozen=True)
class CostRule:
    """Bir komutun ekonomik bedeli."""

    capital_delta: float = 0.0
    reputation_delta: float = 0.0
    #: True → sermaye akışı `amount` ile gelir (tahsilat, teminat, kredi).
    uses_amount: bool = False
    #: True → `amount` sermayeyi artırır (tahsilat/teminat), False → azaltır (kredi).
    amount_is_inflow: bool = True
    #: Yalnız vadesi geçmiş borçta izinli.
    requires_overdue: bool = False
    #: Silinen borç `default_loss` alanına yazılır (FORGIVE).
    records_default_loss: bool = False
    #: False → tutar sermayeyi değiştirmez, yalnız muhasebe alanına yazılır (FORGIVE).
    amount_affects_capital: bool = True

    def describe(self) -> str:
        parts = []
        if self.capital_delta:
            parts.append(f"sermaye {self.capital_delta:+.0f}")
        if self.reputation_delta:
            parts.append(f"itibar {self.reputation_delta:+.0f}")
        if self.uses_amount:
            parts.append("tutar kadar sermaye akışı")
        return ", ".join(parts) or "ücretsiz"


COST_RULES: Dict[str, CostRule] = {
    "DOUBLE_INTEREST": CostRule(reputation_delta=-5.0, requires_overdue=True),
    "SEND_ENFORCER": CostRule(capital_delta=-250.0),
    "COLLECT_DEBT": CostRule(reputation_delta=2.0, uses_amount=True, amount_is_inflow=True),
    "ISSUE_DEBT": CostRule(uses_amount=True, amount_is_inflow=False),
    "FORCE_CLOSE": CostRule(reputation_delta=-3.0),
    "RESTRUCTURE": CostRule(uses_amount=True, amount_is_inflow=True),
    "SEIZE_COLLATERAL": CostRule(reputation_delta=-1.0, uses_amount=True, amount_is_inflow=True),
    "RESELL_DEBT": CostRule(reputation_delta=-2.0),
    "FORGIVE": CostRule(
        reputation_delta=15.0,
        uses_amount=True,
        amount_is_inflow=False,
        amount_affects_capital=False,
        records_default_loss=True,
    ),
    "COACH_LIMIT": CostRule(reputation_delta=1.0),
    "AUDIT_STRATEGY": CostRule(),
}


@dataclass
class TefeciState:
    capital: float = DEFAULT_CAPITAL
    reputation: float = DEFAULT_REPUTATION
    total_lent: float = 0.0
    total_collected: float = 0.0
    default_loss: float = 0.0


@dataclass
class EconomyResult:
    ok: bool
    state: TefeciState
    error: str = ""
    delta_capital: float = 0.0
    delta_reputation: float = 0.0

    def to_row(self) -> Dict[str, float]:
        return {
            "capital": round(self.state.capital, 4),
            "reputation": round(self.state.reputation, 4),
            "total_lent": round(self.state.total_lent, 4),
            "total_collected": round(self.state.total_collected, 4),
            "default_loss": round(self.state.default_loss, 4),
        }


@dataclass(frozen=True)
class RestructureTerms:
    interest_rate: float
    duration_s: int
    collateral: float


def quoted_rate(base_rate: float, rating: str) -> float:
    """T-ILH-01: teklif faizi = kredi notuna göre fiyatlanmış taban faiz.

    İyi not indirim alır (AAA 0,70x), kötü not ceza öder (D 2,00x). Tablo
    `src/backend/credit.py` içinde tek kaynak; burada yalnız uygulanır.
    """
    return price_offer(base_rate, rating)


def clamp_reputation(value: float) -> float:
    return max(MIN_REPUTATION, min(MAX_REPUTATION, float(value)))


def compute_roe(profit: float, capital: float) -> float:
    """Return on equity — tefeci kârı sermayesine oranlanır (C1.3)."""
    if capital <= 0:
        return 0.0
    return float(profit) / float(capital)


def restructure_terms(
    principal: float,
    interest_rate: float,
    duration_s: int,
    trader_balance: float,
) -> RestructureTerms:
    """RESTRUCTURE: faiz ↓, vade ↑, karşılığında trader'dan teminat (C2.2)."""
    collateral_wanted = max(0.0, float(principal)) * RESTRUCTURE_COLLATERAL_PCT
    collateral = min(collateral_wanted, max(0.0, float(trader_balance)))
    return RestructureTerms(
        interest_rate=round(float(interest_rate) * RESTRUCTURE_RATE_FACTOR, 6),
        duration_s=int(round(float(duration_s) * RESTRUCTURE_DURATION_FACTOR)),
        collateral=round(collateral, 4),
    )


def apply_command(
    state: TefeciState,
    command: str,
    *,
    amount: float = 0.0,
    overdue: bool = False,
) -> EconomyResult:
    """Komutun sermaye/itibar etkisini uygular; reddederse state'i DEĞİŞTİRMEZ."""
    rule = COST_RULES.get(command)
    if rule is None:
        # Bilinmeyen komut ekonomiyi etkilemez (A3: komut reddi worker'da).
        return EconomyResult(ok=True, state=replace(state))

    if rule.requires_overdue and not overdue:
        return EconomyResult(
            ok=False,
            state=replace(state),
            error=f"{command} yalnız vadesi geçmiş borçta kullanılabilir",
        )

    amount = max(0.0, float(amount))
    capital = state.capital + rule.capital_delta
    reputation = state.reputation + rule.reputation_delta
    total_lent = state.total_lent
    total_collected = state.total_collected
    default_loss = state.default_loss

    if rule.uses_amount and rule.amount_affects_capital:
        if rule.amount_is_inflow:
            capital += amount
        else:
            capital -= amount

    if capital < 0:
        return EconomyResult(
            ok=False,
            state=replace(state),
            error=f"Yetersiz sermaye: {command} için ${-capital:,.2f} daha gerekiyor",
        )

    if rule.records_default_loss:
        default_loss += amount
    if command == "COLLECT_DEBT":
        total_collected += amount
    if command == "ISSUE_DEBT":
        total_lent += amount

    new_state = TefeciState(
        capital=round(max(0.0, capital), 4),
        reputation=round(clamp_reputation(reputation), 4),
        total_lent=round(total_lent, 4),
        total_collected=round(total_collected, 4),
        default_loss=round(default_loss, 4),
    )
    return EconomyResult(
        ok=True,
        state=new_state,
        delta_capital=round(new_state.capital - state.capital, 4),
        delta_reputation=round(new_state.reputation - state.reputation, 4),
    )


def command_cost_hint(command: str) -> str:
    """UI için kısa maliyet metni (panel/rozet)."""
    rule = COST_RULES.get(command)
    return rule.describe() if rule else "bilinmiyor"


def parse_state(row: Optional[Dict[str, object]]) -> TefeciState:
    """DB satırı → TefeciState (eksik/bozuk alanlarda varsayılana döner)."""
    if not row:
        return TefeciState()

    def num(key: str, fallback: float) -> float:
        try:
            value = float(row.get(key))  # type: ignore[arg-type]
        except (TypeError, ValueError):
            return fallback
        return value if value == value else fallback  # NaN koruması

    return TefeciState(
        capital=max(0.0, num("capital", DEFAULT_CAPITAL)),
        reputation=clamp_reputation(num("reputation", DEFAULT_REPUTATION)),
        total_lent=max(0.0, num("total_lent", 0.0)),
        total_collected=max(0.0, num("total_collected", 0.0)),
        default_loss=max(0.0, num("default_loss", 0.0)),
    )
