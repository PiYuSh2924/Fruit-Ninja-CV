import { TAU } from '../core/geometry.js';
import { WORLD_HEIGHT } from '../config.js';
import { HAND_CONNECTIONS, INDEX_TIP } from '../input/hand-tracker.js';
import { drawBomb, drawCutFace, drawFruitBody } from './fruit-art.js';

/**
 * Canvas renderer. Owns the world <-> screen mapping: the world is always
 * WORLD_HEIGHT units tall, so `scale` converts world units to CSS pixels.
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
   * @param frame.camera  { video, opacity } to draw the webcam behind the game
   * @param frame.hands   tracked hands (world units) for the overlay
   * @param frame.skeleton draw the full landmark skeleton, not just fingertips
   */
  render({ game, blades, time, camera = null, hands = [], skeleton = false, fx = null }) {
    const { ctx } = this;
    const base = this.dpr * this.scale;
    ctx.setTransform(base, 0, 0, base, 0, 0);

    this.#background(ctx);
    if (camera?.opacity > 0 && camera.video.readyState >= 2) this.#camera(ctx, camera);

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
    if (game) this.#effectTint(ctx, game, time);
    fx?.drawFlash(ctx, this.width, this.height);
  }

  /** Coloured edge glow while a power-up is active. */
  #effectTint(ctx, game, time) {
    const { slowmo, frenzy } = game.effects;
    const tints = [];
    if (slowmo > 0) tints.push(['127,216,255', Math.min(1, slowmo / 0.5)]);
    if (frenzy > 0) tints.push(['255,209,102', Math.min(1, frenzy / 0.5)]);
    for (const [rgb, fade] of tints) {
      const pulse = 0.8 + 0.2 * Math.sin(time * 5);
      const g = ctx.createRadialGradient(
        this.width / 2, this.height / 2, this.height * 0.45,
        this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.75,
      );
      g.addColorStop(0, `rgba(${rgb},0)`);
      g.addColorStop(1, `rgba(${rgb},${0.35 * fade * pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  /** Mirrored, cover-fitted webcam feed, matching landmarkToWorld(). */
  #camera(ctx, { video, opacity }) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const s = Math.max(this.width / vw, this.height / vh);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(this.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, (this.width - vw * s) / 2, (this.height - vh * s) / 2, vw * s, vh * s);
    ctx.restore();

    // Tint so the feed sits behind the game instead of competing with it.
    ctx.fillStyle = 'rgba(7,6,15,0.45)';
    ctx.fillRect(0, 0, this.width, this.height);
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

  #background(ctx) {
    const { width: w, height: h } = this;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0d0b1f');
    g.addColorStop(1, '#05040c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Faint perspective grid gives depth without competing with the fruit.
    ctx.strokeStyle = 'rgba(125,249,255,0.05)';
    ctx.lineWidth = 1 / this.scale;
    const step = 80;
    ctx.beginPath();
    for (let x = (w % step) / 2; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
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

  /** Tapered, glowing ribbon through the blade's recent points. */
  #trail(ctx, blade, time) {
    const pts = blade.points;
    if (pts.length < 2) return;

    const left = [];
    const right = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[Math.min(i + 1, n - 1)];
      const o = pts[Math.max(i - 1, 0)];
      const dx = q.x - o.x;
      const dy = q.y - o.y;
      const len = Math.hypot(dx, dy) || 1;
      const age = Math.min(1, (time - p.t) / blade.trailSeconds);
      const w = 9 * (1 - age) * (i / (n - 1));
      left.push([p.x - (dy / len) * w, p.y + (dx / len) * w]);
      right.push([p.x + (dy / len) * w, p.y - (dx / len) * w]);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = blade.color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = blade.cutting ? blade.color : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const [x, y] of left) ctx.lineTo(x, y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < n; i++) ctx.lineTo((left[i][0] + pts[i].x) / 2, (left[i][1] + pts[i].y) / 2);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo((right[i][0] + pts[i].x) / 2, (right[i][1] + pts[i].y) / 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
