import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAVITY } from '../src/config.js';
import { createRng } from '../src/core/rng.js';
import { difficultyAt, launchVelocity, planWave } from '../src/game/spawner.js';

const W = 1777;
const H = 1000;

/** Simulate a throw analytically and return its apex height and landing x. */
function trajectory(spec) {
  const tApex = -spec.vy / GRAVITY;
  const apexY = spec.y + spec.vy * tApex + 0.5 * GRAVITY * tApex * tApex;
  const tLand = 2 * tApex;
  return { apexY, landingX: spec.x + spec.vx * tLand };
}

test('launchVelocity reaches the requested apex and landing point', () => {
  const { vx, vy } = launchVelocity(200, 1050, 300, 900);
  const { apexY, landingX } = trajectory({ x: 200, y: 1050, vx, vy });
  assert.ok(Math.abs(apexY - 300) < 1e-6, `apex ${apexY}`);
  assert.ok(Math.abs(landingX - 900) < 1e-6, `landing ${landingX}`);
});

test('every planned throw peaks on screen and lands inside it', () => {
  const rng = createRng(42);
  for (let i = 0; i < 500; i++) {
    const wave = planWave(rng, { elapsed: i, width: W, height: H });
    for (const spec of wave) {
      const { apexY, landingX } = trajectory(spec);
      assert.ok(apexY > 0.1 * H && apexY < 0.45 * H, `apex ${apexY}`);
      assert.ok(landingX >= 0.08 * W - 1e-6 && landingX <= 0.92 * W + 1e-6, `landing ${landingX}`);
      assert.ok(spec.y > H, 'spawns below the screen');
    }
  }
});

test('the same seed produces the same wave', () => {
  const a = planWave(createRng(7), { elapsed: 30, width: W, height: H });
  const b = planWave(createRng(7), { elapsed: 30, width: W, height: H });
  assert.deepEqual(a, b);
});

test('a wave never opens with a bomb, and bombs can be switched off', () => {
  const rng = createRng(3);
  for (let i = 0; i < 300; i++) {
    const wave = planWave(rng, { elapsed: 200, width: W, height: H });
    assert.equal(wave[0].kind, 'fruit');
    const safe = planWave(rng, { elapsed: 200, width: W, height: H, bombs: false });
    assert.ok(safe.every((s) => s.kind === 'fruit'));
  }
});

test('difficulty ramps up and then holds', () => {
  const start = difficultyAt(0);
  const late = difficultyAt(120);
  assert.ok(late.waveInterval < start.waveInterval);
  assert.ok(late.maxWave > start.maxWave);
  assert.ok(late.bombChance > start.bombChance);
  assert.deepEqual(difficultyAt(500), late);
});

test('power-ups appear occasionally and can be switched off', () => {
  const rng = createRng(11);
  let specials = 0;
  let total = 0;
  for (let i = 0; i < 2000; i++) {
    for (const s of planWave(rng, { elapsed: 60, width: W, height: H })) {
      total++;
      if (s.def.effect) specials++;
    }
    const off = planWave(rng, { elapsed: 60, width: W, height: H, specials: false });
    assert.ok(off.every((s) => !s.def.effect));
  }
  const rate = specials / total;
  assert.ok(rate > 0.01 && rate < 0.08, `rate ${rate}`);
});
