// SPDX-License-Identifier: GPL-2.0-only
// The start screen: where the flight begins, and the offer to go on with the last one. What a flight is that begins further
// on is in begin-state-logic.mjs, the choice itself in begin-choice.mjs.
import {qs} from "./ui.mjs";
import {nextStep} from "./guide.mjs";
import {legend} from "./controls.mjs";
import {createBeginChoice} from "./begin-choice.mjs";
import {COLD, LOSS, PREPARING, beginText, beginningById, failText} from "./begin-list-logic.mjs";
import {isCold, isRecent, whatText, whenText} from "./state-save-logic.mjs";

const LEAD = "飛機還是你上次離開時的樣子。可以接著做，或選一個起點重新開始。";
const DOUBLE_MS = 400; // the second tap of two quick ones does not answer the question that the first has raised

/**
 * saved: the last flight, see openSave(), or null. coach: the guide is switched on. load, getWeather: see createBeginChoice().
 * onBegin(flight): the user wants a new one: {state, guideDone, endSeen}, or null for the cold aircraft that is there already.
 * onResume(saved): the user goes on with the last one. Returns {enter(), end()}.
 */
export function createStartScreen({saved, coach, load, getWeather, onBegin, onResume, now = Date.now()}) {
  const enterButton = qs("enterButton"), resume = qs("resumeButton"), words = document.querySelector("#manualModal .lead"), foot = document.querySelector("#manualModal .gate-foot");
  const usual = {lead: words.textContent, enter: enterButton.textContent}, offers = !!saved && !isCold(saved.state);
  const choice = createBeginChoice({holder: qs("beginChoice"), load, getWeather, onChoose: show});
  let askedAt = 0; // when the question was put whether the last flight may be given up; 0: it is not on the page

  function tellLast() {
    const {at, state, dropped, guideDone} = saved;
    qs("resumeWhen").textContent = "上次離開：" + whenText(at, now);
    qs("resumeWhat").textContent = whatText(state, coach && !guideDone ? nextStep(state) : null) + "。" +
      (dropped.length ? "有 " + dropped.length + " 項讀不出來，會是冷艙的樣子。" : "");
  }
  /** The likelier choice is the prominent one, and to go on is while the question is on the page. */
  function rank(first) {
    for (const button of [resume, enterButton]) button.className = button === first ? "solid" : "quiet";
  }
  /** The lamps of the picture are those of the aircraft that was chosen. */
  async function paint() {
    const id = choice.chosen, state = await choice.peek().catch(() => null);
    if (state && id === choice.chosen) for (const lamp of document.querySelectorAll("#manualModal [data-lamp]")) {
      const {text, tone} = legend(state, lamp.dataset.lamp);
      lamp.dataset.tone = tone;
      lamp.querySelector("em").textContent = text;
    }
  }
  function show() {
    const id = choice.chosen;
    askedAt = 0;
    words.textContent = offers && id === COLD ? LEAD : id === COLD ? usual.lead : beginningById(id).lead;
    enterButton.textContent = offers ? beginText(id) : usual.enter;
    tell("");
    if (offers) {
      tellLast();
      rank(isRecent(saved.at, now) ? resume : enterButton);
    }
    void paint();
  }
  function tell(text) {
    qs("beginNote").textContent = text;
    qs("beginNote").hidden = !text;
  }
  function askFirst() {
    askedAt = performance.now();
    qs("resumeWhen").textContent = LOSS.title;
    qs("resumeWhat").textContent = LOSS.text(whenText(saved.at, now));
    enterButton.textContent = LOSS.yes(choice.chosen);
    rank(resume);
  }
  if (offers) {
    qs("resumeOffer").hidden = resume.hidden = false;
    foot.classList.add("has-offer");
    resume.addEventListener("click", () => onResume(saved), {once: true});
    show();
  }
  return {
    /** The main button was pressed. */
    async enter() {
      if (offers && !askedAt) return askFirst();
      if (offers && performance.now() - askedAt < DOUBLE_MS) return;
      if (choice.chosen === COLD) return onBegin(null);
      const label = enterButton.textContent, lock = on => { choice.lock(on); enterButton.disabled = resume.disabled = on; };
      enterButton.textContent = PREPARING;
      lock(true);
      try {
        const flight = await choice.take();
        lock(false);
        onBegin(flight);
      } catch (error) {
        console.warn("起點沒有準備好", error);
        lock(false);
        enterButton.textContent = label;
        tell(failText(error));
      }
    },
    /** The start screen turns into the guide that can be opened again: there is no choice any more. */
    end() {
      qs("resumeOffer").hidden = resume.hidden = qs("beginRow").hidden = true;
      tell("");
      enterButton.className = "solid";
      words.textContent = usual.lead;
      foot.classList.remove("has-offer");
    }
  };
}
