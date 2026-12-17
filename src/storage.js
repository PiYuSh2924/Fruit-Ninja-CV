// Tiny localStorage wrapper. Private-mode browsers can throw on access, so
// every call degrades to "nothing saved" instead of crashing the game.

const PREFIX = 'reflex-blade:';

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: ignore */
  }
}

export function bestScore(mode) {
  return load(`best:${mode}`, 0);
}

/** Store `score` if it beats the record. Returns true for a new best. */
export function submitScore(mode, score) {
  if (score <= bestScore(mode)) return false;
  save(`best:${mode}`, score);
  return true;
}
