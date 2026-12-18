import { TAU, clamp } from '../core/geometry.js';
import { WORLD_HEIGHT } from '../config.js';
import { HAND_CONNECTIONS, INDEX_TIP } from '../input/hand-tracker.js';
import { drawBomb, drawCutFace, drawFruitBody } from './fruit-art.js';

// Device-pixel ratio cap. Above 1.5 the canvas fills 78% more pixels per
// frame for detail nobody can see mid-swipe, and fill rate is the bottleneck.
const MAX_DPR = 1.5;

// Thinner parts of a blade trail are drawn without a glow.
const GLOW_MIN_WIDTH = 4;

/**
 * Canvas renderer. Owns the world <-> screen mapping: the world is always
 * WORLD_HEIGHT units tall, so `scale` converts world units to CSS pixels.
 *
 * The canvas is transparent and only draws what moves. The static
 * background, the webcam backdrop and the power-up tints are CSS layers
 * underneath and on top, composited by the GPU for free (see main.css).
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.width = 0;
    this.height = WORLD_HEIGHT;
  }

  /** Match the backing store to the element size and device pixel ratio. */
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const cssW = this.canvas.clientWidth;
    const cssH = this.canvas.clientHeight;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.dpr = dpr;
    this.scale = cssH / WORLD_HEIGHT;
    this.width = cssW / this.scale;
    this.height = WORLD_HEIGHT;
    return { width: this.width, height: this.height };
  }

  /** Convert a client (CSS pixel) coordinate to world units. */
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / this.scale,
      y: (clientY - rect.top) / this.scale,
    };
  }

  /**
   * @param frame.hands   tracked hands (world units) for the overlay
   * @param frame.skeleton draw the full landmark skeleton, not just fingertips
   */
  render({ game, blades, time, hands = [], skeleton = false, fx = null }) {
    const { ctx } = this;
    const base = this.dpr * this.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Everything in the world shakes; the HUD-like overlays below do not.
    const shake = fx ? fx.shakeOffset(time) : { x: 0, y: 0 };
    ctx.setTransform(base, 0, 0, base, shake.x * base, shake.y * base);

    fx?.drawBack(ctx);
    if (game) {
      for (const h of game.halves) this.#half(ctx, h);
      for (const t of game.throwables) this.#throwable(ctx, t, time);
    }
    fx?.drawFront(ctx);

    ctx.setTransform(base, 0, 0, base, 0, 0);
    for (const blade of blades) this.#trail(ctx, blade, time);
    for (const hand of hands) this.#hand(ctx, hand, skeleton);
    fx?.drawFlash(ctx, this.width, this.height);
  }

  #hand(ctx, hand, skeleton) {
    ctx.save();
    if (skeleton) {
      ctx.strokeStyle = 'rgba(125,249,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(hand.landmarks[a].x, hand.landmarks[a].y);
        ctx.lineTo(hand.landmarks[b].x, hand.landmarks[b].y);
      }
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const p of hand.landmarks) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,61,127,0.9)';
      ctx.beginPath();
      ctx.arc(hand.landmarks[INDEX_TIP].x, hand.landmarks[INDEX_TIP].y, 7, 0, TAU);
      ctx.fill();
    }

    // Smoothed fingertip: this is the point that actually cuts.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hand.tip.x, hand.tip.y, 14, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(125,249,255,0.9)';
    ctx.beginPath();
    ctx.arc(hand.tip.x, hand.tip.y, 5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  #throwable(ctx, t, time) {
    ctx.save();
    ctx.translate(t.x, t.y);
    this.#shadow(ctx, t.r);
    ctx.rotate(t.rot);
    if (t.kind === 'bomb') drawBomb(ctx, t.r, time);
    else drawFruitBody(ctx, t.def, t.r, time);
    ctx.restore();
  }

  #half(ctx, h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.angle + h.rot);

    ctx.save();
    ctx.beginPath();
    if (h.side > 0) ctx.rect(-h.r - 4, 0, h.r * 2 + 8, h.r + 4);
    else ctx.rect(-h.r - 4, -h.r - 4, h.r * 2 + 8, h.r + 4);
    ctx.clip();
    ctx.rotate(h.skinRot);
    drawFruitBody(ctx, h.def, h.r, 0, false);
    ctx.restore();

    drawCutFace(ctx, h.def, h.r);
    ctx.restore();
  }

  #shadow(ctx, r) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(r * 0.12, r * 0.18, r, r, 0, 0, TAU);
    ctx.fill();
  }

  /**
   * Tapered, glowing ribbon through the blade's recent points.
   *
   * The glow is two wide translucent strokes under the ribbon instead of
   * canvas shadowBlur, which re-blurs the whole path every frame and used to
   * cost more than the rest of the scene combined.
   */
  #trail(ctx, blade, time) {
    // Lifting the blade starts a new stroke; never join two with a line.
    let from = 0;
    for (let i = 1; i <= blade.points.length; i++) {
      if (i < blade.points.length && !blade.points[i].start) continue;
      this.#stroke(ctx, blade, blade.points.slice(from, i), time);
      from = i;
    }
  }

  #stroke(ctx, blade, pts, time) {
    const n = pts.length;
    if (n < 2) return;

    const left = [];
    const right = [];
    const widths = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[Math.min(i + 1, n - 1)];
      const o = pts[Math.max(i - 1, 0)];
      const dx = q.x - o.x;
      const dy = q.y - o.y;
      const len = Math.hypot(dx, dy) || 1;
      const age = clamp((time - p.t) / p.life, 0, 1);
      // Pointed at the start, full width after a few points, thinning with age.
      const w = 9 * (1 - age) * Math.min(1, i / Math.min(6, n - 1));
      widths.push(w);
      left.push(p.x - (dy / len) * w, p.y + (dx / len) * w);
      right.push(p.x + (dy / len) * w, p.y - (dx / len) * w);
    }

    const color = blade.cutting || pts.some((p) => p.cut) ? blade.color : 'rgba(255,255,255,0.35)';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;

    // Glow: one stroke per segment so it tapers with the ribbon.
    for (const [spread, alpha] of [[4, 0.12], [2.2, 0.22]]) {
      ctx.globalAlpha = alpha;
      for (let i = 1; i < n; i++) {
        if (widths[i] < GLOW_MIN_WIDTH) continue; // faded: the ribbon is enough
        ctx.lineWidth = widths[i] * spread + 1;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < n; i++) ctx.lineTo((left[i * 2] + pts[i].x) / 2, (left[i * 2 + 1] + pts[i].y) / 2);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo((right[i * 2] + pts[i].x) / 2, (right[i * 2 + 1] + pts[i].y) / 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
