"""Sprint 2 · TODO-VIS-015 Regression Suite (Static + Node Mock Web Audio + Real Chromium).

Covers:
1. 5-room adaptive procedural ambient soundscape (`ambientAudio.ts` v2):
   - Distinct acoustic profiles for ODA 01..05 (`market`, `traders`, `fitil`, `debts`, `replay`)
   - Clickless 600ms crossfade via Web Audio `setTargetAtTime` (`tau = 0.20s`)
   - Active 10s Fitil round tension boost (`setFitilActive`)
2. Automatic `-8dB` (`40%`, `DUCK_GAIN_RATIO = 0.4`) voice ducking via `voiceBus.subscribe`:
   - 180ms attack (`tau = 0.06s`), 450ms release (`tau = 0.15s`), isolated from user volume slider
3. Zero-battery `document.hidden` visibility handling:
   - Suspends `AudioContext` on hidden tab and resumes cleanly on visible tab
4. Default OFF user preference persisted in `localStorage`, zero `Math.random(`, zero audio files,
   zero new npm deps.
5. Procedural foley (`playRoomTransition`, `playFuseSizzle`, `playTapeClick`) in `sfx.ts` while
   preserving existing `TODO-VIS-010` `playWaxSealStamp` without duplication.
6. Real Chromium + React 18 `AudioVisualSettingsSheet` runtime test verifying OFF default,
   Studio toggle, 5-room profile UI + 5-bar acoustic level meter, live `-8dB` ducking, and
   `document.hidden` AudioContext suspend.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from runtime_test_helpers import require_esbuild_and_playwright
from tests.app_shell_source import read_app_shell  # D2.2: state + kabuk modülleri

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis015_structure_foley_deduplication_and_zero_assets():
    amb_raw = (UTILS / "ambientAudio.ts").read_text(encoding="utf-8")
    amb = _strip_comments(amb_raw)
    sfx_raw = (UTILS / "sfx.ts").read_text(encoding="utf-8")
    sfx = _strip_comments(sfx_raw)
    app = _strip_comments(read_app_shell())
    fitil = _strip_comments((COMPONENTS / "FitilAvi.tsx").read_text(encoding="utf-8"))
    replay = _strip_comments((COMPONENTS / "CandleReplay.tsx").read_text(encoding="utf-8"))
    studio = _strip_comments((COMPONENTS / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8"))

    # 1. ambientAudio.ts invariants & 5 rooms + ducking + visibility suspend
    for token in (
        "ROOM_AMBIENT_PROFILES",
        "AMBIENT_ROOM_ORDER",
        "AMBIENT_CROSSFADE_MS = 600",
        "DUCK_GAIN_RATIO = 0.4",
        "DUCK_ATTACK_MS = 180",
        "DUCK_RELEASE_MS = 450",
        "voiceBus.subscribe(",
        "visibilitychange",
        "syncVisibility(",
        "setTargetAtTime(",
        ".suspend()",
        "setRoom(",
        "setFitilActive(",
        "getAcousticLevels(",
        "mulberry32",
        "tao_ambient_audio_on_v1",
        "tao_ambient_audio_vol_v1",
        "storedVol !== null",
        "triggerTeaGlassClink",
        "resumeIfEnabled",
    ):
        assert token in amb, f"ambientAudio.ts missing required token: {token}"

    for room in ("market", "traders", "fitil", "debts", "replay"):
        assert f"{room}:" in amb, f"ambientAudio.ts missing room profile: {room}"

    # Zero Math.random and zero external audio URLs in ambientAudio.ts & sfx.ts
    for name, code in (("ambientAudio.ts", amb), ("sfx.ts", sfx)):
        assert "Math.random(" not in code, f"{name} must not call Math.random()"
        for forbidden in (".mp3", ".wav", ".ogg", ".m4a", "new Audio("):
            assert forbidden not in code, f"{name} must remain 100% procedural Web Audio (found {forbidden})"

    # 2. sfx.ts: playWaxSealStamp MUST exist exactly once (not duplicated) + 3 new procedural foley fns
    wax_matches = re.findall(r"export\s+function\s+playWaxSealStamp\s*\(", sfx)
    assert len(wax_matches) == 1, f"playWaxSealStamp must exist exactly once (found {len(wax_matches)})"
    for fn_name in ("playRoomTransition", "playFuseSizzle", "playTapeClick"):
        matches = re.findall(rf"export\s+function\s+{fn_name}\s*\(", sfx)
        assert len(matches) == 1, f"sfx.ts must export {fn_name} exactly once"
    assert "document.hidden" in sfx, "sfx.ts should guard/suspend on document.hidden"

    # 3. App, FitilAvi, CandleReplay, AudioVisualSettingsSheet wiring
    assert 'import("../utils/ambientAudio")' in app, "App.tsx must lazy-split ambientAudio out of entry chunk"
    assert 'from "./utils/ambientAudio"' not in app, "App.tsx must not statically import ambientAudio eagerly"
    assert "setRoom(" in app
    assert "playRoomTransition(" in app
    assert "ambientAudio.resumeIfEnabled()" in app
    hero_idx = app.index("<HeroGate")
    for hook in ("useState(", "useEffect(", "useMemo(", "useCallback(", "useRef("):
        assert hook not in app[hero_idx:], f"Hook {hook} leaked after <HeroGate!"

    assert "ambientAudio.setFitilActive(" in fitil
    assert "playFuseSizzle(" in fitil
    assert "playTapeClick(" in replay

    for token in (
        'data-testid="ambient-room-profile"',
        'data-testid="ambient-level-meter"',
        'data-testid="ambient-level-bar"',
        'data-testid="ambient-ducking-badge"',
        'data-testid="ambient-room-strip"',
        'data-testid="ambient-toggle-btn"',
    ):
        assert token in studio, f"AudioVisualSettingsSheet.tsx missing {token}"
    assert "animate-pulse" not in studio

    # 4. Zero new npm dependencies
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert len(pkg.get("dependencies", {})) <= 9, f"Unexpected npm deps: {pkg.get('dependencies')}"


def test_vis015_ci_bundle_budget_gate_enforced():
    workflow = (ROOT / ".github" / "workflows" / "ruthless-deploy.yml").read_text(encoding="utf-8")
    budget_script = ROOT / "scripts" / "check_bundle_budget.mjs"
    assert budget_script.is_file(), "scripts/check_bundle_budget.mjs must exist"
    assert "node scripts/check_bundle_budget.mjs" in workflow, (
        "CI workflow must enforce main JS gzip budget via scripts/check_bundle_budget.mjs"
    )
    build_idx = workflow.index("npm run build")
    gate_idx = workflow.index("node scripts/check_bundle_budget.mjs")
    assert gate_idx > build_idx, "Bundle budget gate must run right after npm run build"

    # Prove budget gate genuinely FAILS on >72 kB gzip and PASSES on <=72 kB gzip
    with tempfile.TemporaryDirectory(prefix="vis015_budget_") as tmpdir:
        tmp = Path(tmpdir)
        ok_dir = tmp / "ok"
        ok_dir.mkdir()
        (ok_dir / "index-TEST01.js").write_bytes(b"console.log('ok');\n" * 100)
        res_ok = subprocess.run(
            ["node", str(budget_script), str(ok_dir)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert res_ok.returncode == 0, f"Budget script should pass small chunk: {res_ok.stdout} {res_ok.stderr}"
        assert "[BUDGET] PASS" in res_ok.stdout

        # Incompressible pseudo-random bytes via deterministic LCG -> >72,000 B even after gzip
        over_dir = tmp / "over"
        over_dir.mkdir()
        state = 0x12345678
        buf = bytearray(90_000)
        for i in range(len(buf)):
            state = (1664525 * state + 1013904223) & 0xFFFFFFFF
            buf[i] = (state >> 24) & 0xFF
        (over_dir / "index-OVER99.js").write_bytes(bytes(buf))
        res_fail = subprocess.run(
            ["node", str(budget_script), str(over_dir)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert res_fail.returncode != 0, "Budget script MUST exit non-zero when index-*.js gzip > 72.00 kB"
        assert "[BUDGET] FAIL" in res_fail.stderr

    # If local dist/assets already exists, also verify the real built entry chunk passes <= 72.00 kB
    dist_assets = ROOT / "dist" / "assets"
    if dist_assets.is_dir() and list(dist_assets.glob("index-*.js")):
        res_real = subprocess.run(
            ["node", str(budget_script), str(dist_assets)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert res_real.returncode == 0, f"Real dist/assets/index-*.js exceeded 72 kB gzip:\n{res_real.stdout}\n{res_real.stderr}"


def test_vis015_ambient_profiles_ducking_and_foley_in_node():
    esbuild_bin = require_esbuild_and_playwright(ROOT)

    with tempfile.TemporaryDirectory(prefix="vis015_node_") as tmpdir:
        tmp = Path(tmpdir)
        entry = tmp / "test_entry.ts"
        bundle = tmp / "bundle.cjs"

        entry.write_text(
            f"""
