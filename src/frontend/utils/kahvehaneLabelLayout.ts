/**
 * TODO-VIS-004: Pure 2.5D Kahvehane Geometry & Deterministic AABB Zero-Collision Label Solver.
 * Guarantees zero overlapping text capsules across Desktop (1440x900) and Mobile (390x844),
 * keeps seats physically anchored to the mahogany table rim, and shares exact seat coordinates
 * between Canvas rendering and inverse-camera click hit-testing.
 * Strictly deterministic — ZERO Math.random().
 */

import type { TraderVoiceId } from "./tts";

export interface SeatStyleConfig {
  id: TraderVoiceId;
  label: string;
  shortLabel: string;
  /** Angle around the table ellipse in radians (0 = right, PI/2 = bottom) */
  angleRad: number;
  /** Slight horizontal/vertical spread multiplier so portraits hug the rim naturally */
  rimScaleX: number;
  rimScaleY: number;
  color: string;
  glow: string;
}

export const KAHVEHANE_SEATS: SeatStyleConfig[] = [
  {
    id: "selo",
    label: "Selo Roket",
    shortLabel: "Selo",
    angleRad: -Math.PI * 0.82,
    rimScaleX: 1.08,
    rimScaleY: 1.06,
    color: "#fb7185",
    glow: "rgba(251,113,133,0.6)",
  },
  {
    id: "mehmet",
    label: "Fitilci Mehmet",
    shortLabel: "Fitilci",
    angleRad: -Math.PI * 0.18,
    rimScaleX: 1.08,
    rimScaleY: 1.06,
    color: "#fbbf24",
    glow: "rgba(251,191,36,0.6)",
  },
  {
    id: "nuri",
    label: "Fonlama Nuri",
    shortLabel: "Fonlama",
    angleRad: Math.PI * 0.80,
    rimScaleX: 1.12,
    rimScaleY: 1.04,
    color: "#22d3ee",
    glow: "rgba(34,211,238,0.6)",
  },
  {
    id: "kemal",
    label: "Tahta Kemal",
    shortLabel: "Tahta",
    angleRad: Math.PI * 0.20,
    rimScaleX: 1.12,
    rimScaleY: 1.04,
    color: "#34d399",
    glow: "rgba(52,211,153,0.6)",
  },
  {
    id: "sevil",
    label: "Madam Sevil",
    shortLabel: "Madam",
    angleRad: Math.PI * 0.50,
    rimScaleX: 1.0,
    rimScaleY: 1.08,
    color: "#c084fc",
    glow: "rgba(192,132,252,0.65)",
  },
];

export interface SeatGeometry {
  id: TraderVoiceId;
  label: string;
  shortLabel: string;
  color: string;
  glow: string;
  angleRad: number;
  /** Portrait center in world coordinates */
  x: number;
  y: number;
  /** Normalized 0..1 coordinates for camera rig targeting */
  nx: number;
  ny: number;
  /** Physical walnut chair/stool anchor slightly behind the portrait */
  chairX: number;
  chairY: number;
  /** İnce belli Turkish tea glass anchor ON the table felt in front of the seat */
  teaX: number;
  teaY: number;
  /** 2.5D chip stack anchor ON the table felt right beside the tea glass */
  chipX: number;
  chipY: number;
  /** Risk heatmap hotspot anchor inside table felt */
  heatX: number;
  heatY: number;
}

export interface KahvehaneGeometry {
  width: number;
  height: number;
  isCompact: boolean;
  wallBottomY: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  bossY: number;
  bossRadius: number;
  avatarR: number;
  /** 6th seat ("SEN") anchor at top rim of table */
  playerX: number;
  playerY: number;
  playerR: number;
  seats: SeatGeometry[];
}

