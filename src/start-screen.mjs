// SPDX-License-Identifier: GPL-2.0-only
// The offer to go on with the last flight on the start screen.
import {qs} from "./ui.mjs";
import {nextStep} from "./guide.mjs";
import {isCold, isRecent, whatText, whenText} from "./state-save-logic.mjs";

const LEAD = "飛機停在松山機場，維持你上次離開時的樣子。可以接著做，或從全機斷電重新開始。";
let lead = ""; // the usual words, while others stand there

/** saved: the last flight, see openSave(), or null. coach: the guide is switched on. onResume(saved): the user goes on with it. */
export function offerResume(saved, {coach, onResume, now = Date.now()}) {
  if (!saved || isCold(saved.state)) return;
  const {at, state, dropped, guideDone} = saved, enter = qs("enterButton"), resume = qs("resumeButton");
  qs("resumeWhen").textContent = "上次離開：" + whenText(at, now);
  qs("resumeWhat").textContent = whatText(state, coach && !guideDone ? nextStep(state) : null) + "。" +
    (dropped.length ? "有 " + dropped.length + " 項讀不出來，會是冷艙的樣子。" : "");
  enter.textContent = "從冷艙開始";
  const words = document.querySelector("#manualModal .lead");
  lead = words.textContent;
  words.textContent = LEAD;
  // The likelier choice is the prominent one.
  const [first, second] = isRecent(at, now) ? [resume, enter] : [enter, resume];
  first.className = "solid";
  second.className = "quiet";
  qs("resumeOffer").hidden = resume.hidden = false;
  document.querySelector("#manualModal .gate-foot").classList.add("has-offer");
  resume.addEventListener("click", () => onResume(saved), {once: true});
}
/** The start screen turns into the guide that can be opened again: there is no choice any more. */
export function endOffer() {
  qs("resumeOffer").hidden = qs("resumeButton").hidden = true;
  qs("enterButton").className = "solid";
  if (lead) document.querySelector("#manualModal .lead").textContent = lead;
  document.querySelector("#manualModal .gate-foot").classList.remove("has-offer");
}
