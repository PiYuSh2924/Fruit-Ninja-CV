// requestAnimationFrame loop with a clamped delta, so a background tab or a
// long GC pause never teleports fruit through the floor.

const MAX_DT = 1 / 20;

export function startLoop(tick) {
  let last = performance.now();
  let handle = 0;

  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, MAX_DT);
    last = now;
    tick(dt, now / 1000);
    handle = requestAnimationFrame(frame);
  };

  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
