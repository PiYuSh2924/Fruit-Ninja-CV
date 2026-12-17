import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';
import { Game } from '../src/game/game.js';
import { ComboTracker, comboBonus, multiplierFor } from '../src/game/scoring.js';
import { FRUITS, BOMB } from '../src/game/fruit-types.js';

function newGame(mode = 'classic') {
  const events = [];
  const game = new Game({
    mode,
    width: 1600,
    height: 1000,
    rng: createRng(1),
    emit: (type, payload) => events.push({ type, payload }),
  });
  game.spawnTimer = Infinity; // tests place fruit by hand
  return { game, events };
}

function place(game, kind, x, y, def = kind === 'bomb' ? BOMB : FRUITS[0]) {
  const t = { id: Math.random(), kind, def, r: def.radius, x, y, vx: 0, vy: 0, rot: 0, spin: 0, sliced: false };
  game.throwables.push(t);
  return t;
}

const swipe = (ax, ay, bx, by) => [{ ax, ay, bx, by, speed: 2000 }];

test('slicing a fruit scores it and splits it into two halves', () => {
  const { game, events } = newGame();
  place(game, 'fruit', 500, 500);
  game.slice(swipe(400, 500, 600, 500));
  assert.equal(game.score, FRUITS[0].points);
  assert.equal(game.throwables.length, 0);
  assert.equal(game.halves.length, 2);
  assert.equal(events[0].type, 'slice');
});

test('one swipe through three fruit pays a combo bonus once it settles', () => {
  const { game, events } = newGame();
  for (const x of [300, 500, 700]) place(game, 'fruit', x, 500);
  game.slice(swipe(200, 500, 800, 500));
  game.update(0.5);
  const combo = events.find((e) => e.type === 'combo');
  assert.ok(combo, 'combo event fired');
  assert.equal(combo.payload.count, 3);
  assert.equal(game.score, 3 * FRUITS[0].points + comboBonus(3));
});

test('a bomb ends a classic run', () => {
  const { game, events } = newGame();
  place(game, 'bomb', 500, 500);
  game.slice(swipe(400, 500, 600, 500));
  assert.equal(game.over, true);
  assert.equal(game.endReason, 'bomb');
  assert.ok(events.some((e) => e.type === 'gameover'));
});

test('dropping a fruit costs a life and resets the streak', () => {
  const { game } = newGame();
  game.streak = 12;
  const fruit = place(game, 'fruit', 500, 1100);
  fruit.vy = 100;
  game.update(0.016);
  assert.equal(game.lives, 2);
  assert.equal(game.streak, 0);
});

test('a falling bomb is harmless', () => {
  const { game } = newGame();
  const bomb = place(game, 'bomb', 500, 1100);
  bomb.vy = 100;
  game.update(0.016);
  assert.equal(game.lives, 3);
  assert.equal(game.over, false);
});

test('attract mode never scores or ends', () => {
  const { game } = newGame('attract');
  place(game, 'fruit', 500, 500);
  game.slice(swipe(400, 500, 600, 500));
  const dropped = place(game, 'fruit', 500, 1100);
  dropped.vy = 100;
  game.update(0.016);
  assert.equal(game.score, 0);
  assert.equal(game.over, false);
});

test('multiplier tiers', () => {
  assert.deepEqual([0, 7, 8, 19, 20, 39, 40, 100].map(multiplierFor), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('combo tracker groups hits inside the window', () => {
  const combo = new ComboTracker(0.25);
  combo.register(0);
  combo.register(0.1);
  combo.register(0.2);
  assert.equal(combo.poll(0.3), null, 'still open');
  assert.equal(combo.poll(0.5).count, 3);
  assert.equal(combo.poll(0.6), null, 'already reported');
});

test('cutting a frost fruit slows the world for a few seconds of real time', async () => {
  const { SPECIALS, EFFECT_SECONDS } = await import('../src/game/fruit-types.js');
  const { game, events } = newGame();
  const frost = SPECIALS.find((d) => d.effect === 'slowmo');
  place(game, 'fruit', 500, 500, frost);
  game.slice(swipe(400, 500, 600, 500));
  assert.ok(events.some((e) => e.type === 'special' && e.payload.effect === 'slowmo'));
  assert.ok(game.timeScale < 1);
  const before = game.elapsed;
  game.update(1);
  assert.ok(game.elapsed - before < 0.5, 'game time runs slower than real time');
  game.update(EFFECT_SECONDS.slowmo);
  assert.equal(game.timeScale, 1);
});

test('frenzy doubles points', async () => {
  const { SPECIALS } = await import('../src/game/fruit-types.js');
  const { game } = newGame();
  place(game, 'fruit', 500, 500, SPECIALS.find((d) => d.effect === 'frenzy'));
  game.slice(swipe(400, 500, 600, 500));
  const after = game.score;
  place(game, 'fruit', 500, 300);
  game.slice(swipe(400, 300, 600, 300));
  assert.equal(game.score - after, FRUITS[0].points * 2);
});

test('letting a power-up fall costs nothing', async () => {
  const { SPECIALS } = await import('../src/game/fruit-types.js');
  const { game } = newGame();
  const p = place(game, 'fruit', 500, 1100, SPECIALS[0]);
  p.vy = 100;
  game.update(0.016);
  assert.equal(game.lives, 3);
});

test('blitz: the clock ends the run, misses cost no lives', () => {
  const { game, events } = newGame('blitz');
  const dropped = place(game, 'fruit', 500, 1100);
  dropped.vy = 100;
  game.update(0.016);
  assert.equal(game.over, false);
  for (let i = 0; i < 61 * 20; i++) game.update(0.05);
  assert.equal(game.over, true);
  assert.equal(game.endReason, 'time');
  assert.ok(events.some((e) => e.type === 'gameover'));
});

test('blitz: a bomb costs time and the streak, not the run', async () => {
  const { BLITZ_BOMB_PENALTY, BLITZ_SECONDS } = await import('../src/config.js');
  const { game } = newGame('blitz');
  game.streak = 10;
  place(game, 'bomb', 500, 500);
  game.slice(swipe(400, 500, 600, 500));
  assert.equal(game.over, false);
  assert.equal(game.streak, 0);
  assert.equal(game.timeLeft, BLITZ_SECONDS - BLITZ_BOMB_PENALTY);
});
