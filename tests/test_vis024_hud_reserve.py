"""TODO-VIS-024 mobil rötuşu — replay odasında sabit HUD için alt güvenli alan.

Bulgu (2 Aralık 2026, 390x844 mobil emülasyon): sayfa sonuna kaydırıldığında
replay odasının son kartı `bottom=748px`'de bitiyor, konuşan Tefeci HUD'u ise
`bottom-[72px]` konumunda `722..772px` bandını kaplıyor → kartın alt 26px'i
HUD'un altında kalıyor (9.333 px²). `GameShell` kökündeki `pb-24` yalnız alt
nav şeridini (63px) hesaplıyor, HUD bandını değil.

Çözüm: oda sonuna mobilde HUD bandını rezerve eden, `aria-hidden` bir spacer.
Spacer yalnız mobilde görünür (masaüstünde HUD sağ altta, içerik kısa).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOM = REPO / "src" / "frontend" / "rooms" / "RoomReplay.tsx"
SHELL = REPO / "src" / "frontend" / "components" / "GameShell.tsx"

SPACER_RE = re.compile(
    r'<div\s+aria-hidden="true"\s+data-testid="replay-hud-reserve"\s+className="[^"]*h-\[(\d+)px\][^"]*sm:hidden[^"]*"\s*/>'
)


def _read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def test_replay_room_reserves_mobile_hud_band():
    src = _read(ROOM)
    m = SPACER_RE.search(src)
    assert m, (
        "RoomReplay'de mobil HUD rezerv spacer'ı yok "
        '(aria-hidden + data-testid="replay-hud-reserve" + sm:hidden)'
    )
    height = int(m.group(1))
    assert 80 <= height <= 160, f"spacer yüksekliği {height}px — HUD(50)+nav sınırı için 80-160 aralığı"


def test_spacer_is_last_visual_block_of_the_room():
    src = _read(ROOM)
    idx = src.find("replay-hud-reserve")
    assert idx != -1
    tail = src[idx:]
    # spacer'dan sonra gelen tek şey JSX kapanışları olmalı
    assert "</>" in tail
    assert "<section" not in tail and "<CandleReplay" not in tail, (
        "spacer odanın son içerik bloğu olmalı (sonrasında içerik olmamalı)"
    )


def test_shell_keeps_bottom_nav_clearance():
    src = _read(SHELL)
    assert "pb-24" in src, "GameShell kökündeki alt nav payı (pb-24) korunmalı"
