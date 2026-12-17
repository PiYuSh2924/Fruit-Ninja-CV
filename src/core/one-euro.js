// One Euro filter (Casiez, Roussel & Vogel, CHI 2012).
//
// Hand landmarks jitter by a few pixels every frame. A plain low-pass filter
// removes jitter but adds lag, which feels terrible for fast swipes. The One
// Euro filter adapts its cutoff to the signal's speed: heavy smoothing while
// the finger is nearly still, almost none during a swipe.

function smoothingFactor(dt, cutoff) {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

export class OneEuroFilter {
  /**
   * @param minCutoff  Hz; lower = smoother when slow (more lag)
   * @param beta       speed coefficient; higher = less lag when fast
   * @param dCutoff    Hz; cutoff for the derivative estimate
   */
  constructor({ minCutoff = 1.5, beta = 0.01, dCutoff = 1 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.x = null;
    this.dx = 0;
    this.t = null;
  }

  /** Filter sample `value` taken at time `t` (seconds). */
  filter(value, t) {
    if (this.x === null || this.t === null || t <= this.t) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = t - this.t;
    this.t = t;

    const rawDx = (value - this.x) / dt;
    this.dx += smoothingFactor(dt, this.dCutoff) * (rawDx - this.dx);

    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += smoothingFactor(dt, cutoff) * (value - this.x);
    return this.x;
  }
}

/** Convenience pair of filters for a 2D point. */
export class OneEuroFilter2D {
  constructor(options) {
    this.fx = new OneEuroFilter(options);
    this.fy = new OneEuroFilter(options);
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }

  filter(x, y, t) {
    return { x: this.fx.filter(x, t), y: this.fy.filter(y, t) };
  }

  /**
   * Extrapolate the filtered point `lead` seconds ahead using the filter's
   * own velocity estimate, capped at `maxStep` so a misdetection can never
   * fling the blade across the screen.
   */
  predict(lead, maxStep = Infinity) {
    let dx = this.fx.dx * lead;
    let dy = this.fy.dx * lead;
    const len = Math.hypot(dx, dy);
    if (len > maxStep) {
      dx *= maxStep / len;
      dy *= maxStep / len;
    }
    return { x: this.fx.x + dx, y: this.fy.x + dy };
  }
}
