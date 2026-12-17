/**
 * Heads-up display. Writes to the DOM only when a value changes, so it costs
 * nothing on frames where the score is unchanged.
 */
export class Hud {
  constructor(root) {
    this.root = root;
    this.scoreEl = root.querySelector('[data-hud="score"]');
    this.bestEl = root.querySelector('[data-hud="best"]');
    this.livesEl = root.querySelector('[data-hud="lives"]');
    this.multEl = root.querySelector('[data-hud="mult"]');
    this.effectsEl = root.querySelector('[data-hud="effects"]');
    this.timerEl = root.querySelector('[data-hud="timer"]');
    this.last = {};
  }

  show(visible) {
    this.root.hidden = !visible;
    this.last = {};
  }

  update(game, best) {
    this.#set('score', game.score, (v) => (this.scoreEl.textContent = v.toLocaleString()));
    this.#set('best', Math.max(best, game.score), (v) => (this.bestEl.textContent = v.toLocaleString()));
    this.#set('mult', game.multiplier, (v) => {
      this.multEl.textContent = `x${v}`;
      this.multEl.dataset.level = v;
      this.multEl.hidden = v === 1;
    });
    const timer = Number.isFinite(game.timeLeft) ? Math.ceil(game.timeLeft) : null;
    this.#set('timer', timer, (v) => {
      this.timerEl.hidden = v === null;
      this.timerEl.textContent = v ?? '';
      this.timerEl.classList.toggle('urgent', v !== null && v <= 10);
    });
    const fx = game.effects;
    const effects = [fx.slowmo > 0 ? `FROST ${Math.ceil(fx.slowmo)}` : '', fx.frenzy > 0 ? `FRENZY ${Math.ceil(fx.frenzy)}` : '']
      .filter(Boolean)
      .join('|');
    this.#set('effects', effects, (v) => {
      this.effectsEl.innerHTML = '';
      for (const label of v ? v.split('|') : []) {
        const pill = document.createElement('span');
        pill.className = `effect ${label.startsWith('FROST') ? 'frost' : 'frenzy'}`;
        pill.textContent = label;
        this.effectsEl.append(pill);
      }
    });
    this.#set('lives', game.lives, (v) => {
      if (!Number.isFinite(v)) {
        this.livesEl.hidden = true;
        return;
      }
      this.livesEl.hidden = false;
      this.livesEl.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const pip = document.createElement('span');
        pip.className = 'life' + (i < 3 - v ? ' lost' : '');
        this.livesEl.append(pip);
      }
      this.livesEl.setAttribute('aria-label', `${v} lives left`);
    });
  }

  #set(key, value, apply) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }
}
