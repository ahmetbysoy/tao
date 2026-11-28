/**
 * FAZ E1: Zero-GC Object-Pooled Ambient & Event Particle Engine.
 * Strictly deterministic initialization (ZERO Math.random) using Weyl/golden-ratio sequences.
 */

export type ParticleKind = "lantern_mote" | "tea_steam" | "gold_spark" | "crimson_ember";

interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
}

export class AmbientParticlePool {
  private pool: Particle[];
  private seq = 1;

  constructor(maxParticles = 40) {
    this.pool = Array.from({ length: maxParticles }, () => ({
      active: false,
      kind: "lantern_mote",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 2,
      life: 0,
      maxLife: 1,
      phase: 0,
    }));
  }

  private nextFrac(): number {
    // Deterministic golden-ratio quasi-random sequence [0, 1) — zero Math.random()
    this.seq += 1;
    return (this.seq * 0.61803398875) % 1;
  }

  seedAmbient(width: number, height: number, count: number, kind: ParticleKind = "lantern_mote"): void {
    let seeded = 0;
    for (const p of this.pool) {
      if (seeded >= count) {
        if (p.kind === kind) p.active = false;
        continue;
      }
      if (!p.active || p.kind === kind) {
        const fx = this.nextFrac();
        const fy = this.nextFrac();
        const fp = this.nextFrac();
        p.active = true;
        p.kind = kind;
        p.x = fx * width;
        p.y = fy * height;
        p.vx = (fp - 0.5) * (kind === "tea_steam" ? 0.16 : 0.24);
        p.vy = kind === "tea_steam" ? -0.22 - fp * 0.25 : -0.14 - fp * 0.18;
        p.radius = kind === "tea_steam" ? 5 + fp * 9 : 1.1 + fp * 2.1;
        p.life = fp * 240;
        p.maxLife = 180 + fp * 160;
        p.phase = fp * Math.PI * 2;
        seeded += 1;
      }
    }
  }

  spawnBurst(
    cx: number,
    cy: number,
    kind: "gold_spark" | "crimson_ember",
    count = 10
  ): void {
    let spawned = 0;
    for (const p of this.pool) {
      if (spawned >= count) break;
      if (!p.active || p.kind === "lantern_mote") {
        const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + this.nextFrac() * 0.4;
        const speed = 0.8 + this.nextFrac() * 2.2;
        p.active = true;
        p.kind = kind;
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 0.5;
        p.radius = 1.6 + this.nextFrac() * 2.4;
        p.life = 0;
        p.maxLife = 36 + this.nextFrac() * 26;
        p.phase = this.nextFrac() * Math.PI * 2;
        spawned += 1;
      }
    }
  }

  stepAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    activeCap: number
  ): void {
    if (activeCap <= 0) return;
    let drawn = 0;

    for (const p of this.pool) {
      if (!p.active) continue;
      if (drawn >= activeCap) break;

      p.life += 1;
      p.x += p.vx + Math.sin(p.life * 0.03 + p.phase) * 0.18;
      p.y += p.vy;

      const progress = p.life / p.maxLife;
      if (progress >= 1 || p.y < -20 || p.x < -20 || p.x > width + 20) {
        if (p.kind === "lantern_mote" || p.kind === "tea_steam") {
          p.x = this.nextFrac() * width;
          p.y = height + 8;
          p.life = 0;
        } else {
          p.active = false;
          continue;
        }
      }

      const alpha = Math.sin(Math.min(1, progress) * Math.PI);
      if (p.kind === "lantern_mote") {
        ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "tea_steam") {
        ctx.fillStyle = `rgba(226, 232, 240, ${(alpha * 0.09).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (0.7 + progress * 0.7), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "gold_spark") {
        ctx.fillStyle = `rgba(250, 204, 21, ${(alpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(248, 113, 113, ${(alpha * 0.82).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      drawn += 1;
    }
  }
}
