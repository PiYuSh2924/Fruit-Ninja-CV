import { BLADE } from '../config.js';
import { distance } from '../core/geometry.js';

// Trail points closer together than this are merged. High-rate mice send up
// to 1000 samples a second, far more than a trail needs.
const MIN_POINT_GAP = 28; // world units

/**
 * One blade: a trail of points plus the cutting segments it made. Any input
 * device (pointer, hand) just pushes points into a Blade; the game never
 * needs to know where they came from.
 *
 * Segments cut twice over: once when they are made (`takeSegments`), and then
 * for a while after as a slash hanging in the air (`lingering`).
 */
export class Blade {
  constructor(id, {
    minSpeed = BLADE.minSliceSpeed.pointer,
    trailSeconds = BLADE.trailSeconds,
    lingerSeconds = BLADE.lingerSeconds,
    color = '#7df9ff',
  } = {}) {
    this.id = id;
    this.minSpeed = minSpeed;
    this.trailSeconds = trailSeconds;
    this.lingerSeconds = lingerSeconds;
    this.color = color;
    this.clear();
  }

  /** Forget everything, e.g. when a new run starts. */
  clear() {
    this.points = []; // { x, y, t, cut, start, life }
    this.pending = [];
    this.slashes = [];
    this.last = null;
    this.down = false;
    this.speed = 0;
  }

  /** Add a sample at world position (x, y), time t in seconds. */
  push(x, y, t) {
    const prev = this.down ? this.last : null;
    this.down = true;
    this.last = { x, y, t };

    let cut = false;
    if (prev && t > prev.t) {
      const speed = distance(prev.x, prev.y, x, y) / (t - prev.t);
      // Smoothed speed drives the visuals; the cut gate also accepts the raw
      // speed, so the very first fast sample of a swipe already cuts instead
      // of waiting a frame for the average to catch up.
      this.speed = this.speed * 0.4 + speed * 0.6;
      cut = Math.max(this.speed, speed) >= this.minSpeed;
      if (cut) {
        const segment = { ax: prev.x, ay: prev.y, bx: x, by: y, speed: this.speed, blade: this.id };
        this.pending.push(segment);
        this.slashes.push({ ...segment, t });
      }
    }
    this.#addPoint(x, y, t, cut, prev === null);
  }

  #addPoint(x, y, t, cut, start) {
    const tail = this.points[this.points.length - 1];
    const before = this.points[this.points.length - 2];
    // While the newest point is still close to the one before it, slide it
    // along instead of adding another, so the tip never trails the input.
    if (!start && before && !tail.start && distance(before.x, before.y, tail.x, tail.y) < MIN_POINT_GAP) {
      Object.assign(tail, { x, y, t });
      if (cut) {
        this.#keep(before);
        this.#keep(tail);
      }
      return;
    }
    // The point a slash starts from has to stay visible as long as the slash.
    if (cut && tail && !start) this.#keep(tail);
    const point = { x, y, t, cut: false, start, life: this.trailSeconds };
    if (cut) this.#keep(point);
    this.points.push(point);
  }

  #keep(point) {
    point.cut = true;
    point.life = this.lingerSeconds;
  }

  /** Pen up: the next push starts a fresh stroke instead of joining this one. */
  lift() {
    this.down = false;
    this.speed = 0;
  }

  /** Drop trail points and slashes that have outlived their time. */
  prune(now) {
    let i = 0;
    while (i < this.points.length && now - this.points[i].t > this.points[i].life) i++;
    if (i > 0) this.points.splice(0, i);

    let j = 0;
    while (j < this.slashes.length && now - this.slashes[j].t > this.lingerSeconds) j++;
    if (j > 0) this.slashes.splice(0, j);
  }

  /** Segments fast enough to cut, collected since the previous call. */
  takeSegments() {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /** Recent slashes that still hang in the air. */
  lingering() {
    return this.slashes;
  }

  /** True when the blade is currently moving fast enough to cut. */
  get cutting() {
    return this.down && this.speed >= this.minSpeed;
  }
}
