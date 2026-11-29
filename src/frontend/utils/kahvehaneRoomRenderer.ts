/**
 * TODO-VIS-004: 2.5D Istanbul Underground Kahvehane Interior & Diegetic Tabletop Renderer.
 * - Offscreen-cached static architecture (walnut lambri wainscoting, rain-streaked Bosphorus night
 *   windows, herringbone wood floor, hanging brass pendant lamp fixture, Döviz Panosu frame).
 * - Per-frame lightweight dynamics (window rain streaks, live BTC/ETH/SOL Neon Döviz Panosu,
 *   volumetric brass lantern cone, directional vocal spotlight beam, walnut chairs/stools,
 *   ince belli Turkish tea glasses with curling steam, central brass vault ledger).
 * Strictly deterministic — ZERO Math.random(), ZERO external dependencies.
 */

import type { KahvehaneGeometry, SeatGeometry } from "./kahvehaneLabelLayout";
import type { QualityTier } from "./cinematicDirector";

export interface RoomWindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StaticRoomMeta {
  windows: RoomWindowRect[];
  boardRect: { x: number; y: number; w: number; h: number };
  lanternX: number;
  lanternBulbY: number;
}

function computeRoomFixtures(geom: KahvehaneGeometry): StaticRoomMeta {
  const { width, wallBottomY, isCompact, cx } = geom;

  const boardW = isCompact
    ? Math.min(width - 28, 260)
    : Math.min(width * 0.36, 360);
  const boardH = isCompact ? 20 : 24;
  const boardX = cx - boardW * 0.5;
  const boardY = isCompact ? 7 : 10;

  const winW = isCompact
    ? Math.max(36, Math.min(54, (boardX - 16) * 0.85))
    : Math.min(138, Math.max(78, width * 0.11));
  const winH = Math.max(32, wallBottomY - (isCompact ? 18 : 22));
  const winY = isCompact ? 8 : 11;

  const windows: RoomWindowRect[] = [];
  if (isCompact) {
    // Slim left/right window glow slits flanking the compact board when width allows
    if (boardX > 36) {
      windows.push({ x: 8, y: winY, w: boardX - 16, h: winH });
      windows.push({
        x: boardX + boardW + 8,
        y: winY,
        w: width - (boardX + boardW) - 16,
        h: winH,
      });
    }
  } else {
    const leftWinX = Math.max(24, boardX * 0.42 - winW * 0.5);
    const rightWinX = Math.min(
      width - winW - 24,
      boardX + boardW + (width - (boardX + boardW)) * 0.58 - winW * 0.5
    );
    windows.push({ x: leftWinX, y: winY, w: winW, h: winH });
    windows.push({ x: rightWinX, y: winY, w: winW, h: winH });
  }

  return {
    windows,
    boardRect: { x: boardX, y: boardY, w: boardW, h: boardH },
    lanternX: cx,
    lanternBulbY: boardY + boardH + (isCompact ? 14 : 18),
  };
}

/**
 * Renders the static Istanbul kahvehane architectural backdrop ONCE per resize into an
 * offscreen cache canvas so runtime frames only pay a single fast drawImage blit.
 */
