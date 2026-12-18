import { BLITZ_BOMB_PENALTY, BLITZ_SECONDS, CLASSIC_LIVES } from '../config.js';
import { angleOf, segmentIntersectsCircle } from '../core/geometry.js';
import { createRng } from '../core/rng.js';
import { createThrowable, splitIntoHalves, stepBody } from './entities.js';
import { EFFECT_SECONDS } from './fruit-types.js';
import { ComboTracker, comboBonus, multiplierFor } from './scoring.js';
import { difficultyAt, planWave } from './spawner.js';

/**
 * The game simulation. It knows nothing about the DOM, canvas or input
 * devices: it takes blade segments in and emits events out, which keeps it
 * testable and lets the renderer and audio react independently.
 *
 * Modes:
 *   classic  – 3 lives, a dropped fruit costs a life, a bomb ends the run
 *   blitz    – 60 second clock, no lives, a bomb costs 5 seconds
 *   attract  – menu background: no score, no lives, no bombs
 *
 * Power-ups (special fruit):
 *   slowmo   – the world runs at 45% speed for a few seconds
 *   frenzy   – points are doubled for a few seconds
 *
 * Events (via `emit(type, payload)`):
 *   launch, slice, combo, special, miss, bomb, gameover
 */
export class Game {
  constructor({ mode = 'classic', width, height, rng = createRng(), emit = () => {} }) {
    this.mode = mode;
    this.width = width;
    this.height = height;
    this.rng = rng;
    this.emit = emit;

    this.score = 0;
    this.lives = mode === 'classic' ? CLASSIC_LIVES : Infinity;
    this.timeLeft = mode === 'blitz' ? BLITZ_SECONDS : Infinity;
    this.elapsed = 0;
    this.over = false;
    this.endReason = null;

    this.throwables = [];
    this.halves = [];
    this.queue = [];
    this.spawnTimer = mode === 'attract' ? 0.3 : 0.9;

    this.effects = { slowmo: 0, frenzy: 0 };

    this.combo = new ComboTracker();
    this.streak = 0;
    this.stats = { sliced: 0, missed: 0, bestCombo: 0, bestStreak: 0 };
  }

  get multiplier() {
    return multiplierFor(this.streak) * (this.effects.frenzy > 0 ? 2 : 1);
  }

  /** Simulation speed. Effects tick in real time, so slow-mo lasts its full duration. */
  get timeScale() {
    return this.effects.slowmo > 0 ? 0.45 : 1;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  /** Advance by `realDt` seconds of wall-clock time. */
  update(realDt) {
    for (const key in this.effects) this.effects[key] = Math.max(0, this.effects[key] - realDt);
    const dt = realDt * this.timeScale;

    if (!this.over) {
      this.elapsed += dt;
      this.#spawn(dt);
      if (this.mode === 'blitz') {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft === 0) this.#end('time');
      }
    }

    for (const t of this.throwables) stepBody(t, dt);
    for (const h of this.halves) stepBody(h, dt);

    this.#collectFallen();
    this.halves = this.halves.filter((h) => h.y - h.r < this.height + 200);

    const chain = this.combo.poll(this.elapsed);
    if (chain) this.#awardCombo(chain);
  }

  /**
   * Apply blade segments: [{ ax, ay, bx, by, speed }].
   * `lingering` marks slashes left hanging in the air: they still cut fruit,
   * but never set off a bomb the player has already swiped clear of.
   */
  slice(segments, { lingering = false } = {}) {
    if (this.over || segments.length === 0) return;

    for (const seg of segments) {
      for (const t of this.throwables) {
        if (t.sliced || (lingering && t.kind === 'bomb')) continue;
        if (!segmentIntersectsCircle(seg.ax, seg.ay, seg.bx, seg.by, t.x, t.y, t.r)) continue;

        t.sliced = true;
        const angle = angleOf(seg.ax, seg.ay, seg.bx, seg.by);
        if (t.kind === 'bomb') this.#detonate(t);
        else this.#cutFruit(t, angle, seg.speed);
        if (this.over) return;
      }
    }
    this.throwables = this.throwables.filter((t) => !t.sliced);
  }