import {{
  ambientAudio,
  AMBIENT_CROSSFADE_MS,
  AMBIENT_CROSSFADE_TAU_S,
  AMBIENT_ROOM_ORDER,
  DUCK_ATTACK_TAU_S,
  DUCK_GAIN_RATIO,
  DUCK_RELEASE_TAU_S,
  ROOM_AMBIENT_PROFILES,
}} from {(UTILS / "ambientAudio.ts").as_posix()!r};
import {{ voiceBus }} from {(UTILS / "voiceBus.ts").as_posix()!r};
import {{
  playFuseSizzle,
  playRoomTransition,
  playTapeClick,
  playWaxSealStamp,
  setSfxEnabled,
}} from {(UTILS / "sfx.ts").as_posix()!r};

export {{
  ambientAudio,
  AMBIENT_CROSSFADE_MS,
  AMBIENT_CROSSFADE_TAU_S,
  AMBIENT_ROOM_ORDER,
  DUCK_ATTACK_TAU_S,
  DUCK_GAIN_RATIO,
  DUCK_RELEASE_TAU_S,
  ROOM_AMBIENT_PROFILES,
  voiceBus,
  playFuseSizzle,
  playRoomTransition,
  playTapeClick,
  playWaxSealStamp,
  setSfxEnabled,
}};
""",
            encoding="utf-8",
        )

        subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--platform=node",
                "--format=cjs",
                f"--outfile={bundle}",
            ],
            cwd=str(ROOT),
            check=True,
            capture_output=True,
            text=True,
        )

        runner = tmp / "run.js"
        runner.write_text(
            r"""
