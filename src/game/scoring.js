import { COMBO_WINDOW } from '../config.js';

/**
 * Streak multiplier: consecutive slices without dropping a fruit raise it.
 * Thresholds are deliberately spaced so x4 feels earned.
 */
export function multiplierFor(streak) {
  if (streak >= 40) return 4;
  if (streak >= 20) return 3;
  if (streak >= 8) return 2;
  return 1;
}

/** Bonus for cutting `count` fruit in one swipe. Combos start at 3. */
export function comboBonus(count) {
  return count >= 3 ? count * 10 : 0;
}

/**
 * Groups hits that land within `window` seconds of each other.
 * register() records a hit; poll() reports a finished chain once it expires.
 */
export class ComboTracker {
  constructor(window = COMBO_WINDOW) {
    this.window = window;
    this.count = 0;
    this.last = -Infinity;
    this.x = 0;
    this.y = 0;
  }

  register(time, x = 0, y = 0) {
    const finished = time - this.last > this.window ? this.count : 0;
    this.count = finished ? 1 : this.count + 1;
    this.last = time;
    this.x = x;
    this.y = y;
    return finished;
  }

  poll(time) {
    if (this.count > 0 && time - this.last > this.window) {
      const chain = { count: this.count, x: this.x, y: this.y };
      this.count = 0;
      return chain;
    }
    return null;
  }
}