  #spawn(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const wave = planWave(this.rng, {
        elapsed: this.#pace(),
        width: this.width,
        height: this.height,
        bombs: this.mode !== 'attract',
        specials: this.mode !== 'attract',
      });
      this.queue.push(...wave);
      const lastDelay = Math.max(...wave.map((s) => s.delay));
      const interval = this.mode === 'attract' ? 1.6 : difficultyAt(this.#pace()).waveInterval;
      this.spawnTimer = interval + lastDelay;
    }

    for (const spec of this.queue) spec.delay -= dt;
    const ready = this.queue.filter((s) => s.delay <= 0);
    if (ready.length) {
      this.queue = this.queue.filter((s) => s.delay > 0);
      for (const spec of ready) {
        const t = createThrowable(spec);
        this.throwables.push(t);
        this.emit('launch', t);
      }
    }
  }

  /** Difficulty clock: blitz starts warm and ramps twice as fast. */
  #pace() {
    if (this.mode === 'attract') return 10;
    if (this.mode === 'blitz') return 20 + this.elapsed * 2;
    return this.elapsed;
  }

  #cutFruit(fruit, angle, speed) {
    this.halves.push(...splitIntoHalves(fruit, angle, speed));
    this.combo.register(this.elapsed, fruit.x, fruit.y);

    if (this.mode === 'attract') {
      this.emit('slice', { fruit, angle, points: 0, chain: this.combo.count });
      return;
    }

    this.streak++;
    this.stats.sliced++;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    const points = fruit.def.points * this.multiplier;
    this.score += points;
    this.emit('slice', { fruit, angle, points, multiplier: this.multiplier, chain: this.combo.count });

    const effect = fruit.def.effect;
    if (effect) {
      this.effects[effect] = EFFECT_SECONDS[effect];
      this.emit('special', { fruit, effect, label: fruit.def.label });
    }
  }

  #awardCombo({ count, x, y }) {
    if (this.mode === 'attract') return;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, count);
    const bonus = comboBonus(count);
    if (bonus > 0) {
      this.score += bonus;
      this.emit('combo', { count, bonus, x, y });
    }
  }

  #detonate(bomb) {
    if (this.mode === 'blitz') {
      this.streak = 0;
      this.timeLeft = Math.max(0, this.timeLeft - BLITZ_BOMB_PENALTY);
      this.emit('bomb', { x: bomb.x, y: bomb.y, penalty: BLITZ_BOMB_PENALTY });
      if (this.timeLeft === 0) this.#end('time');
      return;
    }
    this.emit('bomb', { x: bomb.x, y: bomb.y, penalty: 0 });
    if (this.mode === 'classic') this.#end('bomb');
  }

  #collectFallen() {
    const floor = this.height;
    const kept = [];
    for (const t of this.throwables) {
      if (t.vy > 0 && t.y - t.r > floor + 20) {
        // Power-ups are a bonus: letting one fall is not punished.
        if (t.kind === 'fruit' && !t.def.effect) this.#miss(t);
      } else {
        kept.push(t);
      }
    }
    this.throwables = kept;
  }

  #miss(fruit) {
    if (this.mode === 'attract' || this.over) return;
    this.streak = 0;
    this.stats.missed++;
    if (this.mode === 'classic') this.lives--;
    this.emit('miss', { fruit, lives: this.lives });
    if (this.lives <= 0) this.#end('lives');
  }

  #end(reason) {
    if (this.over) return;
    const chain = this.combo.poll(Infinity);
    if (chain) this.#awardCombo(chain);
    this.over = true;
    this.endReason = reason;
    this.emit('gameover', { reason, score: this.score, stats: this.stats });
  }
}
