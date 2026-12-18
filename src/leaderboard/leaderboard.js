import { LEADERBOARD } from '../config.js';
import { createRng } from '../core/rng.js';
import { load, save } from '../storage.js';
import { NAME_PATTERN, randomName } from './names.js';

const TIMEOUT_MS = 6000;

/**
 * High scores, one row per device and mode.
 *
 * A device is a random id and a random name, both made up on first launch and
 * kept in localStorage. Nothing is read from the hardware, and no location is
 * asked for. The only things ever sent are that id, the name, the mode and
 * the score.
 *
 * Without a configured backend the board still works, showing this device.
 */
export class Leaderboard {
  constructor({ url, key } = LEADERBOARD, request = (...args) => fetch(...args)) {
    this.url = url.replace(/\/+$/, '');
    this.key = key;
    this.request = request;
    this.device = loadDevice();
  }

  get online() {
    return Boolean(this.url && this.key);
  }

  /**
   * Send this device's best for `mode`. Always sends the stored best rather
   * than the latest score, so a run finished offline is not lost. Never throws.
   */
  async submit(mode, best) {
    if (!this.online || best <= 0) return false;
    try {
      await this.#rpc('submit_score', { p_device: this.device.id, p_name: this.device.name, p_mode: mode, p_score: best });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Top scores for `mode`: { rows: [{ name, score, you }], scope }.
   * `scope` is 'global', 'local' (no backend) or 'offline' (unreachable).
   */
  async top(mode, best) {
    const local = best > 0 ? [{ name: this.device.name, score: best, you: true }] : [];
    if (!this.online) return { rows: local, scope: 'local' };
    try {
      const rows = await this.#rpc('top_scores', { p_mode: mode });
      return {
        rows: rows.map(({ name, score }) => ({ name, score, you: name === this.device.name })),
        scope: 'global',
      };
    } catch {
      return { rows: local, scope: 'offline' };
    }
  }

  async #rpc(name, body) {
    const res = await this.request(`${this.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: this.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`leaderboard: ${res.status}`);
    return res.status === 204 ? null : res.json();
  }
}

function loadDevice() {
  const saved = load('device', null);
  if (saved?.id && NAME_PATTERN.test(saved.name)) return saved;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const device = { id: randomId(), name: randomName(createRng(seed)) };
  save('device', device);
  return device;
}

/** UUID v4. crypto.randomUUID is missing on plain-HTTP pages. */
function randomId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