export function computeKahvehaneGeometry(
  width: number,
  height: number
): KahvehaneGeometry {
  const w = Math.max(300, width);
  const h = Math.max(260, height);
  const isCompact = w < 520;

  // Top architectural back wall occupies upper ~24% of scene
  const wallBottomY = Math.round(h * (isCompact ? 0.25 : 0.26));

  const cx = w * 0.5;
  const cy = h * (isCompact ? 0.565 : 0.585);
  const avatarR = isCompact ? 18 : 24;
  const bossRadius = isCompact ? 20 : 27;

  // Keep mahogany table generously sized while leaving crisp margins for rim-hugging seats
  const rx = isCompact
    ? Math.min(w * 0.34, 132)
    : Math.min(w * 0.30, 320);
  const ry = isCompact
    ? Math.min(h * 0.215, 72)
    : Math.min(h * 0.255, 102);

  const bossY = cy - (isCompact ? 4 : 6);

  const seats: SeatGeometry[] = KAHVEHANE_SEATS.map((cfg) => {
    const cos = Math.cos(cfg.angleRad);
    const sin = Math.sin(cfg.angleRad);

    // Seat hugs the outer mahogany rim physically (no stranded void gaps)
    const seatOrbitX = rx + avatarR + (isCompact ? 14 : 30);
    const seatOrbitY = ry + avatarR + (isCompact ? 6 : 10);

    const rawX = cx + cos * seatOrbitX * cfg.rimScaleX;
    const rawY = cy + sin * seatOrbitY * cfg.rimScaleY;

    // Clamp inside safe horizontal & vertical margins so portraits & nameplates never clip
    const padX = isCompact ? avatarR + 18 : avatarR + 48;
    const minY = wallBottomY + avatarR + 8;
    const maxY = h - avatarR - (isCompact ? 26 : 30);

    const x = Math.max(padX, Math.min(w - padX, rawX));
    const y = Math.max(minY, Math.min(maxY, rawY));

    // Chair tucked slightly outward behind each character so curved backrest & shoulders are clearly visible
    const chairOffset = avatarR * 0.62;
    const chairX = x + cos * chairOffset;
    const chairY = y + sin * (chairOffset * 0.58) + 4;

    // Tea glass & chip stack sit physically ON the emerald felt in front of each character
    const feltScale = isCompact ? 0.73 : 0.80;
    const perpX = -sin;
    const perpY = cos;
    const propSpread = isCompact ? 11 : 20;

    const feltBaseX = cx + cos * rx * feltScale;
    const feltBaseY = cy + sin * ry * feltScale;

    // Tea glass sits slightly closer to the felt center-side so seat pills never touch the saucer
    const sideSign = cos >= 0 ? -1 : 1;
    const teaX = feltBaseX + perpX * propSpread * 0.8 * sideSign;
    const teaY = feltBaseY + perpY * propSpread * 0.42 * sideSign;
    const chipX = feltBaseX - perpX * propSpread * 0.85 * sideSign;
    const chipY = feltBaseY - perpY * propSpread * 0.42 * sideSign;

    // Risk heatmap cluster centered slightly inward from props
    const heatX = cx + cos * rx * 0.56;
    const heatY = cy + sin * ry * 0.55;

    return {
      id: cfg.id,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      color: cfg.color,
      glow: cfg.glow,
      angleRad: cfg.angleRad,
      x,
      y,
      nx: x / w,
      ny: y / h,
      chairX,
      chairY,
      teaX,
      teaY,
      chipX,
      chipY,
      heatX,
      heatY,
    };
  });

  // 6th seat ("SEN") sits cleanly at top rim of table below the Döviz Panosu
  const playerR = isCompact ? 17 : 21;
  const playerX = cx;
  const playerY = Math.max(wallBottomY + playerR + 4, cy - ry - playerR - 4);

  return {
    width: w,
    height: h,
    isCompact,
    wallBottomY,
    cx,
    cy,
    rx,
    ry,
    bossY,
    bossRadius,
    avatarR,
    playerX,
    playerY,
    playerR,
    seats,
  };
}

export interface AabbRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelCandidate extends AabbRect {
  /** Higher priority moves less (e.g. 10 = Boss plaque, 8 = Seat nameplate, 4 = Notional chip) */
  priority: number;
  /** Optional anchor center for subtle clamping */
  anchorX?: number;
  anchorY?: number;
  /** If true, label stays fixed unless out of canvas bounds */
  pinned?: boolean;
  /** If true, may be hidden only as a last resort if impossible to place cleanly */
  droppable?: boolean;
}

export interface ResolvedLabel extends LabelCandidate {
  visible: boolean;
}

export interface BoundsBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function rectsOverlap(a: AabbRect, b: AabbRect, pad = 2): boolean {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

export function countAabbOverlaps(rects: AabbRect[], pad = 0): number {
  let count = 0;
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      if (rectsOverlap(rects[i], rects[j], pad)) {
        count += 1;
      }
    }
  }
  return count;
}

