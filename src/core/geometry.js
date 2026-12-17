// Small, dependency-free geometry helpers. Everything here is pure so it can be
// unit tested in Node without a browser.

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const lerp = (a, b, t) => a + (b - a) * t;

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Angle (radians) of the vector a -> b. */
export function angleOf(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Closest point to p on segment ab, plus its parameter t in [0, 1]. */
export function closestPointOnSegment(ax, ay, bx, by, px, py) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return { x: ax + dx * t, y: ay + dy * t, t };
}

/** True when segment ab touches the circle centred at c with radius r. */
export function segmentIntersectsCircle(ax, ay, bx, by, cx, cy, r) {
  const p = closestPointOnSegment(ax, ay, bx, by, cx, cy);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return dx * dx + dy * dy <= r * r;
}
