import { BLADE } from './config.js';
import { startLoop } from './core/loop.js';
import { createRng } from './core/rng.js';
import { Game } from './game/game.js';
import { Blade } from './input/blade.js';
import { HandTracker } from './input/hand-tracker.js';
import { PointerInput } from './input/pointer.js';
import { Fx } from './render/fx.js';
import { Renderer } from './render/renderer.js';
import { bestScore, submitScore } from './storage.js';
import { DwellCursor } from './ui/dwell.js';
import { Hud } from './ui/hud.js';

const $ = (sel) => document.querySelector(sel);

const canvas = $('#stage');
const renderer = new Renderer(canvas);
const fx = new Fx();
let world = renderer.resize();

// ---------- Input ----------

const pointerBlade = new Blade('pointer', { minSpeed: BLADE.minSliceSpeed.pointer });
new PointerInput(canvas, pointerBlade, (x, y) => renderer.toWorld(x, y));

const tracker = new HandTracker($('#camera'));
const HAND_COLORS = ['#7df9ff', '#ff5cf4'];
const handBlades = new Map(); // tracker hand id -> Blade
const dwell = new DwellCursor($('#dwell'));

let inputMode = 'pointer'; // 'pointer' | 'hands'
const view = { cameraFeed: true, skeleton: false };

function bladeForHand(id) {
  if (!handBlades.has(id)) {
    handBlades.set(id, new Blade(id, {
      minSpeed: BLADE.minSliceSpeed.hand,
      color: HAND_COLORS[handBlades.size % HAND_COLORS.length],
    }));
  }
  return handBlades.get(id);
}

async function enableHands() {
  setStatus('Loading hand tracking…', 'busy');
  await tracker.start((state, message) => {
    if (state === 'ready') setStatus('Hand tracking on. Point with your index finger.', 'ok', 3500);
    if (state === 'error') setStatus(message, 'error');
  });
  return tracker.ready;
}

// ---------- UI ----------

const hud = new Hud($('#hud'));
const screens = { menu: $('#menu'), gameover: $('#gameover') };
const statusEl = $('#status');
let statusTimer = 0;

function setStatus(text, tone = 'ok', hideAfterMs = 0) {
  clearTimeout(statusTimer);
  statusEl.textContent = text;
  statusEl.dataset.tone = tone;
  statusEl.hidden = !text;
  if (hideAfterMs) statusTimer = setTimeout(() => (statusEl.hidden = true), hideAfterMs);
}

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  hud.show(name === null);
}

// ---------- Game flow ----------

let phase = 'menu';
let best = 0;
let game = createGame('attract');

function createGame(mode) {
  return new Game({
    mode,
    width: world.width,
    height: world.height,
    rng: createRng(),
    emit: onGameEvent,
  });
}

async function startRun(mode, withInput = inputMode) {
  if (withInput === 'hands' && !tracker.ready) {
    const ok = await enableHands();
    if (!ok) return; // stay on the current screen; the status explains why
  }
  inputMode = withInput;
  document.body.dataset.input = inputMode;
  phase = 'playing';
  game = createGame(mode);
  fx.reset();
  best = bestScore(mode);
  show(null);
}

function backToMenu() {
  phase = 'menu';
  game = createGame('attract');
  fx.reset();
  show('menu');
}

function onGameEvent(type, payload) {
  fx.onEvent(type, payload);
  if (type === 'gameover') {
    const isBest = submitScore(game.mode, payload.score);
    phase = 'ending';
    // Let the final cut or explosion play out before the results card.
    setTimeout(() => showResults(payload, isBest), 1100);
  }
}

function showResults({ score, stats, reason }, isBest) {
  phase = 'results';
  $('#final-score').textContent = score.toLocaleString();
  $('#final-best').textContent = bestScore(game.mode).toLocaleString();
  $('#final-reason').textContent = reason === 'bomb' ? 'Bomb hit.' : 'Out of lives.';
  $('#final-new-best').hidden = !isBest;
  $('#stat-sliced').textContent = stats.sliced;
  $('#stat-combo').textContent = stats.bestCombo;
  $('#stat-streak').textContent = stats.bestStreak;
  show('gameover');
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  switch (el.dataset.action) {
    case 'play':
      startRun('classic', el.dataset.input ?? inputMode);
      break;
    case 'menu':
      backToMenu();
      break;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'c' || e.key === 'C') view.cameraFeed = !view.cameraFeed;
  if (e.key === 'd' || e.key === 'D') view.skeleton = !view.skeleton;
});

window.addEventListener('resize', () => {
  world = renderer.resize();
  game.resize(world.width, world.height);
});

// ---------- Frame ----------

let handHintShown = false;

startLoop((dt, now) => {
  const hands = tracker.ready ? tracker.update(now, world) : [];

  // Feed each visible hand's fingertip into its own blade; lift hidden ones.
  const visible = new Set();
  for (const hand of hands) {
    visible.add(hand.id);
    bladeForHand(hand.id).push(hand.tip.x, hand.tip.y, now);
  }
  for (const [id, blade] of handBlades) if (!visible.has(id)) blade.lift();

  const blades = [pointerBlade, ...handBlades.values()];
  for (const blade of blades) {
    blade.prune(now);
    game.slice(blade.takeSegments());
  }
  game.update(dt);
  fx.update(dt * game.timeScale);

  // Hands drive the menus through hover-to-press.
  const menuOpen = phase === 'menu' || phase === 'results';
  const lead = hands[0];
  dwell.update(menuOpen && lead ? { x: lead.tip.x * renderer.scale, y: lead.tip.y * renderer.scale } : null, dt);

  if (phase === 'playing' && inputMode === 'hands') {
    const lost = now - tracker.lastSeen > 1.5;
    if (lost !== handHintShown) {
      handHintShown = lost;
      if (lost) setStatus('Show your hand to the camera.', 'warn');
      else statusEl.hidden = true;
    }
  }

  if (phase === 'playing' || phase === 'ending') hud.update(game, best);

  renderer.render({
    game,
    blades,
    time: now,
    camera: tracker.ready ? { video: tracker.video, opacity: view.cameraFeed ? 0.35 : 0 } : null,
    hands,
    skeleton: view.skeleton,
    fx,
  });
});

show('menu');