const assert = require("assert");

// Mock browser globals BEFORE requiring ambientAudio so constructor runs cleanly
const storage = new Map();
const docListeners = new Map();
const mockDoc = {
  hidden: false,
  addEventListener(type, fn) {
    if (!docListeners.has(type)) docListeners.set(type, new Set());
    docListeners.get(type).add(fn);
  },
  dispatchEvent(evt) {
    const set = docListeners.get(evt.type);
    if (set) set.forEach((fn) => fn(evt));
  },
};

const createdContexts = [];

class MockAudioParam {
  constructor(name, initVal = 0) {
    this.name = name;
    this.value = initVal;
    this.calls = [];
  }
  setValueAtTime(v, t) {
    this.value = v;
    this.calls.push({ op: "setValueAtTime", v, t });
  }
  exponentialRampToValueAtTime(v, t) {
    this.value = v;
    this.calls.push({ op: "expRamp", v, t });
  }
  linearRampToValueAtTime(v, t) {
    this.value = v;
    this.calls.push({ op: "linRamp", v, t });
  }
  setTargetAtTime(v, t, tau) {
    this.value = v;
    this.calls.push({ op: "setTargetAtTime", v, t, tau });
  }
}

class MockNode {
  constructor(kind) {
    this.kind = kind;
    this.connections = [];
    this.disconnected = false;
  }
  connect(dest) {
    this.connections.push(dest);
    return dest;
  }
  disconnect() {
    this.disconnected = true;
  }
}

class MockAudioContext {
  constructor() {
    this.sampleRate = 48000;
    this.currentTime = 1.0;
    this.state = "running";
    this.destination = new MockNode("destination");
    this.gains = [];
    this.filters = [];
    this.oscillators = [];
    this.bufferSources = [];
    this.analysers = [];
    this.suspendCalls = 0;
    this.resumeCalls = 0;
    createdContexts.push(this);
  }
  suspend() {
    this.suspendCalls += 1;
    this.state = "suspended";
    return Promise.resolve();
  }
  resume() {
    this.resumeCalls += 1;
    this.state = "running";
    return Promise.resolve();
  }
  createGain() {
    const n = new MockNode("gain");
    n.gain = new MockAudioParam("gain", 1);
    this.gains.push(n);
    return n;
  }
  createBiquadFilter() {
    const n = new MockNode("filter");
    n.type = "lowpass";
    n.frequency = new MockAudioParam("frequency", 350);
    n.Q = new MockAudioParam("Q", 1);
    this.filters.push(n);
    return n;
  }
  createOscillator() {
    const n = new MockNode("osc");
    n.type = "sine";
    n.frequency = new MockAudioParam("frequency", 440);
    n.started = false;
    n.stopped = false;
    n.start = () => { n.started = true; };
    n.stop = () => { n.stopped = true; };
    this.oscillators.push(n);
    return n;
  }
  createBuffer(channels, length, sampleRate) {
    const arr = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: () => arr,
    };
  }
  createBufferSource() {
    const n = new MockNode("bufferSource");
    n.buffer = null;
    n.loop = false;
    n.started = false;
    n.stopped = false;
    n.start = () => { n.started = true; };
    n.stop = () => { n.stopped = true; };
    this.bufferSources.push(n);
    return n;
  }
  createAnalyser() {
    const n = new MockNode("analyser");
    n.fftSize = 64;
    n.frequencyBinCount = 32;
    n.smoothingTimeConstant = 0.8;
    n.getByteFrequencyData = (arr) => arr.fill(0);
    this.analysers.push(n);
    return n;
  }
}

