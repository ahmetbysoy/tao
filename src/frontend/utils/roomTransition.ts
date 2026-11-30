import type { Variants } from "framer-motion";
import type { NavTab } from "../components/BottomNav";
import { ROOM_ORDER } from "./roomThemes";

export type RoomDirection = 1 | -1;

export const ROOM_TRANSITION_OFFSET_PX = 24;
export const ROOM_TRANSITION_EXIT_OFFSET_PX = 18;
export const ROOM_TRANSITION_DURATION_S = 0.21;
export const ROOM_TRANSITION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ViewTransitionLike {
  finished: Promise<void>;
  ready?: Promise<void>;
  skipTransition?: () => void;
}

type StartViewTransitionFn = (
  updateCallback: () => void | Promise<void>
) => ViewTransitionLike;

function getStartViewTransition(): StartViewTransitionFn | null {
  if (typeof document === "undefined") return null;
  const candidate = (document as unknown as { startViewTransition?: StartViewTransitionFn })
    .startViewTransition;
  return typeof candidate === "function" ? candidate.bind(document) : null;
}

let activeVtToken = 0;

/**
 * Computes spatial navigation direction based on ROOM_ORDER index delta.
 * Moving forward (e.g. ODA 01 -> ODA 02) returns +1 (incoming enters from the right).
 * Moving backward (e.g. ODA 04 -> ODA 02) returns -1 (incoming enters from the left).
 */
export function computeRoomDirection(from: NavTab, to: NavTab): RoomDirection {
  const fromIdx = ROOM_ORDER.indexOf(from);
  const toIdx = ROOM_ORDER.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return 1;
  return toIdx < fromIdx ? -1 : 1;
}

export function isPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function supportsViewTransitions(): boolean {
  return getStartViewTransition() !== null;
}

export function createRoomStageVariants(reducedMotion: boolean): Variants {
  return {
    initial: (dir: RoomDirection) =>
      reducedMotion
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: (dir >= 0 ? 1 : -1) * ROOM_TRANSITION_OFFSET_PX },
    animate: { opacity: 1, x: 0 },
    exit: (dir: RoomDirection) =>
      reducedMotion
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: (dir >= 0 ? 1 : -1) * -ROOM_TRANSITION_EXIT_OFFSET_PX },
  };
}

export function getRoomStageTransition(reducedMotion: boolean) {
  if (reducedMotion) {
    return { duration: 0.001 };
  }
  return {
    duration: ROOM_TRANSITION_DURATION_S,
    ease: ROOM_TRANSITION_EASE,
  };
}

export interface RunRoomViewTransitionParams {
  direction: RoomDirection;
  stageEl: HTMLElement | null;
  reducedMotion?: boolean;
  commit: (viaViewTransition: boolean) => void;
}

/**
 * Progressive-enhancement wrapper around Same-Document View Transitions API.
 * - Attaches `view-transition-name: tao-room-stage` only during the active 210ms transition
 *   so `position: sticky` inside rooms never loses its containing block during normal browsing.
 * - Under `prefers-reduced-motion: reduce` or unsupported browsers, immediately runs the
 *   standard React/Framer Motion path without invoking `startViewTransition`.
 */
export function runRoomViewTransition({
  direction,
  stageEl,
  reducedMotion = isPrefersReducedMotion(),
  commit,
}: RunRoomViewTransitionParams): boolean {
  const dirAttr = direction > 0 ? "forward" : "backward";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.roomDir = dirAttr;
  }

  const startVT = getStartViewTransition();
  if (reducedMotion || !startVT || typeof document === "undefined" || document.hidden) {
    commit(false);
    return false;
  }

  const token = ++activeVtToken;
  if (stageEl) {
    stageEl.style.viewTransitionName = "tao-room-stage";
  }

  let fallbackTimer: number | null = null;
  const cleanup = () => {
    if (fallbackTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (token === activeVtToken && stageEl) {
      stageEl.style.viewTransitionName = "";
    }
  };

  let committed = false;
  const safeCommit = () => {
    if (committed) return;
    committed = true;
    commit(true);
  };

  try {
    const vt = startVT(safeCommit);
    if (typeof window !== "undefined") {
      fallbackTimer = window.setTimeout(cleanup, 360);
    }
    if (vt && vt.finished && typeof vt.finished.then === "function") {
      vt.finished.then(cleanup, cleanup);
    } else {
      cleanup();
    }
    return true;
  } catch {
    cleanup();
    if (!committed) {
      committed = true;
      commit(false);
    }
    return false;
  }
}
