"""T-ILH-08 (UI) — 3 durumlu veri sağlığı rozeti: CANLI / BAYAT / KOPUK.

Kaynak fikir: `tefeci` reposunda `HeaderBar.tsx` sağlık bilgisini gösteriyordu
ama yalnız gösteriyordu; TAO'da aynı bilgi motorda **karar kapısı**
(`src/backend/health.py`), arayüzde ise **3 durumlu rozet** olur. İkisi aynı
eşiği (8 sn) kullanmalı — biri değişip diğeri unutulursa oyuncu "CANLI" görüp
bayat veriyle karar verir. Bu test o sözleşmeyi kilitler.

Önceki durum: başlıkta yalnız ikili `CANLI / KOPUK` vardı; 8 sn sessizlik
"CANLI" görünmeye devam ediyordu.
"""

from __future__ import annotations

import re
from pathlib import Path

from src.backend.health import STALE_LIMIT_MS

REPO = Path(__file__).resolve().parents[1]
UTIL = REPO / "src" / "frontend" / "utils" / "feedHealth.ts"
HEADER = REPO / "src" / "frontend" / "components" / "TerminalHeader.tsx"


def _read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"//.*", "", text))


def test_frontend_util_exists_and_mirrors_backend_threshold():
    assert UTIL.exists(), "src/frontend/utils/feedHealth.ts eksik"
    src = _read(UTIL)
    m = re.search(r"STALE_LIMIT_MS\s*=\s*([\d_]+)", src)
    assert m, "STALE_LIMIT_MS tanımlı olmalı"
    ts_value = int(m.group(1).replace("_", ""))
    assert ts_value == STALE_LIMIT_MS, (
        f"eşik uyuşmuyor: TS {ts_value} != PY {STALE_LIMIT_MS}"
    )


def test_frontend_util_has_three_states_and_stale_wins():
    src = _flat(_read(UTIL))
    for state in ("CONNECTED", "RECONNECTING", "STALE"):
        assert state in src, f"{state} durumu yok"
    # Kullanıcıya görünen üç Türkçe etiket tek kaynakta (util) tanımlı
    for label in ("CANLI", "BAYAT", "KOPUK"):
        assert f'label: "{label}"' in src, f"{label} etiketi util'de yok"
    # bayat kontrolü bağlantıdan sonra, yaş karşılaştırması ile
    assert re.search(r"ageMs > STALE_LIMIT_MS", src), "bayat eşiği karşılaştırması yok"


def test_header_uses_three_state_badge_instead_of_binary():
    src = _flat(_read(HEADER))
    assert "feedHealth" in src or "evaluateFeedHealth" in src, "başlık yeni yardımcıyı kullanmıyor"
    # Etiket metni util'den gelir (tek kaynak): başlık kendi metnini yazmaz
    assert "feedHealth.label" in src, "rozet etiketi yardımcıdan okunmuyor"
    assert re.search(r'binanceConnected \? "CANLI" : "KOPUK"', src) is None, (
        "ikili CANLI/KOPUK kaldırılmalı — 3 durumlu rozet kullanılmalı"
    )


def test_badge_exposes_accessible_description():
    src = _flat(_read(HEADER))
    assert "aria-label" in src
    # durum rozeti ekran okuyucuya açıklama vermeli
    assert re.search(r"aria-label=\{[^}]*[Hh]ealth", src), "rozet için aria-label yok"
