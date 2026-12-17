import { GRAVITY } from '../config.js';

let nextId = 1;

/** A whole fruit or bomb in flight. */
export function createThrowable(spec) {
  return {
    id: nextId++,
    kind: spec.kind,
    def: spec.def,
    r: spec.def.radius,
    x: spec.x,
    y: spec.y,
    vx: spec.vx,
    vy: spec.vy,
    rot: spec.rot ?? 0,
    spin: spec.spin ?? 0,
    sliced: false,
  };
}

export function stepBody(body, dt, gravity = GRAVITY) {
  body.vy += gravity * dt;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.rot += body.spin * dt;
}

/**
 * Cut a fruit along `cutAngle`. The two halves are pushed apart along the
 * cut's normal, harder for faster swipes, and keep the parent's skin rotation
 * so the texture lines up at the moment of the cut.
 */
export function splitIntoHalves(fruit, cutAngle, bladeSpeed = 1000) {
  const nx = -Math.sin(cutAngle);
  const ny = Math.cos(cutAngle);
  const push = 110 + Math.min(bladeSpeed, 3000) * 0.06;

  return [-1, 1].map((side) => ({
    id: nextId++,
    def: fruit.def,
    r: fruit.r,
    side,
    x: fruit.x + nx * side * 2,
    y: fruit.y + ny * side * 2,
    vx: fruit.vx * 0.6 + nx * side * push,
    vy: Math.min(fruit.vy, 0) * 0.4 + ny * side * push - 120,
    angle: cutAngle,
    rot: 0,
    spin: side * (1.5 + Math.random() * 2),
    skinRot: fruit.rot - cutAngle,
  }));
}
