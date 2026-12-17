/**
 * Every sound in the game is synthesised at runtime with the Web Audio API,
 * so there are no audio files to download, license or cache.
 *
 * The AudioContext is created lazily on the first user gesture, because
 * browsers refuse to start audio before one.
 */
export class Sfx {
  constructor({ muted = false } = {}) {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = muted;
  }

  /** Call from a user gesture (click / key / pointer). Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      this.noise = makeNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }

  get #ready() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  /** Blade swish + wet splat. `chain` raises the pitch inside a combo. */
  slice(chain = 1) {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    const lift = Math.min(chain - 1, 8) * 0.08;
    this.#noise(t, 0.09, { type: 'bandpass', from: 5200 * (1 + lift), to: 1800, q: 1.2, gain: 0.5 });
    this.#noise(t + 0.01, 0.16, { type: 'lowpass', from: 1400, to: 300, q: 4, gain: 0.45 });
    this.#tone(t, 0.12, { type: 'sine', from: 520 * (1 + lift), to: 260, gain: 0.12 });
  }

  combo(count) {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.slice(0, Math.min(count, notes.length)).forEach((f, i) => {
      this.#tone(t + i * 0.06, 0.22, { type: 'triangle', from: f, to: f, gain: 0.22 });
    });
  }

  special(effect) {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    const up = effect === 'frenzy';
    const base = up ? [392, 523.25, 659.25, 783.99] : [1046.5, 880, 659.25, 523.25];
    base.forEach((f, i) => this.#tone(t + i * 0.07, 0.5, { type: 'sine', from: f, to: f * (up ? 1.01 : 0.99), gain: 0.16 }));
    this.#noise(t, 0.6, { type: 'highpass', from: 6000, to: 9000, q: 0.5, gain: 0.08 });
  }

  bomb() {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    this.#noise(t, 1.1, { type: 'lowpass', from: 2400, to: 80, q: 0.8, gain: 1.2 });
    this.#tone(t, 0.9, { type: 'sine', from: 140, to: 32, gain: 0.9 });
    this.#tone(t, 0.25, { type: 'square', from: 90, to: 40, gain: 0.25 });
  }

  miss() {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    this.#tone(t, 0.25, { type: 'square', from: 160, to: 70, gain: 0.12 });
    this.#noise(t, 0.12, { type: 'lowpass', from: 600, to: 120, q: 1, gain: 0.3 });
  }

  launch() {
    if (!this.#ready) return;
    this.#noise(this.ctx.currentTime, 0.25, { type: 'bandpass', from: 400, to: 1400, q: 2, gain: 0.07 });
  }

  tick() {
    if (!this.#ready) return;
    this.#tone(this.ctx.currentTime, 0.05, { type: 'square', from: 1800, to: 1800, gain: 0.05 });
  }

  gameOver() {
    if (!this.#ready) return;
    const t = this.ctx.currentTime;
    [659.25, 523.25, 392, 261.63].forEach((f, i) => this.#tone(t + i * 0.14, 0.35, { type: 'triangle', from: f, to: f * 0.98, gain: 0.2 }));
  }

  ui() {
    if (!this.#ready) return;
    this.#tone(this.ctx.currentTime, 0.07, { type: 'sine', from: 880, to: 1320, gain: 0.12 });
  }

  #tone(t, dur, { type, from, to, gain }) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    envelope(amp.gain, t, dur, gain);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  #noise(t, dur, { type, from, to, q, gain }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    const amp = this.ctx.createGain();
    envelope(amp.gain, t, dur, gain);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }
}

/** Fast attack, exponential decay: the "pluck" shape every effect here uses. */
function envelope(param, t, dur, peak) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(peak, t + 0.008);
  param.exponentialRampToValueAtTime(0.0001, t + dur);
}

function makeNoiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