global.document = mockDoc;
global.window = {
  AudioContext: MockAudioContext,
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
  setInterval: () => 123,
  clearInterval: () => {},
};
global.performance = { now: () => 1000 };

const mod = require("./bundle.cjs");
const {
  ambientAudio,
  AMBIENT_CROSSFADE_MS,
  AMBIENT_CROSSFADE_TAU_S,
  AMBIENT_ROOM_ORDER,
  DUCK_ATTACK_TAU_S,
  DUCK_GAIN_RATIO,
  DUCK_RELEASE_TAU_S,
  ROOM_AMBIENT_PROFILES,
  voiceBus,
  playRoomTransition,
  playFuseSizzle,
  playTapeClick,
  playWaxSealStamp,
  setSfxEnabled,
} = mod;

// 1. Default OFF preference: zero AudioContext created on import
assert.strictEqual(ambientAudio.isEnabled(), false, "Default ambient audio must be OFF");
assert.strictEqual(createdContexts.length, 0, "No AudioContext may be constructed while OFF");
assert.strictEqual(AMBIENT_CROSSFADE_MS, 600);
assert.ok(Math.abs(DUCK_GAIN_RATIO - 0.4) < 1e-6, "Duck gain ratio must be 0.4 (~ -8dB)");

// 2. All 5 room profiles must have strictly distinct acoustic filter + drone signatures
assert.deepStrictEqual(AMBIENT_ROOM_ORDER, ["market", "traders", "fitil", "debts", "replay"]);
const noiseFreqs = new Set(AMBIENT_ROOM_ORDER.map((r) => ROOM_AMBIENT_PROFILES[r].noiseFreqHz));
const droneFreqs = new Set(AMBIENT_ROOM_ORDER.map((r) => ROOM_AMBIENT_PROFILES[r].droneFreqHz));
assert.strictEqual(noiseFreqs.size, 5, "Each of 5 rooms must have a distinct noise filter frequency");
assert.strictEqual(droneFreqs.size, 5, "Each of 5 rooms must have a distinct drone frequency");

// 3. Enable ambient audio -> creates 1 AudioContext and sets localStorage
ambientAudio.setEnabled(true);
assert.strictEqual(ambientAudio.isEnabled(), true);
assert.strictEqual(storage.get("tao_ambient_audio_on_v1"), "1");
assert.strictEqual(createdContexts.length, 1);
const ctx = createdContexts[0];
// Gain node ordering in start(): [0] roomBus, [1] duckGain, [2] masterGain, [3] noiseGain, ...
const duckGainNode = ctx.gains[1];
const masterGainNode = ctx.gains[2];
const noiseFilterNode = ctx.filters[0];

// 4. Switch across all 4 remaining rooms -> 600ms clickless setTargetAtTime crossfade (tau = 0.20s)
const levelSnapshots = { market: ambientAudio.getAcousticLevels(10000) };
for (const room of ["traders", "fitil", "debts", "replay"]) {
  ctx.currentTime += 1.0;
  ambientAudio.setRoom(room);
  assert.strictEqual(ambientAudio.getRoom(), room);
  const lastFreqCall = noiseFilterNode.frequency.calls[noiseFilterNode.frequency.calls.length - 1];
  assert.strictEqual(lastFreqCall.op, "setTargetAtTime", `Room ${room} must crossfade with setTargetAtTime`);
  assert.strictEqual(lastFreqCall.v, ROOM_AMBIENT_PROFILES[room].noiseFreqHz);
  assert.ok(
    Math.abs(lastFreqCall.tau - AMBIENT_CROSSFADE_TAU_S) < 1e-6,
    `Room ${room} crossfade tau must equal ${AMBIENT_CROSSFADE_TAU_S}`
  );
  levelSnapshots[room] = ambientAudio.getAcousticLevels(10000);
}
// Verify at least 4 distinct acoustic level signatures across the 5 rooms
const uniqueSignatures = new Set(Object.values(levelSnapshots).map((a) => a.join(",")));
assert.strictEqual(uniqueSignatures.size, 5, "All 5 rooms must produce distinct 5-bar spectral signatures");

