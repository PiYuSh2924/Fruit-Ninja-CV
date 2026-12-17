import { GRAVITY } from '../config.js';
import { clamp, lerp } from '../core/geometry.js';
import { BOMB, FRUITS, SPECIALS } from './fruit-types.js';

/**
 * Difficulty curve. Ramps over the first two minutes, then holds, so a strong
 * player is pushed hard without the game becoming random noise.
 */
export function difficultyAt(elapsed) {
  const t = clamp(elapsed / 120, 0, 1);
  return {
    waveInterval: lerp(1.7, 0.85, t),
    maxWave: Math.round(lerp(2, 6, t)),
    bombChance: lerp(0.07, 0.2, t),
    specialChance: 0.04,
    stagger: lerp(0.32, 0.16, t),
  };
}

/**
 * Launch velocity for a throw from (x0, y0) that peaks at apexY and comes
 * back down at landingX. Solving the ballistics up front guarantees every
 * piece of fruit is reachable on screen.
 */
export function launchVelocity(x0, y0, apexY, landingX, gravity = GRAVITY) {
  const rise = Math.max(1, y0 - apexY);
  const vy = -Math.sqrt(2 * gravity * rise);
  const flight = (2 * -vy) / gravity;
  return { vx: (landingX - x0) / flight, vy };
}

const PATTERNS = ['scatter', 'scatter', 'stagger', 'fan'];

/**
 * Plan one wave of throws. Returns plain spawn specs (no side effects), so the
 * same RNG seed always produces the same wave.
 *
 * @param rng      from createRng()
 * @param options  { elapsed, width, height, bombs = true, specials = true }
 */
export function planWave(rng, { elapsed, width, height, bombs = true, specials = true }) {
  const diff = difficultyAt(elapsed);
  const count = rng.int(1, diff.maxWave);
  const pattern = count === 1 ? 'scatter' : rng.pick(PATTERNS);
  const specs = [];

  // A fan launches everything from one point and spreads the landings.
  const fanOrigin = rng.range(0.3, 0.7) * width;

  for (let i = 0; i < count; i++) {
    const isBomb = bombs && i > 0 && rng.chance(diff.bombChance);
    const isSpecial = !isBomb && specials && rng.chance(diff.specialChance);
    const def = isBomb ? BOMB : isSpecial ? rng.pick(SPECIALS) : rng.pick(FRUITS);
    const r = def.radius;

    const x0 = pattern === 'fan'
      ? fanOrigin + rng.range(-30, 30)
      : rng.range(0.12, 0.88) * width;
    const spread = pattern === 'fan'
      ? ((i + 0.5) / count - 0.5) * 0.7 * width
      : rng.range(-0.25, 0.25) * width;
    const landingX = clamp(x0 + spread, 0.08 * width, 0.92 * width);
    const y0 = height + r + 10;
    const apexY = rng.range(0.12, 0.42) * height;
    const { vx, vy } = launchVelocity(x0, y0, apexY, landingX);

    specs.push({
      kind: isBomb ? 'bomb' : 'fruit',
      def,
      x: x0,
      y: y0,
      vx,
      vy,
      rot: rng.range(0, Math.PI * 2),
      spin: rng.range(-4, 4),
      delay: pattern === 'stagger' ? i * diff.stagger : rng.range(0, 0.08),
    });
  }

  return specs;
}
