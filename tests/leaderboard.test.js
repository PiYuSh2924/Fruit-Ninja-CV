import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';
import { Leaderboard } from '../src/leaderboard/leaderboard.js';
import { NAME_PATTERN, randomName } from '../src/leaderboard/names.js';

const CONFIG = { url: 'https://example.test/', key: 'public-key' };

test('random names always match the shape the database accepts', () => {
  const rng = createRng(7);
  for (let i = 0; i < 500; i++) assert.ok(NAME_PATTERN.test(randomName(rng)));
});

test('without a backend the board shows this device and sends nothing', async () => {
  let calls = 0;
  const board = new Leaderboard({ url: '', key: '' }, async () => calls++);
  assert.equal(await board.submit('classic', 50), false);
  const { rows, scope } = await board.top('classic', 50);
  assert.equal(scope, 'local');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].score, 50);
  assert.equal(calls, 0);
});

test('a submission contains only the id, name, mode and score', async () => {
  let sent;
  const board = new Leaderboard(CONFIG, async (url, options) => {
    sent = { url, body: JSON.parse(options.body) };
    return { ok: true, status: 204 };
  });
  assert.equal(await board.submit('blitz', 120), true);
  assert.equal(sent.url, 'https://example.test/rest/v1/rpc/submit_score');
  assert.deepEqual(Object.keys(sent.body).sort().join(), 'p_device,p_mode,p_name,p_score');
});

test('the board marks your own row and survives an outage', async () => {
  const board = new Leaderboard(CONFIG, async () => ({
    ok: true,
    status: 200,
    json: async () => [{ name: 'Neon Kiwi 100', score: 90 }, { name: board.device.name, score: 40 }],
  }));
  const online = await board.top('classic', 40);
  assert.deepEqual(online.rows.map((r) => r.you).join(), 'false,true');

  const down = new Leaderboard(CONFIG, async () => { throw new Error('offline'); });
  assert.equal((await down.top('classic', 40)).scope, 'offline');
  assert.equal(await down.submit('classic', 40), false);
});