// 5. Fitil 10s active round boosts arena noise freq & LFO rate
ambientAudio.setRoom("fitil");
ambientAudio.setFitilActive(true);
assert.strictEqual(ambientAudio.isFitilActive(), true);
const fitilBoostFreq = noiseFilterNode.frequency.calls[noiseFilterNode.frequency.calls.length - 1].v;
assert.ok(fitilBoostFreq > ROOM_AMBIENT_PROFILES.fitil.noiseFreqHz, "Active Fitil round must raise spark freq");
ambientAudio.setFitilActive(false);

// 6. Automatic -8dB voice ducking via voiceBus (isolated from user volume slider)
const preDuckLevels = ambientAudio.getAcousticLevels(10000);
voiceBus.setState({ speaking: true, speaker: "tefeci", text: "Ses testi" });
assert.strictEqual(ambientAudio.isDucked(), true);
assert.strictEqual(ambientAudio.getDuckTargetGain(), DUCK_GAIN_RATIO);
const duckDownCall = duckGainNode.gain.calls[duckGainNode.gain.calls.length - 1];
assert.strictEqual(duckDownCall.op, "setTargetAtTime");
assert.strictEqual(duckDownCall.v, DUCK_GAIN_RATIO);
assert.ok(Math.abs(duckDownCall.tau - DUCK_ATTACK_TAU_S) < 1e-6, "Duck attack must be 180ms (tau=0.06)");

// Changing user volume during speech updates masterGain ONLY — duckGain stays at 0.4
ambientAudio.setVolume(0.7);
assert.strictEqual(duckGainNode.gain.value, DUCK_GAIN_RATIO, "User volume must not override duckGain");
assert.ok(Math.abs(masterGainNode.gain.value - 0.7 * 0.35) < 1e-6);

// Levels while ducked (at original volume 0.28) must drop substantially (~40%)
ambientAudio.setVolume(0.28);
const duckedLevels = ambientAudio.getAcousticLevels(10000);
const preSum = preDuckLevels.reduce((a, b) => a + b, 0);
const duckSum = duckedLevels.reduce((a, b) => a + b, 0);
assert.ok(duckSum < preSum * 0.55, `Ducked meter sum (${duckSum}) should drop vs pre-duck (${preSum})`);

// Speech ends -> duckGain releases back to 1.0 in 450ms (tau = 0.15)
voiceBus.setState({ speaking: false, speaker: null, text: "" });
assert.strictEqual(ambientAudio.isDucked(), false);
const duckUpCall = duckGainNode.gain.calls[duckGainNode.gain.calls.length - 1];
assert.strictEqual(duckUpCall.op, "setTargetAtTime");
assert.strictEqual(duckUpCall.v, 1);
assert.ok(Math.abs(duckUpCall.tau - DUCK_RELEASE_TAU_S) < 1e-6, "Duck release must be 450ms (tau=0.15)");

// 7. document.hidden -> suspends AudioContext & silences meter; visible -> resumes
const suspBefore = ctx.suspendCalls;
const resBefore = ctx.resumeCalls;
mockDoc.hidden = true;
mockDoc.dispatchEvent({ type: "visibilitychange" });
assert.strictEqual(ambientAudio.isSuspendedByHidden(), true);
assert.strictEqual(ctx.suspendCalls, suspBefore + 1, "AudioContext.suspend() must be called on document.hidden");
assert.strictEqual(ctx.state, "suspended");
assert.deepStrictEqual(ambientAudio.getAcousticLevels(10000), [0.08, 0.08, 0.08, 0.08, 0.08]);

mockDoc.hidden = false;
mockDoc.dispatchEvent({ type: "visibilitychange" });
assert.strictEqual(ambientAudio.isSuspendedByHidden(), false);
assert.strictEqual(ctx.resumeCalls, resBefore + 1, "AudioContext.resume() must be called when tab becomes visible");
assert.strictEqual(ctx.state, "running");

// 8. Procedural Foley (playRoomTransition, playFuseSizzle, playTapeClick, preserved playWaxSealStamp)
playRoomTransition(1);
assert.strictEqual(createdContexts.length, 2, "sfx.ts should create its own procedural AudioContext");
const sfxCtx = createdContexts[1];
const oscFwd = sfxCtx.oscillators[sfxCtx.oscillators.length - 1];
const fwdStart = oscFwd.frequency.calls[0].v;
const fwdEnd = oscFwd.frequency.calls[1].v;
assert.ok(fwdEnd > fwdStart, "Forward room transition should glide upward");

