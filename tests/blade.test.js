import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Blade } from '../src/input/blade.js';
import { createRng } from '../src/core/rng.js';
import { BOMB, FRUITS } from '../src/game/fruit-types.js';
import { Game } from '../src/game/game.js';

function slash(blade) {
  blade.push(100, 500, 1);
  blade.push(300, 500, 1.03);
  blade.push(500, 500, 1.06);
}

test('a fast slash hangs in the air for a second', () => {
  const blade = new Blade('b');
  slash(blade);
  blade.prune(1.9);
  assert.equal(blade.lingering().length, 2);
  assert.ok(blade.points.length >= 2, 'and stays visible');
  blade.prune(2.2);
  assert.equal(blade.lingering().length, 0);
  assert.equal(blade.points.length, 0);
});

test('slow movement leaves no slash', () => {
  const blade = new Blade('b');
  blade.push(100, 500, 1);
  blade.push(110, 500, 1.1);
  assert.equal(blade.lingering().length, 0);
  blade.prune(1.3);
  assert.equal(blade.points.length, 0);
});

test('lifting the blade starts a new stroke instead of cutting across the gap', () => {
  const blade = new Blade('b');
  slash(blade);
  blade.lift();
  blade.push(1500, 100, 1.1);
  assert.equal(blade.lingering().length, 2);
  assert.equal(blade.points.at(-1).start, true);
});

test('a lingering slash cuts fruit but never sets off a bomb', () => {
  const game = new Game({ mode: 'classic', width: 1600, height: 1000, rng: createRng(1), emit: () => {} });
  for (const [kind, def] of [['fruit', FRUITS[0]], ['bomb', BOMB]]) {
    game.throwables.push({ id: kind, kind, def, r: def.radius, x: 300, y: 500, vx: 0, vy: 0, rot: 0, spin: 0, sliced: false });
  }
  const blade = new Blade('b');
  slash(blade);
  game.slice(blade.lingering(), { lingering: true });
  assert.equal(game.over, false);
  assert.deepEqual(game.throwables.map((t) => t.kind), ['bomb']);
  game.slice(blade.takeSegments());
  assert.equal(game.over, true);
});
