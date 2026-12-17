import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleOf, closestPointOnSegment, segmentIntersectsCircle } from '../src/core/geometry.js';

test('closest point clamps to the segment ends', () => {
  assert.deepEqual(closestPointOnSegment(0, 0, 10, 0, -5, 3), { x: 0, y: 0, t: 0 });
  assert.deepEqual(closestPointOnSegment(0, 0, 10, 0, 15, 3), { x: 10, y: 0, t: 1 });
  assert.deepEqual(closestPointOnSegment(0, 0, 10, 0, 4, 3), { x: 4, y: 0, t: 0.4 });
});

test('a zero-length segment behaves like a point', () => {
  assert.equal(segmentIntersectsCircle(5, 5, 5, 5, 5, 8, 3), true);
  assert.equal(segmentIntersectsCircle(5, 5, 5, 5, 5, 9, 3), false);
});

test('a swipe straight through a fruit hits it', () => {
  assert.equal(segmentIntersectsCircle(-100, 0, 100, 0, 0, 10, 20), true);
});

test('a swipe that passes beside a fruit misses it', () => {
  assert.equal(segmentIntersectsCircle(-100, 0, 100, 0, 0, 30, 20), false);
});

test('a short swipe that stops before the fruit misses it', () => {
  assert.equal(segmentIntersectsCircle(-100, 0, -40, 0, 0, 0, 20), false);
});

test('angleOf follows screen coordinates (y down)', () => {
  assert.equal(angleOf(0, 0, 1, 0), 0);
  assert.equal(angleOf(0, 0, 0, 1), Math.PI / 2);
});