playRoomTransition(-1);
const oscBack = sfxCtx.oscillators[sfxCtx.oscillators.length - 1];
assert.ok(oscBack.frequency.calls[1].v < oscBack.frequency.calls[0].v, "Backward room transition should glide downward");

const bufCountBefore = sfxCtx.bufferSources.length;
playFuseSizzle("ignite");
assert.ok(sfxCtx.bufferSources.length > bufCountBefore, "playFuseSizzle must synthesize filtered spark noise");

const bufCountBeforeTape = sfxCtx.bufferSources.length;
playTapeClick("press");
playTapeClick("step");
assert.ok(sfxCtx.bufferSources.length >= bufCountBeforeTape + 2, "playTapeClick must synthesize cassette click bursts");

const oscBeforeWax = sfxCtx.oscillators.length;
playWaxSealStamp();
assert.ok(sfxCtx.oscillators.length >= oscBeforeWax + 3, "Preserved playWaxSealStamp must remain functional");

// Hidden tab or muted SFX must emit 0 new nodes
const nodesBeforeHidden = sfxCtx.oscillators.length;
mockDoc.hidden = true;
playTapeClick("press");
playFuseSizzle("ignite");
assert.strictEqual(sfxCtx.oscillators.length, nodesBeforeHidden, "SFX must not trigger while document.hidden");
mockDoc.hidden = false;

setSfxEnabled(false);
playRoomTransition(1);
assert.strictEqual(sfxCtx.oscillators.length, nodesBeforeHidden, "SFX must stay silent when muted");