export function renderStaticKahvehaneRoom(
  cacheCanvas: HTMLCanvasElement,
  geom: KahvehaneGeometry,
  dpr: number
): StaticRoomMeta {
  const { width, height, wallBottomY, isCompact, cx } = geom;
  const targetW = Math.max(1, Math.round(width * dpr));
  const targetH = Math.max(1, Math.round(height * dpr));
  if (cacheCanvas.width !== targetW || cacheCanvas.height !== targetH) {
    cacheCanvas.width = targetW;
    cacheCanvas.height = targetH;
  }

  const ctx = cacheCanvas.getContext("2d");
  const meta = computeRoomFixtures(geom);
  if (!ctx) return meta;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Mahogany & Walnut Lambri Back Wall (0 -> wallBottomY)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, wallBottomY);
  wallGrad.addColorStop(0, "#120c08");
  wallGrad.addColorStop(0.55, "#1f140d");
  wallGrad.addColorStop(1, "#140d09");
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, width, wallBottomY);

  // Recessed walnut lambri wood panel moldings across the back wall
  const panelStep = isCompact ? 46 : 64;
  ctx.strokeStyle = "rgba(245, 158, 11, 0.085)";
  ctx.lineWidth = 1;
  for (let px = 12; px < width - 12; px += panelStep) {
    const pw = Math.min(panelStep - 10, width - px - 12);
    if (pw < 18) continue;
    ctx.fillStyle = "rgba(12, 7, 4, 0.36)";
    ctx.fillRect(px, 8, pw, Math.max(16, wallBottomY - 18));
    ctx.strokeRect(px + 0.5, 8.5, pw - 1, Math.max(15, wallBottomY - 19));
  }

  // Brass chair-rail & dark walnut baseboard separating wall from floor
  const railGrad = ctx.createLinearGradient(0, wallBottomY - 5, 0, wallBottomY + 4);
  railGrad.addColorStop(0, "rgba(251, 191, 36, 0.28)");
  railGrad.addColorStop(0.45, "#2a190e");
  railGrad.addColorStop(1, "#090605");
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, wallBottomY - 4, width, 8);

  // 2. Dark Parquet Kahvehane Floor (wallBottomY -> height)
  const floorGrad = ctx.createRadialGradient(
    cx,
    geom.cy,
    24,
    cx,
    geom.cy,
    width * 0.72
  );
  floorGrad.addColorStop(0, "#23170d");
  floorGrad.addColorStop(0.58, "#100c10");
  floorGrad.addColorStop(1, "#060609");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, wallBottomY + 3, width, height - wallBottomY);

  // Perspective hardwood planks receding gently toward the back wall
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, wallBottomY + 3, width, height - wallBottomY);
  ctx.clip();

  ctx.strokeStyle = "rgba(217, 119, 6, 0.06)";
  ctx.lineWidth = 1;
  const vanishX = cx;
  const vanishY = wallBottomY - 90;
  const plankSpacing = isCompact ? 46 : 62;
  for (let bx = -width * 0.4; bx <= width * 1.4; bx += plankSpacing) {
    ctx.beginPath();
    ctx.moveTo(vanishX + (bx - vanishX) * 0.38, wallBottomY + 3);
    ctx.lineTo(bx, height);
    ctx.stroke();
  }
  // Horizontal plank seams getting tighter near the back wall
  for (let row = 0; row < 7; row += 1) {
    const t = Math.pow((row + 1) / 7, 1.45);
    const ry = wallBottomY + 6 + t * (height - wallBottomY - 8);
    ctx.strokeStyle = `rgba(245, 158, 11, ${(0.032 + t * 0.025).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(width, ry);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Arched Rain-Streaked Istanbul Night Windows (Bosphorus blue midnight glow)
  meta.windows.forEach((win) => {
    ctx.save();
    // Outer night glow spill on lambri wall
    const spill = ctx.createRadialGradient(
      win.x + win.w * 0.5,
      win.y + win.h * 0.55,
      4,
      win.x + win.w * 0.5,
      win.y + win.h * 0.55,
      Math.max(win.w, win.h) * 1.15
    );
    spill.addColorStop(0, "rgba(56, 189, 248, 0.16)");
    spill.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = spill;
    ctx.fillRect(win.x - 24, win.y - 10, win.w + 48, win.h + 34);

    // Arched window cutout
    const archR = Math.min(win.w * 0.48, 18);
    ctx.beginPath();
    ctx.roundRect(win.x, win.y, win.w, win.h, [archR, archR, 3, 3]);
    ctx.save();
    ctx.clip();

    // Midnight Istanbul sky gradient
    const sky = ctx.createLinearGradient(win.x, win.y, win.x, win.y + win.h);
    sky.addColorStop(0, "#071426");
    sky.addColorStop(0.58, "#0f294a");
    sky.addColorStop(1, "#1a3c61");
    ctx.fillStyle = sky;
    ctx.fillRect(win.x, win.y, win.w, win.h);

    // Subtle Bosphorus distant dome & minaret silhouette along bottom edge of glass
    ctx.fillStyle = "rgba(5, 10, 20, 0.85)";
    const baseY = win.y + win.h;
    ctx.fillRect(win.x, baseY - 10, win.w, 10);
    // Dome
    ctx.beginPath();
    ctx.arc(win.x + win.w * 0.5, baseY - 9, Math.min(13, win.w * 0.18), Math.PI, 0);
    ctx.fill();
    // Twin slender minarets
    const m1 = win.x + win.w * 0.25;
    const m2 = win.x + win.w * 0.75;
    ctx.fillRect(m1 - 1, baseY - 22, 2.2, 14);
    ctx.fillRect(m2 - 1, baseY - 20, 2.2, 12);

    // Warm distant golden harbor light dots
    ctx.fillStyle = "rgba(251, 191, 36, 0.55)";
    ctx.fillRect(win.x + win.w * 0.34, baseY - 5, 2, 1.5);
    ctx.fillRect(win.x + win.w * 0.62, baseY - 4, 2, 1.5);
    ctx.fillRect(win.x + win.w * 0.48, baseY - 6, 1.8, 1.5);

    // Wooden window mullions (crossbars)
    ctx.strokeStyle = "#2b1a10";
    ctx.lineWidth = isCompact ? 1.8 : 2.4;
    ctx.beginPath();
    ctx.moveTo(win.x + win.w * 0.5, win.y);
    ctx.lineTo(win.x + win.w * 0.5, win.y + win.h);
    ctx.moveTo(win.x, win.y + win.h * 0.56);
    ctx.lineTo(win.x + win.w, win.y + win.h * 0.56);
    ctx.stroke();

    ctx.restore();

    // Brass-trimmed mahogany window frame & sill
    ctx.strokeStyle = "rgba(180, 125, 55, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#362012";
    ctx.fillRect(win.x - 3, win.y + win.h - 1, win.w + 6, 4);
    ctx.restore();
  });

  // 4. Wide Desktop Atmospheric Wall Silhouettes (Copper Semaver left + Vintage Clock right)
  if (width >= 760) {
    // Far-left brass tea semaver silhouette on small wall ledge
    const sx = 34;
    const sy = wallBottomY - 6;
    ctx.save();
    ctx.fillStyle = "rgba(180, 110, 42, 0.28)";
    ctx.strokeStyle = "rgba(251, 191, 36, 0.24)";
    ctx.lineWidth = 1;
    // Shelf
    ctx.fillRect(sx - 16, sy, 32, 3);
    // Semaver urn body + spout + chimney
    ctx.beginPath();
    ctx.roundRect(sx - 8, sy - 24, 16, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(sx - 3, sy - 33, 6, 9);
    // Tiny ember glow at base
    ctx.fillStyle = "rgba(249, 115, 22, 0.55)";
    ctx.fillRect(sx - 4, sy - 5, 8, 2);
    ctx.restore();

    // Far-right vintage kahvehane wall clock silhouette
    const rcx = width - 40;
    const rcy = wallBottomY * 0.48;
    ctx.save();
    ctx.beginPath();
    ctx.arc(rcx, rcy, 13, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(18, 12, 8, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(217, 119, 6, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Clock hands (fixed classic 23:50 night session)
    ctx.strokeStyle = "rgba(253, 230, 138, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx - 3, rcy - 6);
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + 5, rcy - 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Brass-Framed Mount for the Live Neon Döviz Panosu (Top-Center Back Wall)
  const b = meta.boardRect;
  ctx.save();
  ctx.fillStyle = "#080b10";
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.52)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Subtle inner hairline
  ctx.strokeStyle = "rgba(56, 189, 248, 0.2)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 3);
  ctx.stroke();
  ctx.restore();

  // 6. Hanging Brass Ottoman Pendant Lantern Fixture (Top-Center)
  const lx = meta.lanternX;
  const ly = meta.lanternBulbY;
  ctx.save();
  // Chain from Döviz board bottom to lamp hood
  ctx.strokeStyle = "rgba(217, 119, 6, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(lx, b.y + b.h);
  ctx.lineTo(lx, ly - 5);
  ctx.stroke();

  // Brass conical hood
  ctx.beginPath();
  ctx.moveTo(lx - 13, ly + 1);
  ctx.quadraticCurveTo(lx, ly - 9, lx + 13, ly + 1);
  ctx.closePath();
  ctx.fillStyle = "#784915";
  ctx.fill();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Warm glowing filament bulb
  ctx.beginPath();
  ctx.arc(lx, ly + 2.5, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = "#fef08a";
  ctx.fill();
  ctx.restore();

  ctx.restore();
  return meta;
}

/**
 * Draws dynamic animated elements of the room architecture:
 * - Subtle rain streaks on both Istanbul night windows
 * - Live Neon Döviz Panosu reading REAL BTC / ETH / SOL livePrices
 * - Volumetric brass lantern light cone (gentle volatility sway, off on reducedMotion)
 * - Optional directional vocal spotlight beam from lantern onto active speaker
 */
export function drawLiveRoomDynamics(
  ctx: CanvasRenderingContext2D,
  geom: KahvehaneGeometry,
  meta: StaticRoomMeta,
  opts: {
    tick: number;
    quality: QualityTier;
    reducedMotion: boolean;
    livePrices: Record<string, number>;
    netRoomPnl: number;
    activeSpeakerSeat?: { x: number; y: number } | null;
    activeAmp: number;
  }
): void {
  const { tick, quality, reducedMotion, livePrices, netRoomPnl, activeSpeakerSeat, activeAmp } =
    opts;

  // 1. Rain streaks sliding diagonally down both night windows
  if (meta.windows.length > 0) {
    const rainPhase = reducedMotion || quality === "low" ? 0 : tick * 22;
    meta.windows.forEach((win, wIdx) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(win.x + 1, win.y + 1, win.w - 2, win.h - 2, 4);
      ctx.clip();

      ctx.strokeStyle = "rgba(186, 230, 253, 0.24)";
      ctx.lineWidth = 1;
      const dropCount = geom.isCompact ? 5 : 9;
      for (let i = 0; i < dropCount; i += 1) {
        const seedX = ((i * 37 + wIdx * 19) % 100) / 100;
        const seedY = ((i * 53 + wIdx * 29) % 100) / 100;
        const dx = win.x + seedX * win.w;
        const dy = win.y + ((seedY * win.h + rainPhase * (0.7 + (i % 3) * 0.25)) % (win.h + 14)) - 7;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx - 2.2, dy + 8);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // 2. Live Neon Döviz Panosu (REAL Binance Futures BTC / ETH / SOL ticks — zero fake values)
  const b = meta.boardRect;
  const btc = livePrices.BTCUSDT ?? 0;
  const eth = livePrices.ETHUSDT ?? 0;
  const sol = livePrices.SOLUSDT ?? 0;

  ctx.save();
  ctx.font = geom.isCompact
    ? "700 8.5px ui-monospace, SFMono-Regular, monospace"
    : "700 10px ui-monospace, SFMono-Regular, monospace";
  ctx.textBaseline = "middle";
  const midY = b.y + b.h * 0.5 + 0.5;

  const entries = [
    { sym: "BTC", val: btc > 0 ? `$${Math.round(btc).toLocaleString("en-US")}` : "—" },
    { sym: "ETH", val: eth > 0 ? `$${Math.round(eth).toLocaleString("en-US")}` : "—" },
    { sym: "SOL", val: sol > 0 ? `$${sol.toFixed(1)}` : "—" },
  ];

  const colW = b.w / 3;
  entries.forEach((item, idx) => {
    const colCx = b.x + colW * (idx + 0.5);
    ctx.textAlign = "center";
    const labelStr = `${item.sym} ${item.val}`;
    ctx.fillStyle = idx === 0 ? "#fde68a" : idx === 1 ? "#7dd3fc" : "#6ee7b7";
    ctx.fillText(labelStr, colCx, midY);

    if (idx < 2) {
      ctx.strokeStyle = "rgba(245, 158, 11, 0.22)";
      ctx.lineWidth = 1;
      const divX = b.x + colW * (idx + 1);
      ctx.beginPath();
      ctx.moveTo(divX, b.y + 4);
      ctx.lineTo(divX, b.y + b.h - 4);
      ctx.stroke();
    }
  });
  ctx.restore();

  // 3. Hanging Brass Lantern Volumetric Cone (subtle warm light pouring over table felt)
  {
    const sway =
      reducedMotion || quality === "low"
        ? 0
        : Math.sin(tick * 0.9) * (geom.isCompact ? 5 : 11);
    const coneRgb =
      netRoomPnl >= 35
        ? "52, 211, 153"
        : netRoomPnl <= -35
        ? "248, 113, 113"
        : "251, 191, 36";

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const coneGrad = ctx.createLinearGradient(
      meta.lanternX,
      meta.lanternBulbY,
      geom.cx + sway,
      geom.cy + geom.ry * 0.85
    );
    coneGrad.addColorStop(0, `rgba(${coneRgb}, 0.24)`);
    coneGrad.addColorStop(0.45, `rgba(${coneRgb}, 0.08)`);
    coneGrad.addColorStop(1, `rgba(${coneRgb}, 0)`);

    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(meta.lanternX - 10, meta.lanternBulbY + 2);
    ctx.lineTo(meta.lanternX + 10, meta.lanternBulbY + 2);
    ctx.lineTo(geom.cx + geom.rx * 0.92 + sway, geom.cy + geom.ry * 0.72);
    ctx.lineTo(geom.cx - geom.rx * 0.92 + sway, geom.cy + geom.ry * 0.72);
    ctx.closePath();
    ctx.fill();

    // Directional warm spotlight beam toward whoever is actively speaking AI voice
    if (activeSpeakerSeat) {
      const spBeam = ctx.createLinearGradient(
        meta.lanternX,
        meta.lanternBulbY,
        activeSpeakerSeat.x,
        activeSpeakerSeat.y
      );
      const beamA = 0.11 + Math.min(0.14, activeAmp * 0.22);
      spBeam.addColorStop(0, `rgba(253, 224, 71, ${beamA.toFixed(3)})`);
      spBeam.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = spBeam;
      ctx.beginPath();
      ctx.moveTo(meta.lanternX - 5, meta.lanternBulbY + 2);
      ctx.lineTo(meta.lanternX + 5, meta.lanternBulbY + 2);
      ctx.lineTo(activeSpeakerSeat.x + 28, activeSpeakerSeat.y + 12);
      ctx.lineTo(activeSpeakerSeat.x - 28, activeSpeakerSeat.y + 12);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Draws a physical carved walnut kahvehane chair / velvet stool tucked behind/under each seat.
 */
export function drawSeatFurniture(
  ctx: CanvasRenderingContext2D,
  seat: SeatGeometry,
  geom: KahvehaneGeometry,
  isSpeaking: boolean
): void {
  const r = geom.avatarR;
  const cx = seat.chairX;
  const cy = seat.chairY;
  const cos = Math.cos(seat.angleRad);

  ctx.save();
  // Grounded floor drop shadow beneath chair & wooden legs
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.72, r * 1.24, r * 0.46, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
  ctx.fill();

  // Four subtle carved walnut chair legs peeking below the stool seat
  ctx.strokeStyle = "#3a2110";
  ctx.lineWidth = geom.isCompact ? 2 : 2.6;
  const legOffsets = [-0.75, -0.32, 0.32, 0.75];
  for (const lx of legOffsets) {
    ctx.beginPath();
    ctx.moveTo(cx + r * lx, cy + r * 0.25);
    ctx.lineTo(cx + r * lx * 1.06, cy + r * 0.72);
    ctx.stroke();
  }

  // Carved walnut rounded armchair backrest extending visibly behind/around shoulders
  const backGrad = ctx.createLinearGradient(cx, cy - r * 1.15, cx, cy + r * 0.7);
  backGrad.addColorStop(0, "#6b3e1f");
  backGrad.addColorStop(0.45, "#3d2211");
  backGrad.addColorStop(1, "#1c0f08");

  ctx.beginPath();
  ctx.ellipse(cx + cos * 3, cy - 1, r * 1.2, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = backGrad;
  ctx.fill();
  ctx.strokeStyle = isSpeaking
    ? "rgba(253, 224, 71, 0.85)"
    : "rgba(217, 154, 72, 0.62)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Tufted crimson-velvet chair seat cushion visible beneath shoulders
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.28, r * 0.96, r * 0.46, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#5b1623";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Brass upholstery studs along both walnut chair shoulders
  ctx.fillStyle = "rgba(253, 224, 71, 0.75)";
  const studAngles = [-2.55, -2.15, -0.99, -0.59, 0.42, 2.72];
  for (const ang of studAngles) {
    ctx.beginPath();
    ctx.arc(
      cx + cos * 3 + Math.cos(ang) * r * 1.05,
      cy - 1 + Math.sin(ang) * r * 0.78,
      geom.isCompact ? 1.2 : 1.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws an authentic Turkish "ince belli" tea glass on a tiny saucer with demli çay &
 * deterministic curling steam wisps right on the green baize felt in front of a trader.
 */
export function drawTeaGlassWithSteam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  isCompact: boolean,
  animateSteam: boolean,
  phaseOffset: number
): void {
  const s = isCompact ? 0.78 : 1.0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // Soft saucer shadow on emerald baize
  ctx.beginPath();
  ctx.ellipse(0, 3.5, 9.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fill();

  // Tiny porcelain saucer with gold rim
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 8.2, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#d6d3d1";
  ctx.fill();
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Tulip ("ince belli") glass hourglass silhouette
  ctx.beginPath();
  ctx.moveTo(-4.4, -7.5);
  ctx.bezierCurveTo(-3.2, -4.5, -2.5, -2.5, -4.5, 1.5);
  ctx.quadraticCurveTo(0, 3.4, 4.5, 1.5);
  ctx.bezierCurveTo(2.5, -2.5, 3.2, -4.5, 4.4, -7.5);
  ctx.closePath();

  // Deep crimson-amber demli Turkish tea fill
  const teaGrad = ctx.createLinearGradient(0, -7, 0, 2);
  teaGrad.addColorStop(0, "rgba(245, 158, 11, 0.55)");
  teaGrad.addColorStop(0.35, "rgba(185, 28, 28, 0.92)");
  teaGrad.addColorStop(1, "rgba(120, 18, 18, 0.98)");
  ctx.fillStyle = teaGrad;
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Glass rim & specular highlight
  ctx.beginPath();
  ctx.ellipse(0, -7.5, 4.3, 1.4, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Tiny brass tea spoon handle resting on saucer
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(3.5, 2.2);
  ctx.lineTo(8.8, 0.6);
  ctx.stroke();

  // Rising deterministic steam wisps (static soft curl on reducedMotion)
  const t = animateSteam ? tick * 1.4 + phaseOffset : phaseOffset;
  for (let w = 0; w < 2; w += 1) {
    const phase = (t + w * 1.55) % 3.1;
    const progress = phase / 3.1;
    const alpha = Math.sin(progress * Math.PI) * 0.34;
    if (alpha <= 0.02) continue;
    const sway = Math.sin(t * 2.1 + w * 2.3) * 2.4;
    const topY = -9 - progress * 11;
    ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo((w - 0.5) * 2.2, -8.5);
    ctx.quadraticCurveTo(sway, topY + 4, -sway * 0.7, topY);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws Tefeci Reis's antique crimson-leather debt ledger & brass cashbox right beside
 * the central medallion on the emerald table felt.
 */
export function drawCentralBrassLedger(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bossY: number,
  bossRadius: number,
  isCompact: boolean
): void {
  const s = isCompact ? 0.76 : 1.0;

  // Antique crimson leather debt ledger to the left of Tefeci
  ctx.save();
  ctx.translate(cx - bossRadius - (isCompact ? 16 : 24), bossY + 5);
  ctx.scale(s, s);
  ctx.rotate(-0.18);

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(-10, -5, 22, 16);

  ctx.fillStyle = "#5c111d";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-11, -7, 21, 15, 2);
  ctx.fill();
  ctx.stroke();

  // Parchment page edge & brass clasp
  ctx.fillStyle = "#fef3c7";
  ctx.fillRect(-9, 6, 17, 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(6, -1, 4, 3);
  ctx.restore();

  // Small brass cashbox / seal tray to the right of Tefeci
  ctx.save();
  ctx.translate(cx + bossRadius + (isCompact ? 15 : 23), bossY + 6);
  ctx.scale(s, s);
  ctx.rotate(0.14);

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(-9, -4, 19, 13);

  const boxGrad = ctx.createLinearGradient(-9, -6, 9, 7);
  boxGrad.addColorStop(0, "#b45309");
  boxGrad.addColorStop(0.5, "#78350f");
  boxGrad.addColorStop(1, "#451a03");
  ctx.fillStyle = boxGrad;
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-9, -6, 18, 12, 2);
  ctx.fill();
  ctx.stroke();

  // Brass keyhole glint
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(0, 1, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
