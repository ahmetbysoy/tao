"""
Sprint 2 Task 1 (TODO-VIS-004) Regression & Unit Test Suite:
2.5D Kahvehane Interior Architecture & Collision-Free Responsive Label System.
"""

import json
import re
import subprocess
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "src" / "frontend"
ISO_CANVAS = FRONTEND / "components" / "IsometricKahvehaneCanvas.tsx"
LAYOUT_MOD = FRONTEND / "utils" / "kahvehaneLabelLayout.ts"
ROOM_MOD = FRONTEND / "utils" / "kahvehaneRoomRenderer.ts"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis004_files_exist_and_zero_math_random():
    for path in (ISO_CANVAS, LAYOUT_MOD, ROOM_MOD):
        assert path.exists(), f"Missing TODO-VIS-004 module: {path}"
        cleaned = _strip_comments(path.read_text(encoding="utf-8"))
        assert "Math.random(" not in cleaned, f"Forbidden Math.random( in {path.name}"


def test_vis004_interior_architecture_and_diegetic_props_wired():
    room_src = ROOM_MOD.read_text(encoding="utf-8")
    iso_src = ISO_CANVAS.read_text(encoding="utf-8")

    # Offscreen static room cache + architectural elements
    assert "renderStaticKahvehaneRoom" in room_src
    assert "renderStaticKahvehaneRoom" in iso_src
    assert "staticRoomCanvasRef" in iso_src
    assert "drawLiveRoomDynamics" in room_src
    assert "drawLiveRoomDynamics" in iso_src

    # Live BTC/ETH/SOL Neon Döviz Panosu using real livePrices
    assert "livePrices.BTCUSDT" in room_src
    assert "livePrices.ETHUSDT" in room_src
    assert "livePrices.SOLUSDT" in room_src

    # Walnut chairs, ince belli Turkish tea glasses with steam, central brass ledger, volumetric cone
    assert "drawSeatFurniture" in room_src and "drawSeatFurniture" in iso_src
    assert "drawTeaGlassWithSteam" in room_src and "drawTeaGlassWithSteam" in iso_src
    assert "drawCentralBrassLedger" in room_src and "drawCentralBrassLedger" in iso_src
    assert 'globalCompositeOperation = "lighter"' in room_src

    # prefers-reduced-motion respected & unified layout shared with inverse-matrix click handler
    assert "prefers-reduced-motion: reduce" in iso_src
    assert "computeKahvehaneGeometry" in iso_src
    assert "resolveLabelCollisions" in iso_src
    assert "countAabbOverlaps" in iso_src


