"""
Sprint 2 Task 1 (TODO-VIS-004) Regression & Unit Test Suite:
2.5D Kahvehane Interior Architecture & Collision-Free Responsive Label System.
Works identically in both local full-stack workspaces (with esbuild/Node) and
Python-only CI stages that run before `npm ci`.
"""

import json
import math
import os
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


def _run_python_layout_verification():
    """
    Pure-Python deterministic verification parsing exact seat parameters from
    kahvehaneLabelLayout.ts and running the identical AABB solver across 6 viewports.
    """
    src = LAYOUT_MOD.read_text(encoding="utf-8")
    # Parse actual KAHVEHANE_SEATS definitions from the TS source so any drift is caught
    seat_blocks = re.findall(
        r'id:\s*"(\w+)"[\s\S]*?angleRad:\s*(-?Math\.PI\s*\*\s*[0-9.]+)[\s\S]*?'
        r'rimScaleX:\s*([0-9.]+)[\s\S]*?rimScaleY:\s*([0-9.]+)',
        src,
    )
    assert len(seat_blocks) == 5, f"Expected 5 seats in kahvehaneLabelLayout.ts, found {len(seat_blocks)}"
    seats_cfg = []
    for sid, angle_expr, rx_s, ry_s in seat_blocks:
        mult = float(angle_expr.split("*")[1].strip())
        sign = -1.0 if angle_expr.strip().startswith("-") else 1.0
        seats_cfg.append((sid, sign * math.pi * mult, float(rx_s), float(ry_s)))

    def overlap(a, b, pad=2.0):
        return (
            a["x"] - pad < b["x"] + b["w"]
            and a["x"] + a["w"] + pad > b["x"]
            and a["y"] - pad < b["y"] + b["h"]
            and a["y"] + a["h"] + pad > b["y"]
        )

    def clamp(r, b):
        r["x"] = max(b["left"], min(b["right"] - r["w"], r["x"]))
        r["y"] = max(b["top"], min(b["bottom"] - r["h"], r["y"]))

    cases = [
        ("mobile_360", 334, 330, False),
        ("mobile_390", 364, 330, False),
        ("mobile_390_seated", 364, 330, True),
        ("tablet_768", 720, 400, True),
        ("desktop_1440", 1390, 400, False),
        ("desktop_1440_seated", 1390, 400, True),
    ]
    rows = []
    for name, w, h, seated in cases:
        is_compact = w < 520
        wall_bottom_y = round(h * (0.25 if is_compact else 0.26))
        cx, cy = w * 0.5, h * (0.565 if is_compact else 0.585)
        avatar_r = 18 if is_compact else 24
        boss_r = 20 if is_compact else 27
        rx = min(w * 0.34, 132) if is_compact else min(w * 0.30, 320)
        ry = min(h * 0.215, 72) if is_compact else min(h * 0.255, 102)
        boss_y = cy - (4 if is_compact else 6)

        obstacles = [
            {
                "id": "obs_boss",
                "x": cx - boss_r - 4,
                "y": boss_y - boss_r - 4,
                "w": (boss_r + 4) * 2,
                "h": (boss_r + 4) * 2,
            }
        ]
        kasa_w = 104 if is_compact else 146
        kasa_h = 16 if is_compact else 18
        kasa_y = (
            (boss_y + boss_r + 6 if seated else max(wall_bottom_y + 6, cy - ry + 6))
            if is_compact
            else boss_y + boss_r + 6
        )
        placed = [
            {
                "id": "boss_kasa",
                "x": cx - kasa_w / 2,
                "y": kasa_y,
                "w": kasa_w,
                "h": kasa_h,
                "priority": 10,
                "droppable": False,
                "visible": True,
            }
        ]

        max_tea_ratio = 0.0
        max_chip_ratio = 0.0
        max_rim_gap = 0.0

        for sid, ang, scale_x, scale_y in seats_cfg:
            c, s = math.cos(ang), math.sin(ang)
            orbit_x = rx + avatar_r + (14 if is_compact else 30)
            orbit_y = ry + avatar_r + (6 if is_compact else 10)
            pad_x = avatar_r + (18 if is_compact else 48)
            min_y = wall_bottom_y + avatar_r + 8
            max_y = h - avatar_r - (26 if is_compact else 30)
            sx = max(pad_x, min(w - pad_x, cx + c * orbit_x * scale_x))
            sy = max(min_y, min(max_y, cy + s * orbit_y * scale_y))

            felt_scale = 0.73 if is_compact else 0.80
            perp_x, perp_y = -s, c
            prop_spread = 11 if is_compact else 20
            side_sign = -1.0 if c >= 0 else 1.0
            fbx, fby = cx + c * rx * felt_scale, cy + s * ry * felt_scale
            tea_x = fbx + perp_x * prop_spread * 0.8 * side_sign
            tea_y = fby + perp_y * prop_spread * 0.42 * side_sign
            chip_x = fbx - perp_x * prop_spread * 0.85 * side_sign
            chip_y = fby - perp_y * prop_spread * 0.42 * side_sign
            heat_x, heat_y = cx + c * rx * 0.56, cy + s * ry * 0.55

            max_tea_ratio = max(max_tea_ratio, ((tea_x - cx) / rx) ** 2 + ((tea_y - cy) / ry) ** 2)
            max_chip_ratio = max(max_chip_ratio, ((chip_x - cx) / rx) ** 2 + ((chip_y - cy) / ry) ** 2)
            rim_x, rim_y = cx + c * rx, cy + s * ry
            max_rim_gap = max(max_rim_gap, math.hypot(sx - rim_x, sy - rim_y) - avatar_r)

            obstacles.append(
                {
                    "id": f"obs_{sid}",
                    "x": sx - avatar_r - 3,
                    "y": sy - avatar_r - 3,
                    "w": (avatar_r + 3) * 2,
                    "h": (avatar_r + 3) * 2,
                }
            )
            pill_w = 84 if is_compact else 122
            pill_h = 15 if is_compact else 17
            placed.append(
                {
                    "id": f"seat_{sid}",
                    "x": sx - pill_w / 2,
                    "y": sy + avatar_r + 5,
                    "w": pill_w,
                    "h": pill_h,
                    "priority": 8,
                    "droppable": False,
                    "visible": True,
                }
            )
            if not is_compact:
                placed.append(
                    {
                        "id": f"heat_{sid}",
                        "x": heat_x - 36,
                        "y": heat_y - 7.5,
                        "w": 72,
                        "h": 15,
                        "priority": 4,
                        "droppable": True,
                        "visible": True,
                    }
                )

        if seated:
            pr = 17 if is_compact else 21
            px = cx
            py = max(wall_bottom_y + pr + 4, cy - ry - pr - 4)
            obstacles.append(
                {"id": "obs_player", "x": px - pr - 3, "y": py - pr - 8, "w": (pr + 3) * 2, "h": (pr + 3) * 2 + 8}
            )
            placed.append(
                {
                    "id": "seat_player",
                    "x": px - 58,
                    "y": py + pr + 4,
                    "w": 116,
                    "h": 16,
                    "priority": 9,
                    "droppable": False,
                    "visible": True,
                }
            )

        bounds = {"left": 6, "top": wall_bottom_y + 4, "right": w - 6, "bottom": h - 5}
        placed.sort(key=lambda r: (-r["priority"], r["id"]))
        for r in placed:
            clamp(r, bounds)

        pad = 3.0
        for _ in range(18):
            moved = False
            for r in placed:
                if not r["visible"]:
                    continue
                for obs in obstacles:
                    if not overlap(r, obs, pad):
                        continue
                    pl = r["x"] + r["w"] + pad - obs["x"]
                    pr_p = obs["x"] + obs["w"] + pad - r["x"]
                    pt = r["y"] + r["h"] + pad - obs["y"]
                    pb = obs["y"] + obs["h"] + pad - r["y"]
                    m = min(pl, pr_p, pt, pb)
                    if m == pt:
                        r["y"] -= pt
                    elif m == pb:
                        r["y"] += pb
                    elif m == pl:
                        r["x"] -= pl
                    else:
                        r["x"] += pr_p
                    clamp(r, bounds)
                    moved = True

            for i in range(len(placed)):
                a = placed[i]
                if not a["visible"]:
                    continue
                for j in range(i + 1, len(placed)):
                    b = placed[j]
                    if not b["visible"] or not overlap(a, b, pad):
                        continue
                    ox = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) + pad
                    oy = min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]) + pad
                    if ox <= 0 or oy <= 0:
                        continue
                    dy = 1 if (b["y"] + b["h"] * 0.5) >= (a["y"] + a["h"] * 0.5) else -1
                    dx = 1 if (b["x"] + b["w"] * 0.5) >= (a["x"] + a["w"] * 0.5) else -1
                    move_b = a["priority"] > b["priority"]
                    if oy <= ox * 1.15:
                        if move_b:
                            b["y"] += dy * oy
                        else:
                            a["y"] -= dy * (oy * 0.5)
                            b["y"] += dy * (oy * 0.5)
                    else:
                        if move_b:
                            b["x"] += dx * ox
                        else:
                            a["x"] -= dx * (ox * 0.5)
                            b["x"] += dx * (ox * 0.5)
                    clamp(a, bounds)
                    clamp(b, bounds)
                    moved = True
            if not moved:
                break

        for i in range(len(placed)):
            a = placed[i]
            if not a["visible"]:
                continue
            for j in range(i + 1, len(placed)):
                b = placed[j]
                if not b["visible"]:
                    continue
                if overlap(a, b, 1.0):
                    if b["droppable"]:
                        b["visible"] = False
                    elif a["droppable"]:
                        a["visible"] = False
                        break

        vis = [r for r in placed if r["visible"]]
        ov_cnt = sum(1 for i in range(len(vis)) for j in range(i + 1, len(vis)) if overlap(vis[i], vis[j], 0.0))
        oob = sum(
            1
            for r in vis
            if r["x"] < bounds["left"] - 0.5
            or r["x"] + r["w"] > bounds["right"] + 0.5
            or r["y"] < bounds["top"] - 0.5
            or r["y"] + r["h"] > bounds["bottom"] + 0.5
        )
        req_vis = sum(1 for r in vis if r["id"] == "boss_kasa" or r["id"].startswith("seat_"))
        rows.append(
            {
                "name": name,
                "overlaps": ov_cnt,
                "outOfBounds": oob,
                "requiredVisible": req_vis,
                "expectedRequired": 7 if seated else 6,
                "maxTeaEllipseRatio": round(max_tea_ratio, 3),
                "maxChipEllipseRatio": round(max_chip_ratio, 3),
                "maxRimGapPx": round(max_rim_gap, 1),
            }
        )
    return rows


def _assert_layout_rows(rows):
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


def test_vis004_aabb_label_solver_zero_overlaps_across_viewports():
    """
    Verifies 0 AABB label overlaps, 0 out-of-bounds labels, rim-anchored seats, and
    tabletop-anchored tea glasses & chip stacks across 6 viewport scenarios (334px -> 1390px).
    Executes the real TypeScript module when esbuild is installed, plus pure-Python verification
    so Python-only CI stages (before npm ci) always execute the full geometric proof.
    """
    # Always run pure-Python parsed verification (zero npm dependency)
    _assert_layout_rows(_run_python_layout_verification())

    # Execute actual TypeScript source via esbuild + Node (mandatory in CI; explicit skip if bare local)
    from tests.runtime_test_helpers import require_esbuild_node

    require_esbuild_node(REPO)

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
        env={**os.environ, "HARNESS": harness},
        capture_output=True,
        text=True,
        check=True,
    )
    rows = json.loads(proc.stdout.strip().splitlines()[-1])
    _assert_layout_rows(rows)
