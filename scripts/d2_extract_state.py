"""D2.2 — App.tsx state katmanını ve kabuk JSX'ini ayırır (tek seferlik geliştirici aracı).

Girdi: mevcut App.tsx (hook gövdesi + hero bloğu + oyun kabuğu JSX'i).
Çıktı:
  src/frontend/state/useGameState.tsx   → tüm state/effect/handler'lar + `GameState` tipi
  src/frontend/components/HeroScreen.tsx → `!entered` giriş ekranı (index chunk'ta kalır)
  src/frontend/components/GameShell.tsx  → oyun içi kabuk (React.lazy → ayrı chunk)
  src/frontend/App.tsx                 → ~40 satır: hook + iki ekran seçimi
"""
import json, re, subprocess, sys
sys.path.insert(0, 'scripts')
from d2_extract_room import parse_app_imports, probe, rebase, tsc, EXTRA

APP = 'src/frontend/App.tsx'
SRC = open(APP, encoding='utf-8').read()


def import_map(src: str) -> dict[str, str]:
    m = {}
    for mod in re.finditer(
        r'import\s+(?:type\s+)?(?:\{\s*([^}]*)\s*\}|\*\s+as\s+(\w+)|(\w+))\s*(?:,\s*\{([^}]*)\})?\s*from\s*"([^"]+)"',
        src, re.S):
        names = (mod.group(1) or '') + ',' + (mod.group(4) or '')
        default = mod.group(3)
        path = mod.group(5)
        for nm in names.split(','):
            nm = nm.strip()
            if not nm:
                continue
            m[nm.split(' as ')[-1].strip()] = path
        if default:
            m[default] = path
    return m


IMPORTS = import_map(SRC)
IMPORTS.update(EXTRA)


def names_in(a: int, b: int) -> list[str]:
    pr = probe(a, b)
    out = []
    for k, v in sorted(pr.items()):
        if v['file'] != APP:
            continue
        if k in IMPORTS:
            continue
        out.append(k)
    return out


def main() -> None:
    lines = SRC.splitlines(keepends=True)
    # 1 tabanlı: hook gövdesi 205..1491, hero bloğu 1494..1739, kabuk JSX 1740..2209
    hero_start = next(i for i, l in enumerate(lines) if l.strip() == 'if (!entered) {')
    main_return = next(i for i, l in enumerate(lines) if l == '  return (\n' and i > hero_start)
    hook_fn_open = next(i for i, l in enumerate(lines) if l.startswith('export default function App()'))

    hero_close = next(i for i, l in enumerate(lines) if i > hero_start and l == '  }\n')
    hook_body = lines[hook_fn_open + 1:hero_start] + lines[hero_close + 1:main_return]
    hero_block = lines[hero_start:hero_close + 1]
    shell_block = lines[main_return:]

    hero_names = names_in(hero_start + 1, main_return)
    shell_names = names_in(main_return + 1, len(lines))
    returned = sorted(set(hero_names) | set(shell_names))

    # --- useGameState.ts ---------------------------------------------------
    header = ''.join(lines[:hook_fn_open + 1]).replace(
        'export default function App() {',
        'export function useGameState() {')
    ret = '\n  return {\n' + ''.join(f'    {n},\n' for n in returned) + '  };\n}\n\nexport type GameState = ReturnType<typeof useGameState>;\n'
    open('src/frontend/state/useGameState.tsx', 'w', encoding='utf-8').write(header + ''.join(hook_body) + ret)

    # --- HeroScreen.tsx ----------------------------------------------------
    hb = list(hero_block)
    assert hb[0].strip() == 'if (!entered) {'
    hb = hb[1:]
    while hb and hb[-1].strip() == '':
        hb.pop()
    assert hb[-1].strip() == '}', repr(hb[-1])
    hb = hb[:-1]
    hero_jsx = ''.join(hb)
    hero_ded = ''.join((l[2:] if l.startswith('  ') else l) for l in hero_jsx.splitlines(keepends=True))
    destr = ',\n'.join(f'    {n}' for n in hero_names)
    open('src/frontend/components/HeroScreen.tsx', 'w', encoding='utf-8').write(f'''import React from "react";
import type {{ GameState }} from "../state/useGameState";

/**
 * D2.2 — Giriş ekranı (`!entered`). İlk boyamada gerekli olduğu için index chunk'ta kalır.
 * State'e dokunmaz: `useGameState()` çıktısını prop olarak alır.
 */
export default function HeroScreen({{ game }}: {{ game: GameState }}) {{
  const {{
{destr}
  }} = game;

{hero_ded}
}}
''')

    # --- GameShell.tsx -----------------------------------------------------
    sb = list(shell_block)
    while sb and sb[-1].strip() == '':
        sb.pop()
    if sb and sb[-1].strip() == '}':
        sb.pop()
    shell_jsx = ''.join(sb)
    shell_ded = ''.join((l[2:] if l.startswith('  ') else l) for l in shell_jsx.splitlines(keepends=True))
    destr2 = ',\n'.join(f'    {n}' for n in shell_names)
    open('src/frontend/components/GameShell.tsx', 'w', encoding='utf-8').write(f'''import React from "react";
import type {{ GameState }} from "../state/useGameState";

/**
 * D2.2 — Oyun içi kabuk (atmosfer, HUD, odalar, çekmeceler, bildirimler).
 * `entered` olduktan sonra gerekli: React.lazy ile ayrı chunk'a bölünür,
 * giriş ekranının ilk yükünü şişirmez.
 */
export default function GameShell({{ game }}: {{ game: GameState }}) {{
  const {{
{destr2}
  }} = game;

{shell_ded}
}}
''')

    # --- App.tsx -----------------------------------------------------------
    open(APP, 'w', encoding='utf-8').write('''import React, { Suspense } from "react";
import { GameShell } from "./state/lazyPanels";
import { HeroScreen } from "./components/HeroScreen";
import { useGameState } from "./state/useGameState";

/**
 * D2.2 — App artık yalnızca "hangi ekran" sorusunu yanıtlıyor.
 *
 *   useGameState()            → tüm state/effect/handler katmanı (state/useGameState.ts)
 *   <HeroScreen game={…} />   → !entered (index chunk, ilk boyama)
 *   <GameShell  game={…} />   → oyun içi kabuk (React.lazy → ayrı chunk)
 *
 * Kural: buraya yeni state/effect/oda JSX'i EKLENMEZ (D2 kabulü: ≤ 400 satır).
 */
export default function App() {
  const game = useGameState();

  if (!game.entered) {
    return <HeroScreen game={game} />;
  }

  return (
    <Suspense fallback={null}>
      <GameShell game={game} />
    </Suspense>
  );
}
''')
    print(f'[OK] returned={len(returned)} hero={len(hero_names)} shell={len(shell_names)}')


if __name__ == '__main__':
    main()
