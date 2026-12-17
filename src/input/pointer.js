/**
 * Mouse / touch / pen input. Press and drag to slice. Pointer events cover all
 * three device types with one code path.
 */
export class PointerInput {
  /**
   * @param target   element that receives pointer events (the canvas)
   * @param blade    Blade to feed
   * @param toWorld  (clientX, clientY) => { x, y } in world units
   */
  constructor(target, blade, toWorld) {
    this.blade = blade;
    this.toWorld = toWorld;
    this.enabled = true;
    this.activeId = null;

    target.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.activeId !== null) return;
      this.activeId = e.pointerId;
      try {
        // Keeps the stroke alive if the pointer leaves the canvas mid-swipe.
        target.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone (or synthetic): the stroke still works */
      }
      this.#feed(e);
    });

    target.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activeId) return;
      // Coalesced events give every sample the OS saw this frame, which makes
      // fast flicks far more accurate than one sample per animation frame.
      const samples = e.getCoalescedEvents?.() ?? [];
      if (samples.length) samples.forEach((s) => this.#feed(s));
      else this.#feed(e);
    });

    const release = (e) => {
      if (e.pointerId !== this.activeId) return;
      this.activeId = null;
      this.blade.lift();
    };
    target.addEventListener('pointerup', release);
    target.addEventListener('pointercancel', release);
  }

  #feed(e) {
    const p = this.toWorld(e.clientX, e.clientY);
    this.blade.push(p.x, p.y, e.timeStamp / 1000);
  }
}