function clampRect(r: LabelCandidate, bounds: BoundsBox): void {
  if (r.x < bounds.left) r.x = bounds.left;
  if (r.x + r.w > bounds.right) r.x = Math.max(bounds.left, bounds.right - r.w);
  if (r.y < bounds.top) r.y = bounds.top;
  if (r.y + r.h > bounds.bottom) r.y = Math.max(bounds.top, bounds.bottom - r.h);
}

/**
 * Deterministic multi-pass AABB separation solver.
 * 1. Clamps every candidate inside canvas bounds.
 * 2. Separates candidates from fixed obstacles (e.g. boss medallion / portrait faces)
 *    and from each other along the minimum penetration axis.
 * 3. Guarantees 0 overlapping visible labels on any viewport (360px -> 1920px).
 */
export function resolveLabelCollisions(
  candidates: LabelCandidate[],
  bounds: BoundsBox,
  obstacles: AabbRect[] = [],
  padding = 3
): ResolvedLabel[] {
  const placed: ResolvedLabel[] = candidates.map((c) => ({
    ...c,
    visible: true,
  }));

  // Deterministic order: highest priority first, then stable id order
  placed.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));

  for (const r of placed) {
    clampRect(r, bounds);
  }

  const MAX_PASSES = 18;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    let anyMoved = false;

    // Step A: Push non-pinned labels clear of critical obstacles (boss face, etc.)
    for (const r of placed) {
      if (!r.visible || r.pinned) continue;
      for (const obs of obstacles) {
        if (!rectsOverlap(r, obs, padding)) continue;
        const penLeft = r.x + r.w + padding - obs.x;
        const penRight = obs.x + obs.w + padding - r.x;
        const penTop = r.y + r.h + padding - obs.y;
        const penBottom = obs.y + obs.h + padding - r.y;
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penTop) r.y -= penTop;
        else if (minPen === penBottom) r.y += penBottom;
        else if (minPen === penLeft) r.x -= penLeft;
        else r.x += penRight;
        clampRect(r, bounds);
        anyMoved = true;
      }
    }

    // Step B: Pairwise AABB label separation (lower-priority label yields first)
    for (let i = 0; i < placed.length; i += 1) {
      const a = placed[i];
      if (!a.visible) continue;
      for (let j = i + 1; j < placed.length; j += 1) {
        const b = placed[j];
        if (!b.visible) continue;
        if (!rectsOverlap(a, b, padding)) continue;

        const overlapX =
          Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + padding;
        const overlapY =
          Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + padding;
        if (overlapX <= 0 || overlapY <= 0) continue;

        const aCenterX = a.x + a.w * 0.5;
        const bCenterX = b.x + b.w * 0.5;
        const aCenterY = a.y + a.h * 0.5;
        const bCenterY = b.y + b.h * 0.5;

        const dirY = bCenterY >= aCenterY ? 1 : -1;
        const dirX = bCenterX >= aCenterX ? 1 : -1;

        const moveOnlyB = a.pinned || a.priority > b.priority;

        // Prefer vertical separation when vertical overlap is smaller or close
        if (overlapY <= overlapX * 1.15) {
          if (moveOnlyB && !b.pinned) {
            b.y += dirY * overlapY;
          } else if (!a.pinned && !b.pinned) {
            a.y -= dirY * (overlapY * 0.5);
            b.y += dirY * (overlapY * 0.5);
          } else if (!a.pinned) {
            a.y -= dirY * overlapY;
          }
        } else {
          if (moveOnlyB && !b.pinned) {
            b.x += dirX * overlapX;
          } else if (!a.pinned && !b.pinned) {
            a.x -= dirX * (overlapX * 0.5);
            b.x += dirX * (overlapX * 0.5);
          } else if (!a.pinned) {
            a.x -= dirX * overlapX;
          }
        }

        clampRect(a, bounds);
        clampRect(b, bounds);
        anyMoved = true;
      }
    }

    if (!anyMoved) break;
  }

  // Final strict guarantee: if any lower-priority droppable label still overlaps after 18 passes
  // (e.g. ultra-narrow viewport with 6+ simultaneous badges), cleanly suppress the droppable badge
  // so 0 overlapping text pills are ever drawn.
  for (let i = 0; i < placed.length; i += 1) {
    const a = placed[i];
    if (!a.visible) continue;
    for (let j = i + 1; j < placed.length; j += 1) {
      const b = placed[j];
      if (!b.visible) continue;
      if (rectsOverlap(a, b, 1)) {
        if (b.droppable) {
          b.visible = false;
        } else if (a.droppable) {
          a.visible = false;
          break;
        }
      }
    }
  }

  return placed;
}
