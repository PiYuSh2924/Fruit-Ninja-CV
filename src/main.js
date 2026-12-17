import { BLADE } from './config.js';
import { startLoop } from './core/loop.js';
import { createRng } from './core/rng.js';
import { Game } from './game/game.js';
import { Blade } from './input/blade.js';
import { PointerInput } from './input/pointer.js';
import { Renderer } from './render/renderer.js';
import { bestScore, submitScore } from './storage.js';
import { Hud } from './ui/hud.js';

const $ = (sel) => document.querySelector(sel);

const canvas = $('#stage');
const renderer = new Renderer(canvas);
let world = renderer.resize();

const pointerBlade = new Blade('pointer', { minSpeed: BLADE.minSliceSpeed.pointer });
new PointerInput(canvas, pointerBlade, (x, y) => renderer.toWorld(x, y));

const hud = new Hud($('#hud'));
const screens = {
  menu: $('#menu'),
  gameover: $('#gameover'),
};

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

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  hud.show(name === null);
}

function startRun(mode) {
  phase = 'playing';
  game = createGame(mode);
  best = bestScore(mode);
  show(null);
}

function backToMenu() {
  phase = 'menu';
  game = createGame('attract');
  show('menu');
}

function onGameEvent(type, payload) {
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
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'play') startRun('classic');
  if (action === 'menu') backToMenu();
});

window.addEventListener('resize', () => {
  world = renderer.resize();
  game.resize(world.width, world.height);
});

startLoop((dt, now) => {
  pointerBlade.prune(now);
  game.slice(pointerBlade.takeSegments());
  game.update(dt);
  if (phase === 'playing' || phase === 'ending') hud.update(game, best);
  renderer.render({ game, blades: [pointerBlade], time: now });
});

show('menu');
