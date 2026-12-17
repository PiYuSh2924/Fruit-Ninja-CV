import { BLADE } from '../config.js';
import { distance } from '../core/geometry.js';

/**
 * One blade: a short-lived trail of points plus the cutting segments made
 * since the game last asked. Any input device (pointer, hand) just pushes
 * points into a Blade; the game never needs to know where they came from.
 */
export class Blade {
  constructor(id, { minSpeed = BLADE.minSliceSpeed.pointer, trailSeconds = BLADE.trailSeconds, color = '#7df9ff' } = {}) {
    this.id = id;
    this.minSpeed = minSpeed;
    this.trailSeconds = trailSeconds;
    this.color = color;
    this.points = [];
    this.pending = [];
    this.down = false;
    this.speed = 0;
  }

  /** Add a sample at world position (x, y), time t in seconds. */
  push(x, y, t) {
    const prev = this.down ? this.points[this.points.length - 1] : null;
    this.down = true;
    this.points.push({ x, y, t });

    if (prev && t > prev.t) {
      const speed = distance(prev.x, prev.y, x, y) / (t - prev.t);
      // Smoothed speed drives the visuals; the cut gate also accepts the raw
      // speed, so the very first fast sample of a swipe already cuts instead
      // of waiting a frame for the average to catch up.
      this.speed = this.speed * 0.4 + speed * 0.6;
      if (Math.max(this.speed, speed) >= this.minSpeed) {
        this.pending.push({ ax: prev.x, ay: prev.y, bx: x, by: y, speed: this.speed, blade: this.id });
      }
    }
  }

  /** Pen up: the next push starts a fresh stroke instead of joining this one. */
  lift() {
    this.down = false;
    this.speed = 0;
  }

  /** Drop trail points older than the trail lifetime. */
  prune(now) {
    const cutoff = now - this.trailSeconds;
    let i = 0;
    while (i < this.points.length && this.points[i].t < cutoff) i++;
    if (i > 0) this.points.splice(0, i);
  }

  /** Segments fast enough to cut, collected since the previous call. */
  takeSegments() {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /** True when the blade is currently moving fast enough to cut. */
  get cutting() {
    return this.down && this.speed >= this.minSpeed;
  }
}
