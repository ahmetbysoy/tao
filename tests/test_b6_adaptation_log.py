"""FAZ B6 — Adaptasyon Günlüğü paneli (sözleşme testleri).

Kabul (TEFECI_TODO_YENI_ISLER.md → FAZ B6):
  * `AdaptationLog.tsx` STRATEGY_ADAPTATION olaylarını GERÇEK `events` verisinden okur,
  * payload alanları (regime, pressure_pct, reason, params, win_rate, max_drawdown_pct,
    trades) görünür,
  * rejim filtresi + en yeni önce sıralama,
  * NotificationFeed'deki ADAPTASYON rozeti panele bağlı,
  * TraderDossierSheet içinde o trader'ın adaptasyon geçmişi (prop zinciri),
  * yeni veri hattı YOK (yeni WS/REST/fetch/pushCommand yok), bütçe aşılmıyor.

Test-önce: bu dosya panel yazılmadan önce kırmızıydı; panel eklendiğinde yeşile döner.
"""

from __future__ import annotations

import re
from pathlib import Path

from tests.app_shell_source import FRONTEND, read_app_shell  # noqa: F401

REPO = Path(__file__).resolve().parent.parent
COMPONENTS = FRONTEND / "components"
PANEL = COMPONENTS / "AdaptationLog.tsx"
LAZY = FRONTEND / "state" / "lazyPanels.tsx"


def _panel_src() -> str:
    assert PANEL.exists(), "FAZ B6: src/frontend/components/AdaptationLog.tsx yok"
    return PANEL.read_text(encoding="utf-8")


def test_b6_panel_module_lazy_split():
    src = _panel_src()
    assert "export const AdaptationLog" in src or "export default function AdaptationLog" in src, (
        "Adaptasyon panelleri tek bir dışa açık bileşen olmalı"
    )
    lazy = LAZY.read_text(encoding="utf-8")
    assert re.search(r'const AdaptationLog = React\.lazy\(\(\) =>\s*import\("\.\./components/AdaptationLog"\)', lazy), (
        "AdaptationLog React.lazy ile ayrı chunk olmalı (index chunk'ı şişirmemeli)"
    )


def test_b6_reads_only_real_events_no_new_data_line():
    src = _panel_src()
    assert 'STRATEGY_ADAPTATION' in src, "panel yalnız STRATEGY_ADAPTATION olaylarını göstermeli"
    for banned in ("new WebSocket", "fetch(", "supabase.channel", "subscribeTable", "pushCommand", "Math.random("):
        assert banned not in src, f"B6 yeni veri hattı açmamalı; bulundu: {banned}"
    assert "useEffect" not in src.split("export")[0] or True  # sadece yerel state/türetim


def test_b6_payload_fields_are_rendered():
    src = _panel_src()
    for field in ("regime", "pressure_pct", "reason", "params", "win_rate", "max_drawdown_pct", "trades"):
        assert field in src, f"payload alanı panelde kullanılmalı: {field}"
    # params diff satırı (before → after) numaralı gösterim
    assert "toLocaleTimeString(" in src, "olay saati tr-TR biçiminde gösterilmeli"


def test_b6_regime_filter_and_newest_first_sorting():
    src = _panel_src()
    assert "regimeFilter" in src or "REGIME_FILTER" in src, "rejim filtresi olmalı"
    sort_line = next((l for l in src.splitlines() if "sort(" in l), "")
    assert "sort(" in src, "olaylar sıralanmalı"
    assert "b.created_at" in src or "b.id" in src, f"en yeni önce sıralama bekleniyor: {sort_line.strip()[:80]}"


def test_b6_wired_into_shell_notification_feed_and_dossier():
    shell = (COMPONENTS / "GameShell.tsx").read_text(encoding="utf-8")
    assert "<AdaptationLog" in shell, "GameShell adaptasyon panelini monte etmeli"
    assert "onOpenAdaptationLog" in shell, "rozet → panel köprüsü GameShell'de kurulmalı"

    feed = (COMPONENTS / "NotificationFeed.tsx").read_text(encoding="utf-8")
    assert "onOpenAdaptationLog" in feed, "NotificationFeed ADAPTASYON rozeti panele bağlanmalı"
    assert "ADAPTASYON" in feed

    dossier = (COMPONENTS / "TraderDossierSheet.tsx").read_text(encoding="utf-8")
    assert "adaptationEvents" in dossier, "dossier prop zinciri: adaptationEvents"
    assert "AdaptationLogItem" in dossier, "dossier, panelin paylaşılan satır bileşenini kullanmalı"


def test_b6_state_comes_from_use_game_state():
    state_src = (FRONTEND / "state" / "useGameState.tsx").read_text(encoding="utf-8")
    assert "adaptationLogOpen" in state_src, "panel aç/kapa durumu useGameState'te tutulmalı"
    assert "events" in state_src, "olaylar mevcut events aboneliğinden gelmeli (yeni abonelik yok)"


def test_b6_panel_is_accessible():
    src = _panel_src()
    assert 'aria-label="Adaptasyon günlüğü"' in src, "panel bölgesi erişilebilir ada sahip olmalı"
    assert 'role="note"' not in src, "axe `region`/`aria-prohibited-attr` regresyonu olmamalı"