def test_vis004_aabb_label_solver_zero_overlaps_across_viewports():
    """
    Executes the TypeScript kahvehaneLabelLayout module via Node/esbuild across 5 viewport sizes
    (360px -> 1440px, with and without 6th player seat) and asserts 0 AABB overlaps, 0 out-of-bounds
    labels, rim-anchored seats, and tabletop-anchored tea glasses & chip stacks.
    """
    harness = r"""
import {
  computeKahvehaneGeometry,
  resolveLabelCollisions,
  countAabbOverlaps,
} from "./src/frontend/utils/kahvehaneLabelLayout.ts";

const cases = [
  { name: "mobile_360", w: 334, h: 330, seated: false },
  { name: "mobile_390", w: 364, h: 330, seated: false },
  { name: "mobile_390_seated", w: 364, h: 330, seated: true },
  { name: "tablet_768", w: 720, h: 400, seated: true },
  { name: "desktop_1440", w: 1390, h: 400, seated: false },
  { name: "desktop_1440_seated", w: 1390, h: 400, seated: true },
];

const results = [];
for (const c of cases) {
  const geom = computeKahvehaneGeometry(c.w, c.h);
  const candidates = [];
  const obstacles = [
    {
      id: "obs_boss",
      x: geom.cx - geom.bossRadius - 4,
      y: geom.bossY - geom.bossRadius - 4,
      w: (geom.bossRadius + 4) * 2,
      h: (geom.bossRadius + 4) * 2,
    },
  ];

  const kasaW = geom.isCompact ? 104 : 146;
  const kasaH = geom.isCompact ? 16 : 18;
  const kasaY = geom.isCompact
    ? c.seated
      ? geom.bossY + geom.bossRadius + 6
      : Math.max(geom.wallBottomY + 6, geom.cy - geom.ry + 6)
    : geom.bossY + geom.bossRadius + 6;
  candidates.push({
    id: "boss_kasa",
    x: geom.cx - kasaW / 2,
    y: kasaY,
    w: kasaW,
    h: kasaH,
    priority: 10,
  });

  let maxTeaEllipseRatio = 0;
  let maxChipEllipseRatio = 0;
  let maxRimGapPx = 0;

  for (const s of geom.seats) {
    obstacles.push({
      id: "obs_" + s.id,
      x: s.x - geom.avatarR - 3,
      y: s.y - geom.avatarR - 3,
      w: (geom.avatarR + 3) * 2,
      h: (geom.avatarR + 3) * 2,
    });

    const pillW = geom.isCompact ? 84 : 122;
    const pillH = geom.isCompact ? 15 : 17;
    candidates.push({
      id: "seat_" + s.id,
      x: s.x - pillW / 2,
      y: s.y + geom.avatarR + 5,
      w: pillW,
      h: pillH,
      priority: 8,
    });

    if (!geom.isCompact) {
      candidates.push({
        id: "heat_" + s.id,
        x: s.heatX - 36,
        y: s.heatY - 7.5,
        w: 72,
        h: 15,
        priority: 4,
        droppable: true,
      });
    }

    const teaRatio =
      Math.pow((s.teaX - geom.cx) / geom.rx, 2) +
      Math.pow((s.teaY - geom.cy) / geom.ry, 2);
    const chipRatio =
      Math.pow((s.chipX - geom.cx) / geom.rx, 2) +
      Math.pow((s.chipY - geom.cy) / geom.ry, 2);
    maxTeaEllipseRatio = Math.max(maxTeaEllipseRatio, teaRatio);
    maxChipEllipseRatio = Math.max(maxChipEllipseRatio, chipRatio);

    // Distance from seat portrait to closest point along its ellipse ray
    const rimX = geom.cx + Math.cos(s.angleRad) * geom.rx;
    const rimY = geom.cy + Math.sin(s.angleRad) * geom.ry;
    const gap = Math.hypot(s.x - rimX, s.y - rimY) - geom.avatarR;
    maxRimGapPx = Math.max(maxRimGapPx, gap);
  }

  if (c.seated) {
    obstacles.push({
      id: "obs_player",
      x: geom.playerX - geom.playerR - 3,
      y: geom.playerY - geom.playerR - 8,
      w: (geom.playerR + 3) * 2,
      h: (geom.playerR + 3) * 2 + 8,
    });
    candidates.push({
      id: "seat_player",
      x: geom.playerX - 58,
      y: geom.playerY + geom.playerR + 4,
      w: 116,
      h: 16,
      priority: 9,
    });
  }

  const bounds = { left: 6, top: geom.wallBottomY + 4, right: c.w - 6, bottom: c.h - 5 };
  const resolved = resolveLabelCollisions(candidates, bounds, obstacles, 3);
  const visible = resolved.filter((r) => r.visible);
  const overlaps = countAabbOverlaps(visible, 0);
  const outOfBounds = visible.filter(
    (r) => r.x < bounds.left - 0.5 || r.x + r.w > bounds.right + 0.5 || r.y < bounds.top - 0.5 || r.y + r.h > bounds.bottom + 0.5
  ).length;
  const requiredVisible = visible.filter((r) => r.id === "boss_kasa" || r.id.startsWith("seat_")).length;

  results.push({
    name: c.name,
    overlaps,
    outOfBounds,
    visibleCount: visible.length,
    requiredVisible,
    expectedRequired: c.seated ? 7 : 6,
    maxTeaEllipseRatio: Number(maxTeaEllipseRatio.toFixed(3)),
    maxChipEllipseRatio: Number(maxChipEllipseRatio.toFixed(3)),
    maxRimGapPx: Number(maxRimGapPx.toFixed(1)),
  });
}

console.log(JSON.stringify(results));
"""
    cmd = (
        "node --input-type=module -e '"
        "import esbuild from \"esbuild\";"
        "const out = await esbuild.build({"
        "  stdin: { contents: process.env.HARNESS, resolveDir: process.cwd(), loader: \"ts\" },"
        "  bundle: true, write: false, format: \"esm\", platform: \"node\""
        "});"
        "const mod = await import(\"data:text/javascript;base64,\" + Buffer.from(out.outputFiles[0].text).toString(\"base64\"));"
        "void mod;'"
    )
    proc = subprocess.run(
        ["bash", "-lc", cmd],
        cwd=str(REPO),
        env={**__import__("os").environ, "HARNESS": harness},
        capture_output=True,
        text=True,
        check=True,
    )
    rows = json.loads(proc.stdout.strip().splitlines()[-1])
    for row in rows:
        assert row["overlaps"] == 0, f"{row['name']} has overlapping labels: {row}"
        assert row["outOfBounds"] == 0, f"{row['name']} has out-of-bounds labels: {row}"
        assert row["requiredVisible"] == row["expectedRequired"], (
            f"{row['name']} dropped required seat/boss label: {row}"
        )
        assert row["maxTeaEllipseRatio"] <= 1.0, (
            f"{row['name']} tea glass escaped table felt: {row}"
        )
        assert row["maxChipEllipseRatio"] <= 1.0, (
            f"{row['name']} chip stack escaped table felt: {row}"
        )
        assert row["maxRimGapPx"] <= 72, (
            f"{row['name']} seat is stranded too far from table rim: {row}"
        )
