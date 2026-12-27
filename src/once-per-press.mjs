// SPDX-License-Identifier: GPL-2.0-only
// Tells a refusal once: a button that is held down, a finger that goes on sliding and a wheel that goes on rolling ask again and again.
const WHEEL_PAUSE_MS = 400; // after so long the wheel is used anew

/** page: what every press comes through, the document. Returns a function that is true the first time it is called during one press. */
export function createOncePerPress(page) {
  let told = false, isRepeated = false, rolled = -Infinity;
  const on = (type, isNew) => page.addEventListener(type, e => { if (isNew(e)) told = false; }, {capture: true, passive: true});
  on("pointerdown", () => { isRepeated = false; return true; });
  on("keydown", e => !(isRepeated = e.repeat));
  on("click", e => e.detail === 0 && !isRepeated); // from a key, or from a screen reader, which presses nothing before it
  on("wheel", e => { const pause = e.timeStamp - rolled; rolled = e.timeStamp; return pause > WHEEL_PAUSE_MS; });
  return () => { const isFirst = !told; told = true; return isFirst; };
}
