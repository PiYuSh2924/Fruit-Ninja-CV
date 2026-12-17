/**
 * Hover-to-press for hand control. Holding the fingertip over a button for
 * `holdSeconds` clicks it, with a ring that fills up to show progress. This
 * lets the whole game be played without touching a mouse.
 */
export class DwellCursor {
  constructor(el, { holdSeconds = 0.9 } = {}) {
    this.el = el;
    this.ring = el.querySelector('.dwell-ring');
    this.holdSeconds = holdSeconds;
    this.target = null;
    this.progress = 0;
  }

  /** `point` is in CSS pixels, or null when no hand is visible. */
  update(point, dt) {
    if (!point) {
      this.el.hidden = true;
      this.#setTarget(null);
      return;
    }

    this.el.hidden = false;
    this.el.style.transform = `translate(${point.x}px, ${point.y}px)`;

    const hit = document.elementFromPoint(point.x, point.y)?.closest('[data-action]:not([disabled])');
    if (hit !== this.target) this.#setTarget(hit);

    if (this.target) {
      this.progress += dt / this.holdSeconds;
      if (this.progress >= 1) {
        const target = this.target;
        this.#setTarget(null);
        this.cooldown = 0.6;
        target.click();
      }
    }
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      this.progress = 0;
    }
    this.ring.style.setProperty('--p', this.progress.toFixed(3));
  }

  #setTarget(el) {
    this.target?.classList.remove('dwell-hover');
    this.target = el ?? null;
    this.target?.classList.add('dwell-hover');
    this.progress = 0;
    this.ring?.style.setProperty('--p', '0');
  }
}