console.log(JSON.stringify({ ok: true, roomsChecked: 5, duckRatio: DUCK_GAIN_RATIO, suspendCalls: ctx.suspendCalls }));
""",
            encoding="utf-8",
        )

        res = subprocess.run(
            ["node", str(runner)],
            cwd=str(tmp),
            capture_output=True,
            text=True,
            check=False,
        )
        assert res.returncode == 0, f"Node VIS-015 test failed:\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
        payload = json.loads(res.stdout.strip().splitlines()[-1])
        assert payload["ok"] is True


def test_vis015_real_chromium_studio_ducking_rooms_and_visibility():
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory(prefix="vis015_chromium_") as tmpdir:
        tmp = Path(tmpdir)
        entry = tmp / "harness.tsx"
        out_js = tmp / "harness.js"
        html_path = tmp / "index.html"

        entry.write_text(
            f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax, MotionConfig }} from "framer-motion";
import {{ AudioVisualSettingsSheet }} from {(COMPONENTS / "AudioVisualSettingsSheet.tsx").as_posix()!r};
import {{ ambientAudio }} from {(UTILS / "ambientAudio.ts").as_posix()!r};
import {{ voiceBus }} from {(UTILS / "voiceBus.ts").as_posix()!r};
import {{
  playFuseSizzle,
  playRoomTransition,
  playTapeClick,
  playWaxSealStamp,
}} from {(UTILS / "sfx.ts").as_posix()!r};

(window as any).__vis015 = {{
  ambientAudio,
  voiceBus,
  playRoomTransition,
  playFuseSizzle,
  playTapeClick,
  playWaxSealStamp,
}};

function Harness() {{
  const [sfxOn, setSfxOn] = useState(true);
  const [ttsOn, setTtsOn] = useState(true);
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={{domMax}}>
        <div className="min-h-screen bg-[#07080d] text-white p-4">
          <AudioVisualSettingsSheet
            open={{true}}
            onClose={{() => {{}}}}
            sfxOn={{sfxOn}}
            ttsOn={{ttsOn}}
            hapticsOn={{true}}
            shakeOn={{true}}
            crtOn={{false}}
            btcPrice={{94500}}
            onToggleSfx={{() => setSfxOn((v) => !v)}}
            onToggleTts={{() => setTtsOn((v) => !v)}}
            onToggleHaptics={{() => {{}}}}
            onToggleShake={{() => {{}}}}
            onToggleCrt={{() => {{}}}}
          />
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}}

const rootEl = document.getElementById("root")!;
createRoot(rootEl).render(<Harness />);
""",
            encoding="utf-8",
        )

        subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--format=iife",
                "--define:import.meta.env={}",
                "--jsx=automatic",
                f"--outfile={out_js}",
            ],
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            check=True,
            capture_output=True,
            text=True,
        )

        # Transparent spy wrapping Chromium's REAL AudioContext so genuine native Web Audio runs
        # while recording AudioParam.setTargetAtTime, suspend(), and resume() telemetry.
        html_path.write_text(
            r"""<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>VIS-015 Audio Runtime Harness</title>
  <style>
    body { margin: 0; background: #07080d; color: #f4f4f5; font-family: system-ui, sans-serif; }
  </style>
  <script>
    window.__audioSpy = {
      contexts: [],
      setTargets: [],
      suspends: 0,
      resumes: 0,
    };
    const NativeAudioCtx = window.AudioContext || window.webkitAudioContext;
    if (NativeAudioCtx) {
      const origSetTarget = AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime = function(target, startTime, timeConstant) {
        window.__audioSpy.setTargets.push({ target, timeConstant });
        return origSetTarget.call(this, target, startTime, timeConstant);
      };
      const origSuspend = NativeAudioCtx.prototype.suspend;
      NativeAudioCtx.prototype.suspend = function() {
        window.__audioSpy.suspends += 1;
        return origSuspend.call(this);
      };
      const origResume = NativeAudioCtx.prototype.resume;
      NativeAudioCtx.prototype.resume = function() {
        window.__audioSpy.resumes += 1;
        return origResume.call(this);
      };
      window.AudioContext = function(...args) {
        const ctx = new NativeAudioCtx(...args);
        window.__audioSpy.contexts.push(ctx);
        return ctx;
      };
      window.AudioContext.prototype = NativeAudioCtx.prototype;
      window.webkitAudioContext = window.AudioContext;
    }
  </script>
</head>
<body>
  <div id="root"></div>
  <script src="harness.js"></script>
</body>
</html>
""",
            encoding="utf-8",
        )

        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(viewport={"width": 1280, "height": 900})
            page = context.new_page()
            # Abort network calls (Edge TTS status probe / static assets) to keep offline CI instant
            page.route("http://**/*", lambda route: route.abort())
            page.route("https://**/*", lambda route: route.abort())

            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(str(err)))

            page.goto(html_path.as_uri(), wait_until="domcontentloaded")
            toggle = page.locator('[data-testid="ambient-toggle-btn"]')
            toggle.wait_for(state="visible", timeout=8000)

            # 1. Default preference MUST be OFF (0 AudioContext created, meter inactive)
            assert toggle.get_attribute("aria-pressed") == "false"
            assert "KAPALI" in (toggle.text_content() or "")
            assert page.locator('[data-testid="ambient-level-meter"]').get_attribute("data-active") == "false"
            assert page.evaluate("() => window.__audioSpy.contexts.length") == 0

            # 2. User enables ambient sound in Studio -> real Chromium AudioContext + 5 active bars
            toggle.click()
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-toggle-btn\"]')?.getAttribute('aria-pressed') === 'true'"
            )
            assert page.evaluate("() => window.localStorage.getItem('tao_ambient_audio_on_v1')") == "1"
            assert page.evaluate("() => window.__audioSpy.contexts.length") == 1
            assert page.locator('[data-testid="ambient-level-meter"]').get_attribute("data-active") == "true"

            bars = page.locator('[data-testid="ambient-level-bar"]')
            assert bars.count() == 5, "Mini acoustic meter must render 5 bars"
            page.wait_for_timeout(120)
            active_levels = [float(bars.nth(i).get_attribute("data-level") or "0") for i in range(5)]
            assert any(v > 0.12 for v in active_levels), f"Active 5-bar meter levels too flat: {active_levels}"

            # 3. Switch through all 5 rooms -> profile label, active pill & 600ms setTargetAtTime crossfade
            room_expectations = [
                ("market", "ODA 01", "Sunucu Odası"),
                ("traders", "ODA 02", "İstanbul Yağmuru"),
                ("fitil", "ODA 03", "Arena Gerilim Nabzı"),
                ("debts", "ODA 04", "Ahşap Kasa Yankısı"),
                ("replay", "ODA 05", "Analog Teyp"),
            ]
            for room_id, room_code, expected_label in room_expectations:
                page.evaluate("(r) => window.__vis015.ambientAudio.setRoom(r)", room_id)
                page.wait_for_function(
                    "(r) => document.querySelector('[data-testid=\"ambient-room-profile\"]')?.getAttribute('data-room') === r",
                    arg=room_id,
                )
                profile_txt = page.locator('[data-testid="ambient-room-profile"]').text_content() or ""
                assert room_code in profile_txt and expected_label in profile_txt, (
                    f"Room {room_id} profile text mismatch: {profile_txt}"
                )
                pill_active = page.locator(f'[data-room-pill="{room_id}"]').get_attribute("data-active")
                assert pill_active == "true", f"Room pill {room_id} must be highlighted active"

            crossfade_calls = page.evaluate(
                "() => window.__audioSpy.setTargets.filter((c) => Math.abs(c.timeConstant - 0.2) < 0.005).length"
            )
            assert crossfade_calls >= 12, f"Expected 600ms (tau=0.20s) crossfade ramps, got {crossfade_calls}"

            # 4. Automatic -8dB voice ducking via voiceBus in real Chromium
            page.wait_for_timeout(90)
            pre_duck_sum = sum(float(bars.nth(i).get_attribute("data-level") or "0") for i in range(5))

            page.evaluate(
                """() => window.__vis015.voiceBus.setState({
                    speaking: true,
                    speaker: "selo",
                    text: "Kaldıracı açtık reis!",
                    eventKind: "trade_open",
                    source: "ai_bank"
                })"""
            )
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-ducking-badge\"]')?.getAttribute('data-ducked') === 'true'"
            )
            badge_txt = page.locator('[data-testid="ambient-ducking-badge"]').text_content() or ""
            assert "DUCKING AKTİF" in badge_txt

            duck_down = page.evaluate(
                "() => window.__audioSpy.setTargets.some((c) => Math.abs(c.target - 0.4) < 0.005 && Math.abs(c.timeConstant - 0.06) < 0.005)"
            )
            assert duck_down, "Expected real Chromium duckGain.setTargetAtTime(0.4, ..., 0.06) on voiceBus speaking"

            page.wait_for_timeout(120)
            ducked_sum = sum(float(bars.nth(i).get_attribute("data-level") or "0") for i in range(5))
            assert ducked_sum < pre_duck_sum * 0.65, (
                f"5-bar acoustic levels should visibly duck during AI speech ({ducked_sum:.2f} vs {pre_duck_sum:.2f})"
            )

            # Speech ends -> recovers back to 1.0 in 450ms (tau = 0.15s)
            page.evaluate("() => window.__vis015.voiceBus.setState({ speaking: false, speaker: null, text: '' })")
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-ducking-badge\"]')?.getAttribute('data-ducked') === 'false'"
            )
            duck_up = page.evaluate(
                "() => window.__audioSpy.setTargets.some((c) => Math.abs(c.target - 1.0) < 0.005 && Math.abs(c.timeConstant - 0.15) < 0.005)"
            )
            assert duck_up, "Expected real Chromium duckGain.setTargetAtTime(1.0, ..., 0.15) when speech ends"

            # 5. document.hidden -> suspends real Chromium AudioContext and idles meter; visible -> resumes
            susp_before = page.evaluate("() => window.__audioSpy.suspends")
            page.evaluate(
                """() => {
                    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
                    document.dispatchEvent(new Event('visibilitychange'));
                }"""
            )
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-level-meter\"]')?.getAttribute('data-active') === 'false'"
            )
            susp_after = page.evaluate("() => window.__audioSpy.suspends")
            ctx_state_hidden = page.evaluate("() => window.__audioSpy.contexts[0].state")
            assert susp_after >= susp_before + 1, "AudioContext.suspend() must be called when tab is hidden"
            assert ctx_state_hidden == "suspended", f"Expected suspended AudioContext on hidden tab, got {ctx_state_hidden}"

            res_before = page.evaluate("() => window.__audioSpy.resumes")
            page.evaluate(
                """() => {
                    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
                    document.dispatchEvent(new Event('visibilitychange'));
                }"""
            )
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-level-meter\"]')?.getAttribute('data-active') === 'true'"
            )
            res_after = page.evaluate("() => window.__audioSpy.resumes")
            assert res_after >= res_before + 1, "AudioContext.resume() must be called when tab becomes visible"

            # 6. Procedural foley execution in real Chromium Web Audio
            page.evaluate(
                """() => {
                    window.__vis015.playRoomTransition(1);
                    window.__vis015.playRoomTransition(-1);
                    window.__vis015.playFuseSizzle("ignite");
                    window.__vis015.playTapeClick("press");
                    window.__vis015.playTapeClick("step");
                    window.__vis015.playWaxSealStamp();
                }"""
            )

            # 7. User toggles ambient OFF -> persisted as "0"
            toggle.click()
            page.wait_for_function(
                "() => document.querySelector('[data-testid=\"ambient-toggle-btn\"]')?.getAttribute('aria-pressed') === 'false'"
            )
            assert page.evaluate("() => window.localStorage.getItem('tao_ambient_audio_on_v1')") == "0"

            assert errors == [], f"Unexpected Chromium runtime errors: {errors}"
            browser.close()
