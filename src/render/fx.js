import { TAU } from '../core/geometry.js';
import { GRAVITY } from '../config.js';
import { drawStar } from './fruit-art.js';

const MAX_PARTICLES = 700;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Visual effects layer: juice, splatter, score popups, shockwaves, flashes
 * and screen shake. It listens to game events and is purely cosmetic: the
 * simulation never reads anything from here.
 */
export class Fx {
  constructor() {
    this.particles = [];
    this.stains = [];
    this.texts = [];
    this.rings = [];
    this.slashes = [];
    this.flash = 0;
    this.flashColor = '255,255,255';
    this.trauma = 0;
  }

  reset() {
    this.particles.length = 0;
    this.stains.length = 0;
    this.texts.length = 0;
    this.rings.length = 0;
    this.slashes.length = 0;
    this.flash = 0;
    this.trauma = 0;
  }

  onEvent(type, p) {
    switch (type) {
      case 'slice': {
        const { fruit, angle, points } = p;
        this.#juice(fruit, angle);
        this.stains.push({ x: fruit.x, y: fruit.y, r: fruit.r * 1.3, color: fruit.def.juice, life: 3, max: 3, seed: Math.random() * 1000 });
        if (this.stains.length > 30) this.stains.shift();
        this.slashes.push({ x: fruit.x, y: fruit.y, angle, len: fruit.r * 2.8, life: 0.18, max: 0.18 });
        if (points) this.#text(`+${points}`, fruit.x, fruit.y - fruit.r, { size: 34, color: '#ffffff', life: 0.8 });
        this.#shake(0.08);
        break;
      }
      case 'combo':
        this.#text(`${p.count} FRUIT COMBO`, p.x, Math.max(80, p.y - 40), { size: 50, color: '#ffd166', life: 1.3, pop: true });
        this.#text(`+${p.bonus}`, p.x, Math.max(80, p.y - 40) + 54, { size: 36, color: '#ffffff', life: 1.3, pop: true });
        this.#shake(0.25 + p.count * 0.04);
        break;
      case 'special': {
        const color = p.fruit.def.glow;
        this.rings.push({ x: p.fruit.x, y: p.fruit.y, r: 20, speed: 1600, width: 14, color, life: 0.6, max: 0.6 });
        this.#text(p.label, p.fruit.x, Math.max(70, p.fruit.y - 120), { size: 52, color, life: 1.4, pop: true });
        this.flash = 0.35;
        this.flashColor = p.effect === 'slowmo' ? '127,216,255' : '255,209,102';
        for (let i = 0; i < 14; i++) this.#spark(p.fruit.x, p.fruit.y, color);
        break;
      }
      case 'bomb':
        if (p.penalty) this.#text(`-${p.penalty}s`, p.x, Math.max(80, p.y - 70), { size: 60, color: '#ff3d7f', life: 1.3, pop: true });
        this.flash = p.penalty ? 0.6 : 1;
        this.flashColor = '255,255,255';
        this.#shake(1);
        this.rings.push({ x: p.x, y: p.y, r: 10, speed: 2600, width: 30, color: '#ffffff', life: 0.5, max: 0.5 });
        this.rings.push({ x: p.x, y: p.y, r: 10, speed: 1500, width: 18, color: '#ff3d7f', life: 0.7, max: 0.7 });
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * TAU;
          const v = 300 + Math.random() * 1100;
          this.#particle({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 6, color: i % 3 ? '#ffb020' : '#2a2d3e', life: 0.6 + Math.random() * 0.5, drag: 2.5 });
        }
        break;
      case 'miss':
        this.#text('✕', Math.max(p.fruit.x, 40), 955, { size: 60, color: '#ff3d7f', life: 1, pop: true });
        this.#shake(0.2);
        break;
    }
  }

  update(dt) {
    for (const q of this.particles) {
      q.vy += GRAVITY * 0.6 * q.gravity * dt;
      q.vx *= 1 - q.drag * dt;
      q.vy *= 1 - q.drag * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);

    for (const list of [this.stains, this.texts, this.rings, this.slashes]) {
      for (const e of list) e.life -= dt;
    }
    this.stains = this.stains.filter((e) => e.life > 0);
    this.texts = this.texts.filter((e) => e.life > 0);
    this.slashes = this.slashes.filter((e) => e.life > 0);
    this.rings = this.rings.filter((e) => e.life > 0);
    for (const ring of this.rings) ring.r += ring.speed * dt;
    for (const t of this.texts) t.y -= 40 * dt;

    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
  }

  /** Camera offset for screen shake (trauma squared feels more natural). */
  shakeOffset(time) {
    if (this.trauma <= 0 || reducedMotion()) return { x: 0, y: 0 };
    const amount = this.trauma * this.trauma * 22;
    return {
      x: Math.sin(time * 71.3) * amount,
      y: Math.cos(time * 57.9) * amount,
    };
  }

  /** Splatter stains: soft glowing splats with satellite drops, under the fruit. */
  drawBack(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.stains) {
      const fade = Math.min(1, s.life / 1.2) * 0.22;
      ctx.globalAlpha = fade;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
      g.addColorStop(0, s.color);
      g.addColorStop(0.55, s.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();

      // Deterministic droplets around the splat so it does not shimmer.
      ctx.fillStyle = s.color;
      for (let i = 0; i < 7; i++) {
        const a = s.seed + i * 2.1;
        const d = s.r * (0.9 + 0.5 * Math.abs(Math.sin(s.seed * 3 + i)));
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.r * (0.05 + 0.06 * Math.abs(Math.cos(i + s.seed))), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Particles, slashes, rings and text: drawn over the fruit. */
  drawFront(ctx) {
    ctx.save();
    for (const q of this.particles) {
      ctx.globalAlpha = Math.min(1, q.life / 0.3);
      ctx.fillStyle = q.color;
      if (q.star) {
        ctx.save();
        ctx.translate(q.x, q.y);
        drawStar(ctx, q.r, q.color);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, TAU);
        ctx.fill();
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.slashes) {
      const k = s.life / s.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6 * k;
      ctx.lineCap = 'round';
      const dx = (Math.cos(s.angle) * s.len) / 2;
      const dy = (Math.sin(s.angle) * s.len) / 2;
      ctx.beginPath();
      ctx.moveTo(s.x - dx, s.y - dy);
      ctx.lineTo(s.x + dx, s.y + dy);
      ctx.stroke();
    }

    for (const ring of this.rings) {
      const k = ring.life / ring.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * k;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const age = t.max - t.life;
      const pop = t.pop ? 1 + Math.max(0, 0.35 - age) * 1.6 : 1;
      ctx.globalAlpha = Math.min(1, t.life / 0.35);
      ctx.font = `900 ${Math.round(t.size * pop)}px "Segoe UI Black", "Arial Black", system-ui, sans-serif`;
      ctx.lineWidth = t.size * 0.14;
      ctx.strokeStyle = 'rgba(7,6,15,0.85)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }

  /** Full-screen flash, drawn last and without shake. */
  drawFlash(ctx, width, height) {
    if (this.flash <= 0) return;
    ctx.fillStyle = `rgba(${this.flashColor},${Math.min(1, this.flash) * 0.8})`;
    ctx.fillRect(0, 0, width, height);
  }

  #juice(fruit, angle) {
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    for (let i = 0; i < 18; i++) {
      const side = i % 2 ? 1 : -1;
      const spread = (Math.random() - 0.5) * 1.4;
      const v = 200 + Math.random() * 650;
      this.#particle({
        x: fruit.x,
        y: fruit.y,
        vx: (nx * side + Math.cos(angle) * spread) * v,
        vy: (ny * side + Math.sin(angle) * spread) * v - 150,
        r: 2.5 + Math.random() * 5,
        color: fruit.def.juice,
        life: 0.5 + Math.random() * 0.5,
        drag: 1.2,
      });
    }
  }

  #spark(x, y, color) {
    const a = Math.random() * TAU;
    const v = 300 + Math.random() * 700;
    this.#particle({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 8 + Math.random() * 8, color, life: 0.7, drag: 3, gravity: 0.2, star: true });
  }

  #particle(q) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({ gravity: 1, drag: 0, star: false, ...q });
  }

  #text(text, x, y, { size, color, life, pop = false }) {
    this.texts.push({ text, x, y, size, color, life, max: life, pop });
  }

  #shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }
}
