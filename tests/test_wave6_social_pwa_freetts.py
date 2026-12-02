"""Wave 6 Regression Guard Suite:
- Free Zero-API-Key Dynamic Turkish TTS (`tefeci-tts` v2 `free_google_tr` + `tts-cache` + Web Audio character detune)
- Wave 6A: Multiplayer Kahvehane Realtime Chat, Golden Sealed Weekly #1 Card & 60s Live-Price Senet Düellosu
- Wave 6B: Mobile PWA Service Worker (`public/sw.js`), A2HS install prompt & Local Notification Center
"""

import re
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "src" / "frontend"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    src = re.sub(r"//.*", "", src)
    return src


def test_wave6_free_dynamic_turkish_tts():
    edge = (ROOT / "supabase" / "functions" / "tefeci-tts" / "index.ts").read_text(encoding="utf-8")
    orch = (FRONTEND / "utils" / "voiceOrchestrator.ts").read_text(encoding="utf-8")
    studio = (FRONTEND / "components" / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8")

    assert "free_google_tr" in edge
    assert "synthesizeFreeGoogleTr" in edge
    assert "tts-cache" in edge
    assert "FREE_DYNAMIC_DETUNE_CENTS" in orch
    assert "detune.value = detuneCents" in orch
    assert "Ücretsiz Dinamik TR" in studio
    assert "Canlı Anons Testi" in studio


def test_wave6a_kahvehane_social_chat_and_senet_duels():
    social = (FRONTEND / "utils" / "kahvehaneSocial.ts").read_text(encoding="utf-8")
    deck = (FRONTEND / "components" / "KahvehaneSocialDeck.tsx").read_text(encoding="utf-8")
    app = read_app_shell()

    assert '"kahvehane_chat_messages"' in social
    assert '"senet_duels"' in social
    assert "subscribeKahvehaneChat" in social
    assert "subscribeSenetDuels" in social
    assert "createSenetDuel" in social
    assert "acceptSenetDuel" in social
    assert "settleSenetDuel" in social
    assert "Math.random(" not in _strip_comments(social)
    assert "Math.random(" not in _strip_comments(deck)

    assert "Canlı Kahvehane Sohbeti" in deck
    assert "60sn Senet Düellosu" in deck
    assert "Senet Düellosu Aç" in deck
    assert "ALTIN MÜHÜRLÜ LİG #1" in deck
    assert "animate-pulse" not in deck

    assert "<KahvehaneSocialDeck" in app
    hero_idx = app.index("<HeroGate")
    after_hero = app[hero_idx:]
    for hook in ("useState(", "useEffect(", "useMemo(", "useCallback(", "useRef("):
        assert hook not in after_hero, f"Hook {hook} leaked after <HeroGate!"


def test_wave6b_pwa_service_worker_and_notifications():
    sw = (ROOT / "public" / "sw.js").read_text(encoding="utf-8")
    main = (FRONTEND / "main.tsx").read_text(encoding="utf-8")
    pwa = (FRONTEND / "utils" / "pwaNotifications.ts").read_text(encoding="utf-8")
    studio = (FRONTEND / "components" / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8")
    header = (FRONTEND / "components" / "TerminalHeader.tsx").read_text(encoding="utf-8")
    app = read_app_shell()

    assert "CACHE_NAME" in sw
    assert "tefeci-pwa-v1" in sw
    assert "registerPwaServiceWorker()" in main
    assert "beforeinstallprompt" in pwa
    assert "tao_notif_prefs_v1" in pwa
    assert "sendLocalAlert" in pwa
    assert "Math.random(" not in _strip_comments(pwa)

    assert "Mobil PWA Kurulum &amp; Bildirim Merkezi" in studio
    assert "Test Bildirimi" in studio
    assert "Balina Alarmı" in studio
    assert "canInstallPwa" in header
    assert "pwaNotifications.sendLocalAlert(" in app
