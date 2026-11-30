import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import type { NavTab } from "./BottomNav";
import { ROOM_THEMES } from "../utils/roomThemes";
import {
  createRoomStageVariants,
  getRoomStageTransition,
  isPrefersReducedMotion,
  type RoomDirection,
} from "../utils/roomTransition";

interface RoomTransitionStageProps {
  activeRoom: NavTab;
  direction: RoomDirection;
  transitionSeq: number;
  usingViewTransition: boolean;
  stageRef: React.RefObject<HTMLDivElement>;
  children: React.ReactNode;
}

/**
 * TODO-VIS-013: Spatial Directional Room Transition Stage.
 * - Tracks ROOM_ORDER direction (+1 forward right-to-left, -1 backward left-to-right).
 * - Renders a top room-accent light sweep in ROOM_THEMES[activeRoom].accentHex on room change.
 * - Uses native View Transitions API when supported and active, and falls back seamlessly
 *   to Framer Motion directional AnimatePresence (x: ±24px, 210ms) otherwise.
 * - Cuts instantly with zero translation under prefers-reduced-motion: reduce.
 */
export const RoomTransitionStage: React.FC<RoomTransitionStageProps> = ({
  activeRoom,
  direction,
  transitionSeq,
  usingViewTransition,
  stageRef,
  children,
}) => {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => isPrefersReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const roomTheme = ROOM_THEMES[activeRoom] ?? ROOM_THEMES.market;
  const variants = useMemo(() => createRoomStageVariants(reducedMotion), [reducedMotion]);
  const transition = useMemo(() => getRoomStageTransition(reducedMotion), [reducedMotion]);
  const dirLabel = direction > 0 ? "forward" : "backward";
  const modeLabel = reducedMotion
    ? "reduced"
    : usingViewTransition
    ? "view-transition"
    : "framer-motion";

  return (
    <div
      data-testid="room-transition-shell"
      data-room-stage={activeRoom}
      data-transition-dir={dirLabel}
      data-transition-mode={modeLabel}
      className="relative"
    >
      {/* Top Room-Accent Light Sweep Bar (fires on room change, disabled in reduced-motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mb-1 h-[2px] w-full overflow-hidden rounded-full bg-zinc-900/50"
      >
        <div
          className="absolute inset-0 opacity-30 transition-colors duration-300"
          style={{
            background: `linear-gradient(90deg, transparent, ${roomTheme.accentHex}, transparent)`,
          }}
        />
        {transitionSeq > 0 && !reducedMotion && (
          <m.div
            key={`sweep-${transitionSeq}-${activeRoom}`}
            data-testid="room-transition-sweep"
            data-sweep-room={activeRoom}
            data-sweep-dir={dirLabel}
            initial={{ x: direction > 0 ? "-100%" : "100%", opacity: 0.95 }}
            animate={{ x: direction > 0 ? "100%" : "-100%", opacity: 0 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 left-0 w-2/3 rounded-full"
            style={{
              background: `linear-gradient(90deg, transparent, ${roomTheme.accentHex}, rgba(255,255,255,0.85), ${roomTheme.accentHex}, transparent)`,
              boxShadow: `0 0 12px ${roomTheme.accentHex}`,
            }}
          />
        )}
      </div>

      {/* Stage Container: View-Transition target when active, directional Framer Motion otherwise */}
      <div ref={stageRef} className="tao-room-stage-container">
        {usingViewTransition && !reducedMotion ? (
          <div
            key={activeRoom}
            data-testid="room-stage-panel"
            data-room-panel={activeRoom}
            data-transition-dir={dirLabel}
            className="space-y-5"
          >
            {children}
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <m.div
              key={activeRoom}
              custom={direction}
              variants={variants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={transition}
              data-testid="room-stage-panel"
              data-room-panel={activeRoom}
              data-transition-dir={dirLabel}
              className="space-y-5"
            >
              {children}
            </m.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};
