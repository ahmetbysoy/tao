import React, { useEffect, useRef, useState } from "react";
import { NavTab } from "./BottomNav";
import { cinematicDirector, QualityTier } from "../utils/cinematicDirector";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";

interface AtmosphereBackdropProps {
  activeTab: NavTab;
  whalePanicActive: boolean;
}

interface AmbientParticle {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

const TAB_SCENES: Record<
  NavTab,
  {
    desktop: string;
    mobile: string;
    avif?: boolean;
    baseBg: string;
    veil: string;
    opacityHigh: string;
    opacityBalanced: string;
    textureClass: string;
    particleColor: string;
    accentColor: string;
    particleCount: number;
    mode: "radar" | "smoke" | "sparks" | "dust" | "forensic";
  }
> = {
  market: {
    desktop: "/scenes/market-desk-ambient.webp",
    mobile: "/scenes/market-desk-ambient-mobile.webp",
    baseBg: "bg-[#04070d]",
    veil: "from-[#050a14]/42 via-[#050810]/62 to-[#04060b]/84",
    opacityHigh: "opacity-[0.52]",
    opacityBalanced: "opacity-[0.38]",
    textureClass: "tao-room-texture-market",
    particleColor: "56, 189, 248",
    accentColor: "34, 211, 238",
    particleCount: 16,
    mode: "radar",
  },
  traders: {
    desktop: "/scenes/hero-kahvehane-bg.webp",
    mobile: "/scenes/hero-kahvehane-bg-mobile.webp",
    avif: true,
    baseBg: "bg-[#0c0704]",
    veil: "from-[#180d05]/36 via-[#0d0805]/58 to-[#070504]/82",
    opacityHigh: "opacity-[0.58]",
    opacityBalanced: "opacity-[0.42]",
    textureClass: "tao-room-texture-traders",
    particleColor: "251, 191, 36",
    accentColor: "234, 88, 12",
    particleCount: 20,
    mode: "smoke",
  },
  fitil: {
    desktop: "/fitil/arena-backdrop.webp",
    mobile: "/fitil/arena-backdrop.webp",
    baseBg: "bg-[#0b0509]",
    veil: "from-[#18070f]/36 via-[#0d060b]/58 to-[#070407]/82",
    opacityHigh: "opacity-[0.58]",
    opacityBalanced: "opacity-[0.42]",
    textureClass: "tao-room-texture-fitil",
    particleColor: "251, 113, 133",
    accentColor: "250, 204, 21",
    particleCount: 22,
    mode: "sparks",
  },
  debts: {
    desktop: "/scenes/senet-desk-texture.webp",
    mobile: "/scenes/senet-desk-texture-mobile.webp",
    avif: true,
    baseBg: "bg-[#0b0606]",
    veil: "from-[#180a08]/38 via-[#0e0707]/60 to-[#080505]/84",
    opacityHigh: "opacity-[0.56]",
    opacityBalanced: "opacity-[0.40]",
    textureClass: "tao-room-texture-debts",
    particleColor: "245, 158, 11",
    accentColor: "225, 29, 72",
    particleCount: 18,
    mode: "dust",
  },
  replay: {
    desktop: "/scenes/replay-archive-bg.webp",
    mobile: "/scenes/replay-archive-bg-mobile.webp",
    avif: true,
    baseBg: "bg-[#040811]",
    veil: "from-[#05101c]/38 via-[#050a14]/60 to-[#04070d]/84",
    opacityHigh: "opacity-[0.56]",
    opacityBalanced: "opacity-[0.40]",
    textureClass: "tao-room-texture-replay",
    particleColor: "34, 211, 238",
    accentColor: "99, 102, 241",
    particleCount: 16,
    mode: "forensic",
  },
};

function createDeterministicParticles(count: number, seedBase: number): AmbientParticle[] {
  let state = (seedBase ^ 0x9e3779b9) >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const out: AmbientParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      x: next(),
      y: next(),
      vx: (next() - 0.5) * 0.00018,
      vy: -(0.00012 + next() * 0.00028),
      size: 1.1 + next() * 2.4,
      alpha: 0.14 + next() * 0.28,
      phase: next() * Math.PI * 2,
    });
  }
  return out;
}

