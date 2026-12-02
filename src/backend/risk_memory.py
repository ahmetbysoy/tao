"""T-ILH-02 — Risk hafızası: NORMAL / TEMKİNLİ / BUZDA + sembol cooldown.

İlham: `ahmetbysoy/tefeci` → `strategyBrain.ts:47-52` + `tradingEngine.ts:606`.
Orada kayıp serisi trader'ı frenliyordu (1 kayıp → TEMKİNLİ, 2 kayıp → BUZDA)
ve üstüne **60 saniye sembol cooldown'u** ("rövanş yasağı") geliyordu.

TAO'ya uyarlama:
  * Mod, ardışık kayıp sayısından türetilir; kazanç seriyi sıfırlar.
  * Cooldown **kayıptan sonra** ve **sembol bazında** başlar; kazanç cooldown açmaz.
  * Saat dışarıdan enjekte edilir (testlerde `now_ms`), rastgelelik yok.
  * Durum `to_dict()`/`from_dict()` ile taşınabilir → worker `events` tablosuna
    `RISK_MEMORY` anlık görüntüsü yazar, açılışta geri okur (şema değişikliği yok).

Mod tablosu:

| Mod      | Ardışık kayıp | Kaldıraç | Risk bütçesi |
|----------|---------------|----------|--------------|
| NORMAL   | 0             | ×1,00    | %25          |
| TEMKİNLİ | 1             | ×0,70    | %18          |
| BUZDA    | ≥2            | ×0,45    | %12          |
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, Optional, Tuple

NORMAL = "NORMAL"
TEMKINLI = "TEMKİNLİ"
BUZDA = "BUZDA"

#: "Rövanş yasağı": kayıptan sonra aynı sembolde bu süre işlem açılmaz.
COOLDOWN_MS = 60_000

#: Mod → kaldıraç çarpanı.
LEV_MULTIPLIERS: Dict[str, float] = {NORMAL: 1.00, TEMKINLI: 0.70, BUZDA: 0.45}
#: Mod → risk bütçesi (marj üst sınırı, %).
RISK_BUDGET_PCT: Dict[str, int] = {NORMAL: 25, TEMKINLI: 18, BUZDA: 12}


def mode_for(consecutive_losses: int) -> str:
    """Ardışık kayıp sayısından mod (saf)."""
    streak = max(0, int(consecutive_losses))
    if streak >= 2:
        return BUZDA
    if streak == 1:
        return TEMKINLI
    return NORMAL


@dataclass
class RiskMemory:
    """Trader bazlı kayıp serisi ve sembol cooldown hafızası."""

    cooldown_ms: int = COOLDOWN_MS
    _streaks: Dict[str, int] = field(default_factory=dict)
    #: (trader_id, symbol) → cooldown bitiş zamanı (ms)
    _cooldowns: Dict[Tuple[str, str], int] = field(default_factory=dict)

    # -- yazma ---------------------------------------------------------

    def record_result(self, trader_id: str, symbol: str, won: bool, now_ms: int) -> str:
        """Kapanan işlemi hafızaya işler ve yeni modu döndürür."""
        if won:
            self._streaks[trader_id] = 0
        else:
            self._streaks[trader_id] = self._streaks.get(trader_id, 0) + 1
            # Rövanş yasağı: aynı sembolde cooldown başlar.
            self._cooldowns[(trader_id, symbol)] = int(now_ms) + int(self.cooldown_ms)
        return self.mode(trader_id)

    def purge_expired(self, now_ms: int) -> None:
        """Süresi dolmuş cooldown kayıtlarını siler (bellek temizliği)."""
        expired = [key for key, until in self._cooldowns.items() if until <= int(now_ms)]
        for key in expired:
            self._cooldowns.pop(key, None)

    # -- okuma ---------------------------------------------------------

    def consecutive_losses(self, trader_id: str) -> int:
        return self._streaks.get(trader_id, 0)

    def mode(self, trader_id: str) -> str:
        return mode_for(self.consecutive_losses(trader_id))

    def lev_multiplier(self, trader_id: str) -> float:
        return LEV_MULTIPLIERS[self.mode(trader_id)]

    def risk_budget_pct(self, trader_id: str) -> int:
        return RISK_BUDGET_PCT[self.mode(trader_id)]

    def cooldown_until(self, trader_id: str, symbol: str) -> int:
        return int(self._cooldowns.get((trader_id, symbol), 0))

    def cooldown_ms_left(self, trader_id: str, symbol: str, now_ms: int) -> int:
        return max(0, self.cooldown_until(trader_id, symbol) - int(now_ms))

    def is_on_cooldown(self, trader_id: str, symbol: str, now_ms: int) -> bool:
        return self.cooldown_until(trader_id, symbol) > int(now_ms)

    # -- taşıma --------------------------------------------------------

    def snapshot(self, trader_id: str, symbol: str, now_ms: int) -> Dict[str, Any]:
        """UI / olay payload'ı için tek satırlık durum fotoğrafı."""
        mode = self.mode(trader_id)
        return {
            "mode": mode,
            "consecutive_losses": self.consecutive_losses(trader_id),
            "lev_multiplier": LEV_MULTIPLIERS[mode],
            "risk_budget_pct": RISK_BUDGET_PCT[mode],
            "cooldown_ms_left": self.cooldown_ms_left(trader_id, symbol, now_ms),
        }

    def to_dict(self) -> Dict[str, Any]:
        """Kalıcılaştırma için JSON'a hazır hâl."""
        return {
            "cooldown_ms": int(self.cooldown_ms),
            "streaks": dict(self._streaks),
            "cooldowns": [
                {"trader_id": tid, "symbol": sym, "until_ms": until}
                for (tid, sym), until in sorted(self._cooldowns.items())
            ],
        }

    @classmethod
    def from_dict(cls, data: Optional[Dict[str, Any]]) -> "RiskMemory":
        """Bozuk/eksik kaydı tolere ederek geri yükler."""
        mem = cls()
        if not isinstance(data, dict):
            return mem
        try:
            mem.cooldown_ms = int(data.get("cooldown_ms") or COOLDOWN_MS)
        except (TypeError, ValueError):
            mem.cooldown_ms = COOLDOWN_MS
        streaks = data.get("streaks")
        if isinstance(streaks, dict):
            for tid, value in streaks.items():
                try:
                    mem._streaks[str(tid)] = max(0, int(value))
                except (TypeError, ValueError):
                    continue
        cooldowns = data.get("cooldowns")
        if isinstance(cooldowns, list):
            for row in cooldowns:
                if not isinstance(row, dict):
                    continue
                tid = str(row.get("trader_id") or "")
                sym = str(row.get("symbol") or "")
                if not tid or not sym:
                    continue
                try:
                    mem._cooldowns[(tid, sym)] = int(row.get("until_ms") or 0)
                except (TypeError, ValueError):
                    continue
        return mem
