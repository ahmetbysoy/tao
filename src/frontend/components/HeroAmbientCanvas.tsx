import React, { useEffect, useRef } from "react";
import { AmbientParticlePool } from "../utils/particlePool";
import { cinematicDirector } from "../utils/cinematicDirector";

/**
 * FAZ A2 + E1: Lightweight Ambient Lantern Motes & Tea Steam Canvas for HeroGate.
 * Automatically unmounts after entering the terminal (zero persistent runtime cost).
 */
export const HeroAmbientCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const quality = cinematicDirector.getQuality();
    if (quality === "low") return;

    const pool = new AmbientParticlePool(34);
    let width = Math.max(320, window.innerWidth);
    let height = Math.max(480, window.innerHeight);
    let rafId = 0;
    let lastMs = 0;

    const resize = () => {
      const dpr = cinematicDirector.getCanvasDprCap();
      width = Math.max(320, window.innerWidth);
      height = Math.max(480, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pool.seedAmbient(width, height, quality === "high" ? 22 : 12, "lantern_mote");
      pool.seedAmbient(width, height, quality === "high" ? 8 : 4, "tea_steam");
    };

    resize();
    window.addEventListener("resize", resize);

    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (document.hidden || ts - lastMs < 33) return;
      lastMs = ts;
      ctx.clearRect(0, 0, width, height);
      pool.stepAndRender(ctx, width, height, cinematicDirector.getParticleCap());
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
