import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OneEuroFilter } from '../src/core/one-euro.js';
import { landmarkToWorld, matchHands } from '../src/input/hand-tracker.js';

test('first sample passes through unchanged', () => {
  const f = new OneEuroFilter();
  assert.equal(f.filter(42, 0), 42);
});

test('jitter around a still point is strongly reduced', () => {
  const f = new OneEuroFilter({ minCutoff: 1.5, beta: 0.01 });
  let maxDev = 0;
  for (let i = 0; i < 120; i++) {
    const noisy = 500 + (i % 2 ? 6 : -6);
    const out = f.filter(noisy, i / 30);
    if (i > 30) maxDev = Math.max(maxDev, Math.abs(out - 500));
  }
  assert.ok(maxDev < 3, `deviation ${maxDev}`);
});

test('a fast swipe is followed with little lag', () => {
  const f = new OneEuroFilter({ minCutoff: 1.5, beta: 0.01 });
  let out = 0;
  for (let i = 0; i <= 10; i++) out = f.filter(i * 150, i / 30); // 4500 units/s
  assert.ok(1500 - out < 150, `lag ${1500 - out}`);
});

test('reset forgets history', () => {
  const f = new OneEuroFilter();
  f.filter(0, 0);
  f.filter(10, 0.1);
  f.reset();
  assert.equal(f.filter(900, 0.2), 900);
});

test('landmarks are mirrored and cover-fitted to the world', () => {
  const video = { width: 1280, height: 720 };
  const world = { width: 1600, height: 1000 };
  const centre = landmarkToWorld({ x: 0.5, y: 0.5 }, video, world);
  assert.deepEqual(centre, { x: 800, y: 500 });
  // Camera-left appears on screen-right, as in a mirror.
  const left = landmarkToWorld({ x: 0.3, y: 0.5 }, video, world);
  assert.ok(left.x > 800);
  // Parts of the image cropped by the cover fit never map outside the world.
  const corner = landmarkToWorld({ x: 0, y: 0 }, video, world);
  assert.deepEqual(corner, { x: 1600, y: 0 });
});

test('a landmark sits exactly on the same spot of the cover-fitted video', () => {
  // 4:3 camera on a 16:10 world: scaled by 2.5, so 100 units crop off top and bottom.
  const p = landmarkToWorld({ x: 0.1, y: 0.2 }, { width: 640, height: 480 }, { width: 1600, height: 1000 });
  assert.ok(Math.abs(p.x - 1440) < 1e-9);
  assert.ok(Math.abs(p.y - 140) < 1e-9);
});

test('hands keep their id when the detection order swaps', () => {
  const previous = [{ id: 0, x: 200, y: 500 }, { id: 1, x: 1400, y: 500 }];
  assert.deepEqual(matchHands(previous, [{ x: 1350, y: 480 }, { x: 260, y: 520 }]), [1, 0]);
});

test('a hand that appears far away gets an unused id', () => {
  const previous = [{ id: 0, x: 100, y: 500 }];
  assert.deepEqual(matchHands(previous, [{ x: 1500, y: 500 }]), [1]);
  assert.deepEqual(matchHands([], [{ x: 0, y: 0 }, { x: 900, y: 0 }]), [0, 1]);
});

test('prediction leads a moving point and is capped', async () => {
  const { OneEuroFilter2D } = await import('../src/core/one-euro.js');
  const f = new OneEuroFilter2D({ minCutoff: 1.8, beta: 0.05 });
  let out;
  for (let i = 0; i <= 10; i++) out = f.filter(i * 100, 0, i / 30); // 3000 units/s to the right
  const ahead = f.predict(0.035);
  assert.ok(ahead.x > out.x, 'predicts in the direction of motion');
  const capped = f.predict(10, 50);
  assert.ok(Math.abs(capped.x - out.x - 50) < 1e-6, 'never jumps further than the cap');
});
