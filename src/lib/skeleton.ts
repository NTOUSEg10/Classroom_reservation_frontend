// Skeletons stay unseen for SKELETON_DELAY (the `late` animation of the
// bones, app.css): a quicker load shows none. Once seen, they stay at least
// SKELETON_HOLD before the content takes their place, so they never flash.
export const SKELETON_DELAY = 200;
export const SKELETON_HOLD = 400;

/** How much longer a skeleton up for `elapsed` ms must stay. */
export function holdFor(elapsed: number) {
  return elapsed < SKELETON_DELAY
    ? 0
    : Math.max(0, SKELETON_DELAY + SKELETON_HOLD - elapsed);
}

/**
 * Started with the skeleton; the promise it returns settles when the
 * content may take its place.
 */
export function skeletonTimer(now = () => Date.now()) {
  const started = now();
  return () =>
    new Promise<void>((done) => {
      const wait = holdFor(now() - started);
      if (wait) setTimeout(done, wait);
      else done();
    });
}
