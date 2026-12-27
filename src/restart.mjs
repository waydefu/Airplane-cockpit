// SPDX-License-Identifier: GPL-2.0-only
// Beginning again from inside the cockpit, on the page of the guide: the same choice as on the start screen beside the button.
import {DOUBLE_MS, createBeginChoice, pressOnce} from "./begin-choice.mjs";
import {COLD, RESTART, failText, restartText} from "./begin-list-logic.mjs";
import {isCold} from "./state-save-logic.mjs";
import {qs, toast} from "./ui.mjs";

const ASK_MS = 6000; // so long a second press means yes

/** getState(): the present aircraft. load, getWeather: see createBeginChoice(). onRestart(flight): {state, guideDone, endSeen}, or null for the cold aircraft. */
export function bindRestart({getState, load, getWeather, onRestart}) {
  const button = qs("resetButton"), choice = createBeginChoice({holder: qs("restartChoice"), load, getWeather, onChoose: name});
  let asked = 0, askedAt = 0; // the timer while the question is open, and since when it is
  function name() {
    clearTimeout(asked);
    asked = 0;
    button.textContent = restartText(choice.chosen);
  }
  pressOnce(button);
  button.addEventListener("click", async () => {
    const id = choice.chosen;
    if (id === COLD) {
      onRestart(null);
      toast("已重設為冷艙");
      return;
    }
    // The cold aircraft stays away from the storage until something is done with it. This one flies at once and takes the place of the present flight.
    if (!asked && !isCold(getState())) {
      asked = setTimeout(name, ASK_MS);
      askedAt = performance.now();
      button.textContent = RESTART.yes;
      toast(RESTART.ask);
      return;
    }
    if (asked && performance.now() - askedAt < DOUBLE_MS) return;
    name();
    button.textContent = RESTART.wait;
    button.disabled = true;
    choice.lock(true);
    try {
      onRestart(await choice.take());
      toast(RESTART.done(id));
    } catch (error) {
      console.warn("起點沒有準備好", error);
      toast(failText(error));
    }
    button.disabled = false;
    choice.lock(false);
    name();
  });
}
