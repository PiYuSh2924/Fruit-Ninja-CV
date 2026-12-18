import { Sfx } from './audio/sfx.js';
import { BLADE } from './config.js';
import { startLoop } from './core/loop.js';
import { createRng } from './core/rng.js';
import { Game } from './game/game.js';
import { Blade } from './input/blade.js';
import { HandTracker } from './input/hand-tracker.js';
import { PointerInput } from './input/pointer.js';
import { Leaderboard } from './leaderboard/leaderboard.js';
import { Fx } from './render/fx.js';
import { Renderer } from './render/renderer.js';
import { bestScore, load, save, submitScore } from './storage.js';
import { BoardView } from './ui/board.js';
import { DwellCursor } from './ui/dwell.js';
import { Hud } from './ui/hud.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// ---------- Settings (persisted) ----------

const settings = {
  // Touch screens default to touch; desktops default to the webcam.
  input: window.matchMedia?.('(pointer: coarse)').matches ? 'pointer' : 'hands',
  sound: true,
  cameraFeed: true,
  skeleton: false,
  ...load('settings', {}),
};

function saveSettings() {
  save('settings', settings);
  document.body.dataset.input = settings.input;
  for (const seg of $$('.seg[data-input]')) seg.setAttribute('aria-checked', String(seg.dataset.input === settings.input));
  for (const tool of $$('[data-setting]')) tool.setAttribute('aria-pressed', String(Boolean(settings[tool.dataset.setting])));
  sfx.setMuted(!settings.sound);
}

// ---------- Core systems ----------

const canvas = $('#stage');
const tintEl = $('#tint');
const cameraEl = $('#camera');
const renderer = new Renderer(canvas);
const fx = new Fx();
const sfx = new Sfx({ muted: !settings.sound });
let world = renderer.resize();

const pointerBlade = new Blade('pointer', { minSpeed: BLADE.minSliceSpeed.pointer });
new PointerInput(canvas, pointerBlade, (x, y) => renderer.toWorld(x, y));

const tracker = new HandTracker(cameraEl);
const HAND_COLORS = ['#7df9ff', '#ff5cf4'];
const handBlades = new Map(); // tracker hand id -> Blade
const dwell = new DwellCursor($('#dwell'));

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

// ---------- UI helpers ----------

const hud = new Hud($('#hud'));
const leaderboard = new Leaderboard();
const boardView = new BoardView($('#board'));
const screens = { menu: $('#menu'), board: $('#board'), paused: $('#paused'), gameover: $('#gameover') };
const statusEl = $('#status');
const pauseTool = $('[data-tool="pause"]');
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
  hud.show(name === null || name === 'paused');
  pauseTool.hidden = name !== null;
  if (name === 'menu') refreshBests();
}

function openBoard(mode) {
  show('board');
  boardView.show(mode, async () => {
    // Push this device's best first, so scores made offline appear too.
    await leaderboard.submit(mode, bestScore(mode));
    return leaderboard.top(mode, bestScore(mode));
  });
}

async function shareGame() {
  const url = location.origin + location.pathname;
  const top = Math.max(bestScore('classic'), bestScore('blitz'));
  const text = top > 0 ? `I scored ${top} in Reflex Blade. Beat that!` : 'Slice fruit with your bare hands in Reflex Blade.';
  try {
    if (navigator.share) await navigator.share({ title: 'Reflex Blade', text, url });
    else {
      await navigator.clipboard.writeText(url);
      setStatus('Link copied. Send it to anyone; it runs in their browser.', 'ok', 3500);
    }
  } catch (err) {
    // Closing the share sheet is not an error. Anything else (a hover-press
    // carries no user gesture, for instance) falls back to showing the link.
    if (err?.name !== 'AbortError') setStatus(`Share this link: ${url}`, 'ok', 8000);
  }
}

function refreshBests() {
  for (const el of $$('[data-best]')) el.textContent = bestScore(el.dataset.best).toLocaleString();
}

// ---------- Game flow ----------

let phase = 'menu'; // menu | playing | paused | ending | results
let best = 0;
let lastMode = 'classic';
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

async function startRun(mode) {
  if (settings.input === 'hands' && !tracker.ready) {
    const ok = await enableHands();
    if (!ok) return; // stay put; the status message explains what went wrong
  }
  lastMode = mode;
  phase = 'playing';
  game = createGame(mode);
  fx.reset();
  // The swipe that pressed Play must not cut the first wave.
  for (const blade of [pointerBlade, ...handBlades.values()]) blade.clear();
  best = bestScore(mode);
  show(null);
}

function backToMenu() {
  phase = 'menu';
  game = createGame('attract');
  fx.reset();
  show('menu');
}

function pause() {
  if (phase !== 'playing') return;
  phase = 'paused';
  show('paused');
}

function resume() {
  if (phase !== 'paused') return;
  phase = 'playing';
  show(null);
}

const END_REASONS = { bomb: 'Bomb hit.', lives: 'Out of lives.', time: "Time's up." };

