/**
 * Procedural Web Audio API sound effects engine for TEFECİ Dopamin UI.
 * Zero external audio assets required; unlocks on user gesture ("Mahalleye Gir").
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;
let sfxNoiseBuffer: AudioBuffer | null = null;
let visibilityBound = false;

function mulberry32Sfx(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSfxNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sfxNoiseBuffer && sfxNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sfxNoiseBuffer;
  }
  const len = Math.max(2048, Math.floor(ctx.sampleRate * 0.25));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  const rng = mulberry32Sfx(20261115);
  for (let i = 0; i < len; i++) {
    ch[i] = rng() * 2 - 1;
  }
  sfxNoiseBuffer = buf;
  return buf;
}

function getCtx(): AudioContext | null {
  if (!sfxEnabled || typeof window === "undefined") return null;
  if (typeof document !== "undefined" && document.hidden) return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
    if (!visibilityBound && typeof document !== "undefined") {
      visibilityBound = true;
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && audioCtx && audioCtx.state === "running") {
          audioCtx.suspend().catch(() => {});
        }
      });
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockSfx(): void {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

export function playClick(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(880, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}

export function playTradeOpen(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [523.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const start = now + idx * 0.07;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.07, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.15);
  });
}

export function playCashRegister(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [1318.5, 1760, 2637].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const start = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.11, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

export function playWarningAlarm(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 2; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    const start = now + i * 0.14;
    osc.frequency.setValueAtTime(440, start);
    osc.frequency.linearRampToValueAtTime(620, start + 0.1);
    gain.gain.setValueAtTime(0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.13);
  }
}

export function playEnforcerKnock(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.16, 0.32].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const start = now + offset;
    osc.frequency.setValueAtTime(140, start);
    osc.frequency.exponentialRampToValueAtTime(38, start + 0.13);
    gain.gain.setValueAtTime(0.24, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.15);
  });
}

export function playLiquidationSiren(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Dramatic descending alarm
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(860, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.75);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.82);

  // Sub-bass impact drop
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = "sine";
  sub.frequency.setValueAtTime(95, now + 0.1);
  sub.frequency.exponentialRampToValueAtTime(30, now + 0.65);
  subGain.gain.setValueAtTime(0.26, now + 0.1);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
  sub.connect(subGain).connect(ctx.destination);
  sub.start(now + 0.1);
  sub.stop(now + 0.72);
}

export function playWhaleAlertSiren(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Deep whale-foghorn bass boom
  const horn = ctx.createOscillator();
  const hornGain = ctx.createGain();
  horn.type = "sawtooth";
  horn.frequency.setValueAtTime(110, now);
  horn.frequency.exponentialRampToValueAtTime(52, now + 0.65);
  hornGain.gain.setValueAtTime(0.22, now);
  hornGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
  horn.connect(hornGain).connect(ctx.destination);
  horn.start(now);
  horn.stop(now + 0.72);

  // Urgent triple-pulse siren
  [0, 0.16, 0.32].forEach((offset) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "square";
    const t = now + offset;
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.linearRampToValueAtTime(1320, t + 0.11);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  });
}

/**
 * TODO-VIS-010: Procedural Web Audio heavy brass-on-hot-wax seal stamp slam.
 * Zero external audio files, zero Math.random(), completely safe when SFX is muted
 * or AudioContext is unavailable.
 */
export function playWaxSealStamp(): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Heavy wooden desk impact thud (sub-bass drop)
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.15);
    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    thud.connect(thudGain).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.18);

    // 2. Brass signet contact click/ring (warm metallic transient)
    [
      { f0: 680, f1: 240, gain: 0.11, dur: 0.085 },
      { f0: 1420, f1: 960, gain: 0.055, dur: 0.075 },
    ].forEach(({ f0, f1, gain: amp, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.01);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    });

    // 3. Soft warm wax press settle harmonic
    const press = ctx.createOscillator();
    const pressGain = ctx.createGain();
    press.type = "sine";
    press.frequency.setValueAtTime(260, now + 0.035);
    press.frequency.exponentialRampToValueAtTime(160, now + 0.22);
    pressGain.gain.setValueAtTime(0.075, now + 0.035);
    pressGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    press.connect(pressGain).connect(ctx.destination);
    press.start(now + 0.035);
    press.stop(now + 0.25);
  } catch {
    // Gracefully ignore when AudioContext is blocked or unavailable
  }
}

