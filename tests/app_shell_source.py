"""D2.1 — "App kabuğu" kaynak birleşimi.

D2.1 ile oda JSX'i `src/frontend/App.tsx` içinden çıkarıldı:
  - `src/frontend/rooms/*.tsx`      → odaların görsel yapısı
  - `src/frontend/state/lazyPanels.tsx` → React.lazy panel kayıt defteri

Eski yapısal testler kodu *nerede* tutulduğuna göre değil *var olduğuna* göre
denetliyordu (`app.count("<IsometricKahvehaneCanvas") == 1` gibi). Bu yardımcı,
üç kaynağı deterministik bir sırayla birleştirerek o garantileri aynen korur —
testler silinmedi, yalnızca okuma kapsamı genişletildi. Yeni testler için
`App.tsx`'e özgü bir kural yazılıyorsa doğrudan App.tsx okunmalıdır.
"""

from __future__ import annotations

from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[1] / "src" / "frontend"


def read_app_shell() -> str:
    """App.tsx + lazy panel kayıt defteri + oda modülleri + state/kabuk modüllerinin birleşimi."""
    parts: list[str] = []
    app = FRONTEND / "App.tsx"
    parts.append(f"// ==== {app.name} ====\n{app.read_text(encoding='utf-8')}")
    registry = FRONTEND / "state" / "lazyPanels.tsx"
    if registry.exists():
        parts.append(f"// ==== state/lazyPanels.tsx ====\n{registry.read_text(encoding='utf-8')}")
    for room in sorted((FRONTEND / "rooms").glob("*.tsx")):
        parts.append(f"// ==== rooms/{room.name} ====\n{room.read_text(encoding='utf-8')}")
    # D2.2: state katmanı ve oyun kabuğu App.tsx'ten çıktı ama "App kabuğu" hâlâ bunlar.
    for extra in (
        FRONTEND / "state" / "useGameState.tsx",
        FRONTEND / "components" / "GameShell.tsx",
        FRONTEND / "components" / "HeroScreen.tsx",
    ):
        if extra.exists():
            parts.append(f"// ==== {extra.relative_to(FRONTEND).as_posix()} ====\n{extra.read_text(encoding='utf-8')}")
    return "\n".join(parts)
