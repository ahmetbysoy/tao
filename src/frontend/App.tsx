import React, { Suspense } from "react";
import { GameShell } from "./state/lazyPanels";
import HeroScreen from "./components/HeroScreen";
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
