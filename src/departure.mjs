// SPDX-License-Identifier: GPL-2.0-only
// The departure on the page: hands the movement to the clock of the page, asks which controls are held, and fetches the bar,
// the pavement and the tractor (part "departure" of code.mjs) once the aircraft could leave. The rules are in departure-logic.mjs.
import {DEPART} from "./depart-switch-logic.mjs";
import {answerCheck, leaveCheck} from "./checklist-read-logic.mjs";
import {createLead} from "./departure-lead.mjs";
import {advanceDeparture, haltTaxi, heldText, holdTakeoff, rejectTakeoff, resumeTaxi, returnToStand, standRefusal, startDeparture, startTakeoff,
  takeoffAgain} from "./departure-logic.mjs";
import {isMoving, needsFrames, timeStops} from "./departure-time-logic.mjs";
import {ownPower} from "./electrical-logic.mjs";
import {advanceMotion} from "./motion-logic.mjs";
import {poseOf} from "./pose-logic.mjs";
import {advance, needsTick, operateTablet} from "./sim.mjs";
import {askByHand, chooseHand, chooseProgram, steersByHand, towBack} from "./taxi-control-logic.mjs";
import {ourRoute} from "./tow-route-logic.mjs";
import {roadHeld} from "./tug-logic.mjs";
import {createWaiting} from "./waiting.mjs";

const ENDED = "ended", AGAIN_MS = 10000; // after a failed download
/** What each button does. After a jump nothing is mixed with the place before. */
const PRESSES = {parked: startDeparture, lineUp: startTakeoff, hold: holdTakeoff, halt: haltTaxi, resumePush: resumeTaxi, resumeTaxi, reject: rejectTakeoff, again: takeoffAgain,
  stand: returnToStand, answerCheck, leaveCheck, byHand: chooseHand, byProgram: chooseProgram, towBack};
const JUMPS = ["again", "stand", "towBack"];

/**
 * time: see time-control.mjs. importPart(name): see code.mjs. change(run): how the page lets the user change the aircraft.
 * onReady(): the bar has arrived. lead: see departure-lead.mjs. getViewer(): or null. bar: {after, deck, onSize} for departure-bar.mjs. developer(): what depart.mjs needs besides.
 */
export function createDeparture({time, getState, importPart, change, notify, onReady, lead: page, getViewer, bar, developer}) {
  const clock = time.carry({
    needsFrames, isMoving, motion: advanceMotion, pose: (s, out) => poseOf(s.motion, out),
    system(s, seconds) {
      if (!needsTick(s) && s.departure.stage === "parked") return null;
      const told = advance(s, seconds) ? s.last : "", stage = advanceDeparture(s, seconds);
      if (timeStops(s)) clock.pause(ENDED);
      return stage || told;
    }
  });
  const waiting = createWaiting({time, getState, importPart, page, deck: bar.deck,
    turnTablet(touch) {operateTablet(getState(), touch); getViewer()?.updateDisplays();}, hasPicture: () => !!getViewer()});
  const lead = createLead(page), listen = (type, act) => document.addEventListener(type, act, {capture: true, passive: true});
  // Before the page itself acts on it, so the press that does the last thing does not count.
  listen("pointerdown", e => {if (e.isPrimary) lead.lifted(); lead.touched(); lead.down(e.pointerId);});
  for (const type of ["pointerup", "pointercancel"]) listen(type, e => lead.up(e.pointerId));
  for (const type of ["keydown", "wheel"]) listen(type, () => lead.touched());
  listen("click", e => {if (!e.detail) lead.touched();}); // by a screen reader; that of a finger belongs to its pointerdown
  let part = null, view = null, asked = -Infinity, panel = null;
  async function fetchPart() {
    if (performance.now() - asked < AGAIN_MS) return;
    asked = Infinity;
    try {
      part = await importPart("departure");
      view = part.createDepartureBar({...bar, onPress: press, onAsk: ask});
      onReady();
    } catch (error) {
      console.warn("離場控制無法載入", error);
      if (isDue(guided)) notify("離場控制沒有載入，會再試一次。請確認網路");
      asked = performance.now();
    }
  }
  function press(does, need) {
    if (does === "go") {lead.to(need.control); return;}
    notify(change(() => {
      const text = PRESSES[does](getState());
      if (JUMPS.includes(does)) time.jumped();
      return text;
    }));
  }
  /** What the hands ask for goes straight to the aircraft, many times a second; only the first touch is news for the page. */
  function ask(asked, begins) {
    const touched = {...asked, begins};
    if (begins && !steersByHand(getState())) change(() => {askByHand(getState(), touched); return "";});
    else askByHand(getState(), touched);
  }
  let guided = true;
  const isDue = guide => getState().departure.stage !== "parked" || !guide && ownPower(getState());
  /** guide: the strip of the guide is in use. Called whenever something may have changed. */
  function update(guide = guided) {
    const s = getState(), away = s.departure.stage !== "parked", due = isDue(guide);
    guided = guide;
    if (!timeStops(s)) clock.resume(ENDED);
    waiting.update();
    getViewer()?.leave(away && view ? view.scenery : null, away && roadHeld(s.departure.stage, Math.max(s.motion.way, s.motion.furthest), ourRoute().route));
    // The last steps of the guide need the power of the aircraft: the bar is fetched meanwhile, so that it is there when they are done.
    if (!view && (due || ownPower(s))) {void fetchPart(); return;}
    if (!due) {view?.hide(); return;}
    view.update(s);
    lead.update({need: view.need?.control, isDone: () => !view.need?.control, isAway: () => getState().departure.stage !== "parked", top: view.box()?.top ?? 0});
  }
  return {
    update,
    /** What there is to do meanwhile, see waiting.mjs. */
    waiting,
    /** The aircraft has begun to leave: the bar has the place of the guide. */
    get away() {return getState().departure.stage !== "parked";},
    /** The bar would be on the page if it had arrived. */
    get late() {return !view && isDue(false);},
    /** The control that the bar has led to, as long as it is what is missing: {id, position}, or null. */
    get wanted() {return lead.led && view?.need?.control === lead.led ? {id: lead.led, position: view.need.position} : null;},
    /** "" or why this control cannot be moved now. */
    held: id => heldText(getState(), id),
    /** "" or why nothing may come to the aircraft now. */
    standRefusal: () => standRefusal(getState()),
    /** Where the bar covers the page, or null. */
    box: () => view?.box() || null,
    /** The panel of the developer switch, see depart.mjs. */
    async open() {if (DEPART && !panel) panel = (await importPart("depart")).createDepart({time, getState, notify, ...developer});}
  };
}