function onGameEvent(type, payload) {
  fx.onEvent(type, payload);
  if (game.mode === 'attract' && type !== 'slice') return;

  switch (type) {
    case 'launch':
      sfx.launch();
      break;
    case 'slice':
      sfx.slice(payload.chain);
      break;
    case 'combo':
      sfx.combo(payload.count);
      break;
    case 'special':
      sfx.special(payload.effect);
      break;
    case 'bomb':
      sfx.bomb();
      break;
    case 'miss':
      sfx.miss();
      break;
    case 'gameover': {
      const isBest = submitScore(game.mode, payload.score);
      leaderboard.submit(game.mode, bestScore(game.mode));
      phase = 'ending';
      setTimeout(() => sfx.gameOver(), payload.reason === 'bomb' ? 700 : 0);
      // Let the final cut or explosion play out before the results card.
      setTimeout(() => showResults(payload, isBest), 1100);
      break;
    }
  }
}

function showResults({ score, stats, reason }, isBest) {
  if (phase !== 'ending') return;
  phase = 'results';
  $('#final-score').textContent = score.toLocaleString();
  $('#final-best').textContent = bestScore(game.mode).toLocaleString();
  $('#final-reason').textContent = `${game.mode === 'blitz' ? 'Blitz' : 'Classic'} · ${END_REASONS[reason] ?? ''}`;
  $('#final-new-best').hidden = !isBest;
  $('#stat-sliced').textContent = stats.sliced;
  $('#stat-combo').textContent = stats.bestCombo;
  $('#stat-streak').textContent = stats.bestStreak;
  show('gameover');
}

// ---------- Events ----------

// Browsers only allow audio after a user gesture.
for (const type of ['pointerdown', 'keydown']) {
  window.addEventListener(type, () => sfx.unlock(), { capture: true });
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  sfx.unlock();
  sfx.ui();
  switch (el.dataset.action) {
    case 'set-input':
      settings.input = el.dataset.input;
      saveSettings();
      if (settings.input === 'hands' && !tracker.ready) enableHands();
      break;
    case 'play':
      startRun(el.dataset.mode);
      break;
    case 'replay':
      startRun(lastMode);
      break;
    case 'board':
      openBoard(el.dataset.boardMode ?? lastMode);
      break;
    case 'share':
      shareGame();
      break;
    case 'menu':
      backToMenu();
      break;
    case 'pause':
      pause();
      break;
    case 'resume':
      resume();
      break;
    case 'toggle':
      settings[el.dataset.setting] = !settings[el.dataset.setting];
      saveSettings();
      break;
  }
});

document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'escape' || key === 'p') {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }
  const toggles = { m: 'sound', c: 'cameraFeed', d: 'skeleton' };
  if (toggles[key]) {
    settings[toggles[key]] = !settings[toggles[key]];
    saveSettings();
  }
});

// Never let a run continue in a background tab.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

window.addEventListener('resize', () => {
  world = renderer.resize();
  game.resize(world.width, world.height);
});

// ---------- Frame ----------

let handHintShown = false;

startLoop((dt, now) => {
  const { hands, fresh } = tracker.ready ? tracker.update(world) : { hands: [], fresh: false };

  // Each visible hand drives its own blade; hands that left the frame lift.
  // Only new camera frames are fed in, stamped with their capture time, so
  // blade speed reflects real finger speed.
  if (fresh) {
    const visible = new Set();
    for (const hand of hands) {
      visible.add(hand.id);
      bladeForHand(hand.id).push(hand.tip.x, hand.tip.y, hand.t);
    }
    for (const [id, blade] of handBlades) if (!visible.has(id)) blade.lift();
  }

  const blades = [pointerBlade, ...handBlades.values()];
  const running = phase !== 'paused';
  for (const blade of blades) {
    blade.prune(now);
    const segments = blade.takeSegments();
    if (running) {
      game.slice(segments);
      game.slice(blade.lingering(), { lingering: true });
    }
  }
  if (running) {
    game.update(dt);
    fx.update(dt * game.timeScale);
  }

  // Hands drive the menus through hover-to-press.
  const menuOpen = phase === 'menu' || phase === 'results' || phase === 'paused';
  const lead = hands[0];
  dwell.update(menuOpen && lead ? { x: lead.tip.x * renderer.scale, y: lead.tip.y * renderer.scale } : null, dt);

  const lost = phase === 'playing' && settings.input === 'hands' && tracker.ready && now - tracker.lastSeen > 1.5;
  if (lost !== handHintShown) {
    handHintShown = lost;
    if (lost) setStatus('Show your hand to the camera.', 'warn');
    else statusEl.hidden = true;
  }

  if (phase !== 'menu' && phase !== 'results') hud.update(game, best);

  // CSS layers: toggling classes is free; the browser only repaints on change.
  cameraEl.classList.toggle('visible', tracker.ready && settings.cameraFeed);
  tintEl.classList.toggle('frost', game.effects.slowmo > 0);
  tintEl.classList.toggle('frenzy', game.effects.frenzy > 0);

  renderer.render({
    game,
    blades,
    time: now,
    hands,
    skeleton: settings.skeleton,
    fx,
  });
});

saveSettings();
$('#device-name').textContent = leaderboard.device.name;
show('menu');
