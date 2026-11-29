/**
 * Procedural Web Audio API sound effects engine for TEFECİ Dopamin UI.
 * Zero external audio assets required; unlocks on user gesture ("Mahalleye Gir").
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;

function getCtx(): AudioContext | null {
  if (!sfxEnabled || typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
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