const RoomAmbientCanvas: React.FC<{
  activeTab: NavTab;
  whalePanicActive: boolean;
}> = ({ activeTab, whalePanicActive }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lifecycle = useCanvasLifecycle(hostRef, {
    minWidth: 320,
    minHeight: 320,
    defaultWidth: 1440,
    defaultHeight: 900,
  });

  const tabRef = useRef<NavTab>(activeTab);
  tabRef.current = activeTab;
  const panicRef = useRef<boolean>(whalePanicActive);
  panicRef.current = whalePanicActive;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pools: Record<NavTab, AmbientParticle[]> = {
      market: createDeterministicParticles(TAB_SCENES.market.particleCount, 101),
      traders: createDeterministicParticles(TAB_SCENES.traders.particleCount, 202),
      fitil: createDeterministicParticles(TAB_SCENES.fitil.particleCount, 303),
      debts: createDeterministicParticles(TAB_SCENES.debts.particleCount, 404),
      replay: createDeterministicParticles(TAB_SCENES.replay.particleCount, 505),
    };

    let lastDrawMs = 0;
    const TARGET_INTERVAL_MS = 42; // ~24 FPS ultra-light ambient budget

    return lifecycle.startLoop((nowMs: number) => {
      if (lifecycle.isPaused()) return;
      if (nowMs - lastDrawMs < Math.max(TARGET_INTERVAL_MS, lifecycle.getFrameIntervalMs(24))) {
        return;
      }
      const dt = Math.min(80, lastDrawMs > 0 ? nowMs - lastDrawMs : 42);
      lastDrawMs = nowMs;

      // Force crisp 1x backing store for background atmosphere (<0.4ms GPU cost)
      const w = Math.max(320, Math.round(window.innerWidth));
      const h = Math.max(320, Math.round(window.innerHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);

      const room = tabRef.current;
      const cfg = TAB_SCENES[room] ?? TAB_SCENES.market;
      const panic = panicRef.current;
      const colorRgb = panic ? "239, 68, 68" : cfg.particleColor;
      const accentRgb = panic ? "248, 113, 113" : cfg.accentColor;
      const speedMul = panic ? 1.8 : 1.0;
      const t = nowMs * 0.001;

      // Subtle room-signature lighting motif (pure periphery, never obstructs central text)
      if (cfg.mode === "radar") {
        const cx = w * 0.86;
        const cy = h * 0.16;
        const r = ((t * 36) % 240) + 28;
        const fade = Math.max(0, 1 - r / 268);
        ctx.strokeStyle = `rgba(${colorRgb}, ${(0.16 * fade).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (cfg.mode === "smoke") {
        // Warm floating kahvehane lantern mist near upper corners
        for (let i = 0; i < 3; i += 1) {
          const sx = w * (0.14 + i * 0.36) + Math.sin(t * 0.35 + i * 2.1) * 44;
          const sy = h * 0.14 + Math.cos(t * 0.25 + i) * 18;
          const rad = 140 + i * 24;
          const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, rad);
          g.addColorStop(0, `rgba(${colorRgb}, 0.055)`);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (cfg.mode === "forensic") {
        // Slow horizontal blueprint scanline sweep
        const scanY = ((t * 28) % (h + 120)) - 60;
        const g = ctx.createLinearGradient(0, scanY - 24, 0, scanY + 24);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(0.5, `rgba(${colorRgb}, 0.075)`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, scanY - 24, w, 48);
      } else if (cfg.mode === "dust") {
        // Subtle antique desk lamp beam from upper-right corner
        const gx = ctx.createRadialGradient(w * 0.88, h * 0.06, 20, w * 0.88, h * 0.06, w * 0.38);
        const flicker = 0.055 + Math.sin(t * 2.4) * 0.012;
        gx.addColorStop(0, `rgba(${colorRgb}, ${flicker.toFixed(3)})`);
        gx.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gx;
        ctx.fillRect(0, 0, w, h);
      }

      // Room-specific ambient particles (16–22 max)
      const list = pools[room];
      for (let i = 0; i < list.length; i += 1) {
        const pt = list[i];
        const driftX = Math.sin(t * 0.7 + pt.phase) * 0.00009;
        pt.x += (pt.vx + driftX) * dt * speedMul;
        pt.y += pt.vy * dt * (cfg.mode === "sparks" ? 1.55 : 0.75) * speedMul;

        if (pt.y < -0.02) {
          pt.y = 1.02;
          pt.x = (pt.x + 0.37) % 1;
        }
        if (pt.x < -0.02) pt.x = 1.02;
        if (pt.x > 1.02) pt.x = -0.02;

        const px = pt.x * w;
        const py = pt.y * h;
        const pulse = 0.7 + 0.3 * Math.sin(t * 1.9 + pt.phase);
        const a = pt.alpha * pulse;

        if (cfg.mode === "sparks") {
          ctx.strokeStyle = `rgba(${i % 3 === 0 ? accentRgb : colorRgb}, ${(a * 1.15).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, pt.size * 0.6);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - pt.vx * 1800, py + 7);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${i % 4 === 0 ? accentRgb : colorRgb}, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }, [lifecycle]);

  return (
    <div ref={hostRef} className="pointer-events-none fixed inset-0">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />
    </div>
  );
};

/**
 * TODO-001 + TODO-VIS-003: 5-Room Architectural Scene Atmosphere + Lightweight Per-Room Ambient Canvas.
 * Balances bespoke painted WebP room art with calibrated readability veils, architectural surface
 * textures, and an ultra-light desktop ambient particle/lighting canvas (24 FPS, 1x DPR, auto-off
 * on mobile, low quality tier, or prefers-reduced-motion).
 */
const AtmosphereBackdropInner: React.FC<AtmosphereBackdropProps> = ({
  activeTab,
  whalePanicActive,
}) => {
  const [quality, setQuality] = useState<QualityTier>(() =>
    cinematicDirector.getQuality()
  );
  const [canRunAmbientCanvas, setCanRunAmbientCanvas] = useState<boolean>(false);

  useEffect(() => cinematicDirector.subscribeQuality(setQuality), []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const evaluate = () => {
      setCanRunAmbientCanvas(mqDesktop.matches && !mqReduced.matches);
    };
    evaluate();
    mqReduced.addEventListener("change", evaluate);
    mqDesktop.addEventListener("change", evaluate);
    return () => {
      mqReduced.removeEventListener("change", evaluate);
      mqDesktop.removeEventListener("change", evaluate);
    };
  }, []);

  const scene = TAB_SCENES[activeTab] ?? TAB_SCENES.market;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-colors duration-500 ${scene.baseBg}`}
    >
      {quality !== "low" && (
        <picture>
          {scene.avif && (
            <>
              <source
                media="(max-width: 767px)"
                srcSet={scene.mobile.replace(".webp", ".avif")}
                type="image/avif"
              />
              <source
                srcSet={scene.desktop.replace(".webp", ".avif")}
                type="image/avif"
              />
            </>
          )}
          <source media="(max-width: 767px)" srcSet={scene.mobile} type="image/webp" />
          <img
            src={scene.desktop}
            alt=""
            loading="eager"
            decoding="async"
            className={`h-full w-full object-cover object-center transition-opacity duration-500 ${
              quality === "high" ? scene.opacityHigh : scene.opacityBalanced
            }`}
          />
        </picture>
      )}

      {/* Calibrated sculpted readability veil: lets painted Istanbul atmosphere breathe at top & edges while protecting financial legibility */}
      <div
        className={`absolute inset-0 bg-gradient-to-b ${scene.veil} transition-colors duration-500`}
      />

      {/* Room-specific architectural lighting & surface texture (also keeps low-power mode distinct) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${scene.textureClass}`}
      />

      {/* Lightweight per-room ambient canvas (desktop only, off on low quality or reduced-motion) */}
      {quality !== "low" && canRunAmbientCanvas && (
        <RoomAmbientCanvas
          activeTab={activeTab}
          whalePanicActive={whalePanicActive}
        />
      )}

      {/* Subtle vignette frame for cinematic depth */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,transparent_44%,rgba(2,3,6,0.72)_100%)]" />

      {/* Reactive crimson rim pulse strictly during active real $1M+ Whale event */}
      {whalePanicActive && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(220,38,38,0.32),transparent_60%)] transition-opacity duration-300" />
      )}
    </div>
  );
};

export const AtmosphereBackdrop = React.memo(AtmosphereBackdropInner);
