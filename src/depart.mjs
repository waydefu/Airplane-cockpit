// SPDX-License-Identifier: GPL-2.0-only
// The developer panel of ?depart: puts the aircraft at any place of its way and lets the whole departure run. Fetched and used
// only with the switch, see depart-switch-logic.mjs. What the user has is the bar of the departure, see departure.mjs.
//
// It has no clock of its own: it hands its steps to the one of the page (time-control.mjs), whose line about time also has the
// choice of the speed. Address: ?depart begins on the stand and waits. &at=push60 (a place of depart-script-logic.mjs, metres along the route, or coupling:40, a stage and its second; boarding:90)
// begins there, &run lets time pass at once, &speed=4, &panel=0 hides the panel.
// &alone: nobody presses the missing switches from there on; whoever sits at the page does.
import {PLACES, aircraftAt, createFollower, missedText, readyAircraft, systemStep} from "./depart-script-logic.mjs";
import {endText, setWeather, stageText, startDeparture} from "./departure-logic.mjs";
import {isMoving, needsFrames, timeStops} from "./departure-time-logic.mjs";
import {advanceMotion} from "./motion-logic.mjs";
import {poseOf} from "./pose-logic.mjs";

const HELD = "held", ENDED = "ended";
// One row that is pushed sideways, below the buttons at the top; without z-index, so that the sheets cover it.
const BOX = "position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 112px);transform:translateX(-50%);width:max-content;max-width:min(94%,620px);" +
  "border-radius:10px;background:#0b1620e0;color:#ffd48a;font-size:13px;overflow:hidden";
const ROW = "display:flex;gap:4px;padding:0 6px 6px;overflow-x:auto;white-space:nowrap";
const BUTTON = "flex:none;min-height:36px;padding:4px 9px;border-radius:8px;border:1px solid #ffffff40;background:#ffffff14;color:#fff;font:inherit";

/**
 * time: see time-control.mjs. getState(), replaceState(s): the aircraft of the page. getWeather(): the setting of the page.
 * notify(text). holder: where the panel goes.
 */
export function createDepart({time, getState, replaceState, getWeather, notify, holder}) {
  const address = new URLSearchParams(location.search);
  let ready = null, user = createFollower();
  const clock = time.carry({
    needsFrames, isMoving, motion: advanceMotion, pose: (s, out) => poseOf(s.motion, out),
    system(s, seconds) {
      const text = systemStep(s, seconds, address.has("alone") ? null : user);
      if (timeStops(s)) clock.pause(ENDED);
      show();
      return text;
    }
  });

  let held = false;
  const waits = () => held || getState().departure.stage === "parked" || getState().motion.phase === "ended";
  function hold(on) {
    held = on;
    if (on) clock.pause(HELD); else clock.resume(HELD);
    show();
  }
  /** Puts the aircraft there; time stands still until run() is called. */
  function go(id) {
    ready ||= readyAircraft();
    user = createFollower();
    let ended = null;
    const s = aircraftAt(id, {ready: structuredClone(ready), user, prepare: fresh => setWeather(fresh.departure, getWeather()), missed: late => {ended = late;}});
    if (!s) {notify("開發：" + missedText(id, ended)); return false;}
    hold(true);
    clock.resume(ENDED);
    replaceState(s);
    show();
    return true;
  }
  function run() {
    const s = getState();
    if (s.motion.phase === "ended") go("stand");
    if (getState().departure.stage === "parked" && !getState().ground.services.boarding) notify(startDeparture(getState()));
    hold(false);
  }

  const box = document.createElement("div"), text = document.createElement("div"), row = document.createElement("div");
  box.style.cssText = BOX; box.id = "departPanel"; if (address.get("panel") === "0") box.style.display = "none";
  text.style.cssText = "padding:5px 8px;text-align:center"; row.style.cssText = ROW; box.append(text, row);
  const button = (label, press) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.style.cssText = BUTTON;
    b.addEventListener("click", press); row.append(b);
    return b;
  };
  const going = button("", () => waits() ? run() : hold(true));
  for (const place of PLACES) button(place.label, event => go(event.currentTarget.dataset.at)).dataset.at = place.id;
  function show() {
    const s = getState(), line = "開發中的離場畫面：" + (endText(s) || stageText(s));
    if (text.textContent !== line) text.textContent = line;
    const next = held || s.departure.stage === "parked" ? "執行離場" : s.motion.phase === "ended" ? "從頭再來" : "暫停";
    if (going.textContent !== next) going.textContent = next;
  }
  holder.querySelector("canvas").after(box);

  go(address.get("at") || "stand") || go("stand");
  clock.choose(Number(address.get("speed")) || 1);
  if (address.has("run")) run();
}
