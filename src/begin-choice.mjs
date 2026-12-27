// SPDX-License-Identifier: GPL-2.0-only
// The row of buttons that says where a flight begins, on the start screen and beside the restart in the cockpit, and the
// making of the aircraft for it. The words are in begin-list-logic.mjs, the rules in begin-state-logic.mjs (part "begin" of
// code.mjs), which is fetched when somebody first chooses something else than the cold aircraft.
import {initialState} from "./sim.mjs";
import {BEGINNINGS, COLD, beginningById} from "./begin-list-logic.mjs";

/** The second tap of two quick ones does not answer the question that the first has raised. */
export const DOUBLE_MS = 400;
/** Nor does an Enter that is held down: the browser would press the button again and again. */
export const pressOnce = button => button.addEventListener("keydown", e => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
const SLICE_MS = 8; // of work at a time, so that the page goes on answering and the picture moving
const rest = () => new Promise(done => setTimeout(done));

/**
 * holder: gets the buttons. load(part): see importCode() in code.mjs. getWeather(): the setting of the page.
 * onChoose(id): another one was chosen. Its aircraft is made at once, so that it is mostly there when it is asked for.
 */
export function createBeginChoice({holder, load, getWeather, onChoose}) {
  let chosen = COLD, made = null; // made: {id, weather, flight}, a promise
  const buttons = BEGINNINGS.map(({id, label}) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.begin = id;
    button.textContent = label;
    button.addEventListener("click", () => {
      choose(id);
      onChoose(id);
    });
    holder.append(button);
    return button;
  });
  async function make(id, weather) {
    if (id === COLD) return initialState();
    const {createBeginning} = await load("begin"), beginning = createBeginning(id, {weather});
    for (;;) {
      const until = performance.now() + SLICE_MS;
      if (beginning.run(() => performance.now() < until)) return beginning.state;
      await rest();
    }
  }
  /** The aircraft that is on its way or there; a failed one is made afresh. */
  function get() {
    const weather = getWeather();
    if (made?.id !== chosen || made.weather !== weather) {
      const one = made = {id: chosen, weather, state: make(chosen, weather)};
      one.state.catch(() => { if (made === one) made = null; });
    }
    return made.state;
  }
  function choose(id) {
    chosen = id;
    for (const button of buttons) {
      const on = button.dataset.begin === id;
      button.classList.toggle("is-current", on);
      button.setAttribute("aria-pressed", String(on));
    }
    if (id !== COLD) get().catch(() => {}); // told when it is asked for
  }
  choose(COLD);
  return {
    get chosen() { return chosen; },
    choose,
    /** To look at only. */
    peek: get,
    /** {state, guideDone, endSeen} to fly with: nobody else gets the same aircraft. */
    async take() {
      const {guided} = beginningById(chosen), state = await get();
      made = null;
      return {state, guideDone: !guided, endSeen: !guided};
    },
    /** While one is being made for the user, nothing else can be chosen. */
    lock(on) { for (const button of buttons) button.disabled = on; }
  };
}
