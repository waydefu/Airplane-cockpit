// SPDX-License-Identifier: GPL-2.0-only
// The controls of an aircraft that the user steers, in the bar of the departure: one pad for a single thumb, a brake for the
// other hand, the small map, and the keys of a keyboard. It only says what is asked for: what follows is up to
// taxi-hand-logic.mjs. How it looks: public/taxi.css.
import {createTaxiMap} from "./taxi-map.mjs";
import {mayChoose} from "./taxi-control-logic.mjs";

const SIDE = 62, UP = 56, DEAD = 5;      // pixels from the first touch to the full value, and that do nothing yet
// By the time of the touch itself: on a slow phone the page hears of it later.
const TAP_MS = 400, NUDGE_MS = 700, NUDGE = {up: {power: 1}, left: {steer: -.7}, right: {steer: .7}}; // whoever cannot drag or hold taps, 示意
const HOLD_BRAKE = .6, KEY_STEER = .85, KEY_BRAKE = .4;
const KEYS = {ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", Space: "stop"};
const element = (tag, name, parent, text = "") => Object.assign(parent.appendChild(document.createElement(tag)), {className: name, textContent: text});
const share = (pixels, full) => Math.max(0, Math.min(1, (Math.abs(pixels) - DEAD) / (full - DEAD)));

/** onAsk(asked, begins): steer -1 to 1, power and brake 0 to 1; begins: the first touch after everything was let go. */
export function createTaxiPanel({parent, onAsk}) {
  const pad = element("div", "taxi-pad", parent), side = element("div", "taxi-side", parent);
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "操縱板：左右是鼻輪，往上推力，往下煞車；點一下邊緣只動一點。鍵盤用方向鍵，空白鍵煞車");
  for (const [name, text] of [["up", "推力"], ["left", "左"], ["right", "右"]]) element("span", "taxi-" + name, pad, text).setAttribute("aria-hidden", "true");
  const knob = element("i", "taxi-knob", pad), brake = element("button", "taxi-brake", side, "煞車"), map = createTaxiMap(side);
  brake.type = "button"; brake.setAttribute("aria-label", "煞車：按住煞車，點一下煞到停"); brake.setAttribute("aria-pressed", "false");
  pad.hidden = side.hidden = true;
  const touch = {steer: 0, power: 0, brake: 0}, held = new Set();
  let finger = null, from = null, stops = false, shown = false, busy = false, pressedAt = 0, nudge = null, nudging = 0;
  let stays = false, pushed = false; // the brake was tapped: it stays on until the user asks for thrust anew, a thumb that is still there does not count

  function ask() {
    const keys = {steer: ((held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0)) * KEY_STEER, power: held.has("up") ? 1 : 0, brake: held.has("stop") ? 1 : held.has("down") ? KEY_BRAKE : 0};
    const power = Math.max(touch.power, nudge?.power || 0, keys.power);
    if (power && !pushed) stays = false;
    pushed = power > 0;
    const asked = {steer: touch.steer || nudge?.steer || keys.steer, power, brake: Math.max(touch.brake, keys.brake, stops || stays ? HOLD_BRAKE : 0)};
    const now = finger !== null || stops || stays || !!nudge || held.size > 0, begins = now && !busy;
    busy = now;
    brake.classList.toggle("is-on", asked.brake > 0); brake.setAttribute("aria-pressed", String(stays));
    pad.classList.toggle("is-on", finger !== null);
    knob.style.transform = `translate(${(asked.steer * 34).toFixed(1)}px,${((asked.brake - asked.power) * 28).toFixed(1)}px)`;
    onAsk(asked, begins);
  }
  function letGo() {
    if (!busy && finger === null) return;
    finger = null; stops = stays = false; nudge = null; clearTimeout(nudging); held.clear();
    Object.assign(touch, {steer: 0, power: 0, brake: 0});
    ask();
  }
  /** A tap beside the middle: a little of what is written there. x, y: 0 to 1 on the pad. */
  function tapped(x, y) {
    const side = x < .3 ? "left" : x > .7 ? "right" : y < .4 ? "up" : "";
    if (!side) return;
    nudge = NUDGE[side]; clearTimeout(nudging);
    nudging = setTimeout(() => {nudge = null; ask();}, NUDGE_MS);
  }
  // Wherever the thumb comes down is the middle: nothing jumps, and nobody has to look for a knob.
  pad.addEventListener("pointerdown", e => {
    if (finger !== null) return;
    e.preventDefault();
    finger = e.pointerId; from = [e.clientX, e.clientY]; pressedAt = e.timeStamp; nudge = null; clearTimeout(nudging);
    pad.setPointerCapture(finger);
    ask();
  });
  pad.addEventListener("pointermove", e => {
    if (e.pointerId !== finger) return;
    const x = e.clientX - from[0], y = e.clientY - from[1];
    touch.steer = Math.sign(x) * share(x, SIDE);
    touch.power = y < 0 ? share(y, UP) : 0;
    touch.brake = y > 0 ? share(y, UP) : 0;
    ask();
  });
  const padUp = e => {
    if (e.pointerId !== finger) return;
    finger = null;
    if (e.type === "pointerup" && !touch.steer && !touch.power && !touch.brake && e.timeStamp - pressedAt < TAP_MS) {
      const box = pad.getBoundingClientRect();
      tapped((from[0] - box.left) / box.width, (from[1] - box.top) / box.height);
    }
    Object.assign(touch, {steer: 0, power: 0, brake: 0});
    ask();
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(type, padUp);
  brake.addEventListener("pointerdown", e => {brake.setPointerCapture(e.pointerId); stops = true; pressedAt = e.timeStamp; ask();});
  const brakeUp = e => {if (stops) {stops = false; stays = e.type === "pointerup" && e.timeStamp - pressedAt < TAP_MS; ask();}};
  brake.addEventListener("click", e => {if (!e.detail) {stays = true; ask();}}); // by the keyboard or a screen reader
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) brake.addEventListener(type, brakeUp);
  for (const el of [pad, brake]) el.addEventListener("contextmenu", e => e.preventDefault());

  // The space bar brakes, unless somebody has gone with the tab key to a button of another part of the page and wants to press it.
  let tabs = false;
  const presses = e => e.code === "Space" && tabs && e.target.closest?.("button,a,summary,[role=button]") && !parent.contains(e.target);
  addEventListener("pointerdown", () => {tabs = false;}, true);
  const isOurs = e => shown && KEYS[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey && !presses(e) && !e.target.closest?.("input,select,textarea,[role=tab],[role=dialog]");
  // Before a button that still has the focus takes the space bar for a press.
  addEventListener("keydown", e => {
    if (e.code === "Tab") tabs = true;
    if (!isOurs(e)) return;
    e.preventDefault();
    if (!e.repeat) {held.add(KEYS[e.code]); ask();}
  }, true);
  addEventListener("keyup", e => {
    if (!held.delete(KEYS[e.code])) return;
    e.preventDefault();
    ask();
  }, true);
  addEventListener("blur", letGo);
  document.addEventListener("visibilitychange", () => {if (document.hidden) letGo();});

  return {
    update(s) {
      const show = mayChoose(s) && s.departure.byHand;
      if (show !== shown) {
        shown = show;
        parent.classList.toggle("is-by-hand", show);
        pad.hidden = side.hidden = !show;
        if (!show) letGo();
      }
      map.show(show ? s : null);
    },
    hide() {
      if (!shown) return;
      shown = false; letGo(); map.show(null);
      parent.classList.remove("is-by-hand");
      pad.hidden = side.hidden = true;
    },
    /** What is under the thumb is out of sight or covered: nobody holds anything any more. */
    letGo
  };
}