/**
 * TODO-VIS-015: Spatial room transition swoosh + soft brass harmonic glide.
 * Pitch contour reflects navigation direction (+1 forward, -1 backward).
 */
export function playRoomTransition(direction: 1 | -1 = 1): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Soft filtered air glide
    const noise = ctx.createBufferSource();
    noise.buffer = getSfxNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(1.8, now);
    bp.frequency.setValueAtTime(direction > 0 ? 520 : 1280, now);
    bp.frequency.exponentialRampToValueAtTime(direction > 0 ? 1320 : 480, now + 0.14);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.exponentialRampToValueAtTime(0.045, now + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    noise.connect(bp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.17);

    // 2. Subtle directional tone cue
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(direction > 0 ? 240 : 390, now);
    osc.frequency.exponentialRampToValueAtTime(direction > 0 ? 410 : 215, now + 0.13);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.042, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {
    // Gracefully ignore when AudioContext is blocked or unavailable
  }
}

/**
 * TODO-VIS-015: Procedural fuse spark sizzle for ODA 03 Fitil Avı ignition & burn ticks.
 */
export function playFuseSizzle(intensity: "ignite" | "burn" = "ignite"): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = intensity === "ignite" ? 0.21 : 0.11;

    // 1. High-passed electric spark noise burst
    const src = ctx.createBufferSource();
    src.buffer = getSfxNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.4, now);
    bp.frequency.setValueAtTime(intensity === "ignite" ? 3100 : 3600, now);
    bp.frequency.exponentialRampToValueAtTime(5200, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(intensity === "ignite" ? 0.14 : 0.065, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.01);

    // 2. Ignition crack transient (only on ignite)
    if (intensity === "ignite") {
      const pop = ctx.createOscillator();
      const popGain = ctx.createGain();
      pop.type = "sawtooth";
      pop.frequency.setValueAtTime(1680, now);
      pop.frequency.exponentialRampToValueAtTime(320, now + 0.055);
      popGain.gain.setValueAtTime(0.065, now);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      pop.connect(popGain).connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.065);
    }
  } catch {
    // Gracefully ignore when AudioContext is blocked or unavailable
  }
}

/**
 * TODO-VIS-015: Analog cassette deck mechanical key clack for ODA 05 Candle Replay transport.
 */
export function playTapeClick(variant: "press" | "step" = "press"): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isPress = variant === "press";

    // 1. Crisp switch transient impulse
    const src = ctx.createBufferSource();
    src.buffer = getSfxNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(isPress ? 1850 : 2350, now);
    bp.Q.setValueAtTime(3.2, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isPress ? 0.095 : 0.055, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + (isPress ? 0.024 : 0.016));
    src.connect(bp).connect(ng).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.03);

    // 2. Mechanical plastic/metal cassette latch detent
    const latch = ctx.createOscillator();
    const lg = ctx.createGain();
    latch.type = "triangle";
    latch.frequency.setValueAtTime(isPress ? 340 : 460, now + 0.004);
    latch.frequency.exponentialRampToValueAtTime(isPress ? 140 : 210, now + (isPress ? 0.048 : 0.03));
    lg.gain.setValueAtTime(isPress ? 0.08 : 0.048, now + 0.004);
    lg.gain.exponentialRampToValueAtTime(0.0001, now + (isPress ? 0.054 : 0.034));
    latch.connect(lg).connect(ctx.destination);
    latch.start(now + 0.004);
    latch.stop(now + 0.06);
  } catch {
    // Gracefully ignore when AudioContext is blocked or unavailable
  }
}

/**
 * TODO-VIS-008: Heavy industrial breaker snap for LivePnL mechanical Kill-Switch trigger.
 */
export function playKillSwitchSnap(): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clunk = ctx.createOscillator();
    const cg = ctx.createGain();
    clunk.type = "sine";
    clunk.frequency.setValueAtTime(145, now);
    clunk.frequency.exponentialRampToValueAtTime(42, now + 0.095);
    cg.gain.setValueAtTime(0.22, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    clunk.connect(cg).connect(ctx.destination);
    clunk.start(now);
    clunk.stop(now + 0.12);

    const snap = ctx.createOscillator();
    const sg = ctx.createGain();
    snap.type = "triangle";
    snap.frequency.setValueAtTime(760, now);
    snap.frequency.exponentialRampToValueAtTime(190, now + 0.055);
    sg.gain.setValueAtTime(0.1, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    snap.connect(sg).connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.065);
  } catch {
    // Gracefully ignore when AudioContext is blocked or unavailable
  }
}
