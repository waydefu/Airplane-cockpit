// SPDX-License-Identifier: GPL-2.0-only
// Keeps the screen on while somebody uses the cockpit (Screen Wake Lock); awake-logic.mjs decides when. Where the browser
// does not offer it, or refuses it for example on low battery, the screen goes dark as it always did.
import {wantsScreen} from "./awake-logic.mjs";

const RETRY_SECONDS = 30;

/** isOn(), inCockpit(), isBusy(): the setting and the state now; tick() asks them. */
export function createAwake({isOn, inCockpit, isBusy, page = globalThis, seconds = () => performance.now() / 1000}) {
  const wakeLock = page.navigator?.wakeLock, doc = page.document;
  let lock = null, asking = false, touched = seconds(), notBefore = 0;
  const wanted = () => wantsScreen({on: isOn(), inCockpit: inCockpit(), visible: doc.visibilityState === "visible", idle: seconds() - touched, busy: isBusy()});
  async function ask() {
    asking = true;
    try {
      const got = await wakeLock.request("screen");
      // The browser takes it back by itself when the page is hidden; tick() asks again.
      got.addEventListener("release", () => {
        if (lock !== got) return;
        lock = null;
        if (doc.visibilityState === "visible") notBefore = seconds() + RETRY_SECONDS; // the system wants it dark
      });
      lock = got.released ? null : got;
    } catch { notBefore = seconds() + RETRY_SECONDS; }
    asking = false;
  }
  function tick() {
    if (!wakeLock || asking) return;
    const want = wanted();
    if (want && !lock && seconds() >= notBefore) void ask();
    else if (!want && lock) { const old = lock; lock = null; old.release().catch(() => {}); }
  }
  if (wakeLock) for (const type of ["pointerdown", "keydown", "wheel"]) page.addEventListener(type, () => { touched = seconds(); }, {capture: true, passive: true});
  return {supported: !!wakeLock, tick};
}
