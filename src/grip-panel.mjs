// SPDX-License-Identifier: GPL-2.0-only
// The bar for the control selected in the 3D cockpit, the button that leads back from a close view, and the name tag
// over a resting finger. The texts and positions come from the control registry, see `grip` in grip-logic.mjs.
import {controlById, stateText} from "./controls.mjs";
import {createWheel, refusedAt} from "./grip-logic.mjs";
import {lightRefusal} from "./lights-order-logic.mjs";
import {bindStepper} from "./ui.mjs";

const STEPS = [-10, -1, 1, 10];
const WHEEL = {x: 0, y: 0}; // rolling away from the user always means more here
const TAG_ABOVE = 56, TAG_EDGE = 8, TAG_BESIDE = 40; // CSS pixels: above the finger, away from the edges, or beside it
const USUAL = "在藍圈內滑動，或按這裡的鍵";
const READY_MS = 350;       // the bar may appear under a finger that taps twice in haste: its keys wait this long
const THUMB = 36;           // CSS pixels: how far the key that leads back stays from the finger
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
/** Upper left corner of the name tag for a finger at (x, y): above it, or beside it where there is no room above. */
export function tagPlace(x, y, tag, {width, height}) {
  const left = clamp(x - tag.width / 2, TAG_EDGE, Math.max(TAG_EDGE, width - tag.width - TAG_EDGE)), top = y - TAG_ABOVE - tag.height;
  if (top >= TAG_EDGE) return {left, top};
  const beside = x > width / 2 ? x - TAG_BESIDE - tag.width : x + TAG_BESIDE;
  return {left: clamp(beside, TAG_EDGE, Math.max(TAG_EDGE, width - tag.width - TAG_EDGE)), top: clamp(y - tag.height / 2, TAG_EDGE, height - tag.height - TAG_EDGE)};
}
/**
 * How far to the side the key that leads back has to go, so that a second tap at the same spot reaches the control and
 * not the key: 0 if it is out of the way already. box: {left, top, right, bottom} of the key, room:
 * {left, right} it has to stay in.
 */
export function asideOf(spot, box, room) {
  if (spot.x < box.left - THUMB || spot.x > box.right + THUMB || spot.y < box.top - THUMB || spot.y > box.bottom + THUMB) return 0;
  const right = spot.x + THUMB - box.left, left = spot.x - THUMB - box.right;
  const fitsRight = box.right + right <= room.right, fitsLeft = box.left + left >= room.left;
  return fitsRight && (!fitsLeft || right <= -left) ? right : left;
}

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function element(tag, className, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  if (tag === "button") el.type = "button";
  return el;
}

/**
 * slot: where the bar goes. onTurn(id, steps), onPosition(id, index): the user turns the control or chooses a position.
 * onClose(): the bar is put away. onBack(): back from the close view.
 */
export function createGripPanel({slot, onTurn, onPosition, onClose, onBack}) {
  const bar = element("div", "grip-bar"), name = element("strong", ""), about = element("span", ""), close = element("button", "grip-close", "✕");
  const keys = element("div", "grip-keys"), value = element("output", ""), note = element("p", "");
  const back = element("button", "grip-back", "退回"), tag = element("div", "grip-tag"), wheel = createWheel();
  let id = null, positions = [], waking = 0, aircraft = null, refused = -1; // refused: the position that the note says cannot be chosen

  const steppers = STEPS.map(steps => {
    const key = element("button", "");
    bindStepper(key, () => { if (id) onTurn(id, steps); });
    return key;
  });
  keys.append(steppers[0], steppers[1], value, steppers[2], steppers[3]);
  close.setAttribute("aria-label", "收起");
  bar.setAttribute("role", "group");
  note.setAttribute("role", "status");
  tag.setAttribute("aria-hidden", "true"); // the same is said when the finger is lifted
  const head = element("div", "grip-head");
  head.append(name, about, close);
  bar.append(head, keys, note);
  bar.hidden = back.hidden = tag.hidden = true;
  slot.append(back, bar);
  slot.closest(".deck").append(tag);
  close.addEventListener("click", onClose);
  back.addEventListener("click", onBack);
  bar.addEventListener("wheel", e => {
    e.preventDefault();
    const steps = wheel(e.deltaY, WHEEL);
    if (steps && id) onTurn(id, steps);
  }, {passive: false});

  function buildKeys({grip}) {
    const several = !!grip.positions;
    for (const key of positions) key.remove();
    positions = (grip.positions || []).map((text, index) => {
      const key = element("button", "", text);
      key.addEventListener("click", () => onPosition(id, index));
      return key;
    });
    keys.append(...positions);
    value.hidden = several;
    STEPS.forEach((steps, i) => {
      const key = steppers[i], sign = steps < 0 ? "−" : "＋", amount = Math.abs(steps);
      key.hidden = several || !grip.keys.includes(steps);
      if (key.hidden) return;
      setText(key, grip.keys.length > 2 ? sign + amount : sign);
      key.setAttribute("aria-label", (steps < 0 ? "減少" : "增加") + (amount > 1 ? " " + amount + " 格" : ""));
    });
  }
  return {
    /** Shows the bar for a control, or puts it away with null. */
    show(next, state) {
      // A key that was still held must not go on repeating for the next control.
      for (const key of steppers) key.dispatchEvent(new Event("pointercancel"));
      id = next;
      bar.hidden = !id;
      clearTimeout(waking);
      keys.inert = close.inert = true;
      waking = setTimeout(() => { keys.inert = close.inert = false; }, READY_MS);
      back.classList.toggle("is-behind", !!id);
      if (!id) return;
      const control = controlById(id);
      setText(name, control.label);
      bar.setAttribute("aria-label", "調整 " + control.label);
      buildKeys(control);
      this.say(USUAL);
      this.refresh(state);
    },
    refresh(state) {
      aircraft = state;
      if (!id) return;
      const {grip} = controlById(id);
      if (refused >= 0) this.say(lightRefusal(state, id, refused) || USUAL); // the reason may have gone, or be another one
      setText(about, grip.name || stateText(state, id));
      if (!grip.positions) { setText(value, grip.value(state)); return; }
      const now = grip.position(state);
      positions.forEach((key, i) => key.setAttribute("aria-pressed", String(i === now)));
    },
    /** What came of the last step. */
    say(text) {
      setText(note, text);
      refused = id && aircraft ? refusedAt(id, controlById(id).grip, text, (which, i) => lightRefusal(aircraft, which, i)) : -1;
    },
    /** Where the bar covers the page, or null. */
    box: () => bar.hidden ? null : bar.getBoundingClientRect(),
    /** Offers the way back while the picture is closer than usual. spot: where the finger was, or null: no longer. */
    offerBack(spot) {
      back.hidden = !spot;
      back.style.transform = "";
      const aside = spot && asideOf(spot, back.getBoundingClientRect(), slot.parentElement.getBoundingClientRect());
      if (aside) back.style.transform = "translateX(" + Math.round(aside) + "px)";
    },
    /** The page has another size, for example on a turned phone: the key goes back to its place. */
    resized() { back.style.transform = ""; },
    /** The name of what the finger is on, for a finger at (x, y); null takes it away. */
    tag(text, x, y) {
      tag.hidden = text === null;
      if (text === null) return;
      setText(tag, text);
      const deck = tag.offsetParent, {left, top} = tagPlace(x, y, {width: tag.offsetWidth, height: tag.offsetHeight}, {width: deck.clientWidth, height: deck.clientHeight});
      tag.style.transform = "translate(" + Math.round(left) + "px," + Math.round(top) + "px)";
    }
  };
}
