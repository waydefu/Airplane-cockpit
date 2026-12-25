// SPDX-License-Identifier: GPL-2.0-only
// What the strip of the guide says besides the step itself: where the control is, and whether the user has just done
// what was asked. Pure rules; the steps are in guide.mjs, the strip is drawn by coach.mjs.
import {CONTROL_GROUPS, controlById} from "./controls.mjs";
import {STEPS} from "./guide.mjs";

/** Where a control sits in the cockpit, by the view that shows it best. */
const PLACES = Object.freeze({power: "頂板", apu: "頂板", overhead: "頂板", fcu: "遮光罩", main: "主儀表板", pedestal: "中央操縱台", aftPedestal: "中央操縱台"});
const VERBS = Object.freeze({button: "按", knob: "轉", handle: "轉", dimmer: "轉", encoder: "轉", switch: "撥", lever: "推"});

export const tabOf = step => step.service ? null : controlById(step.id).group;
/** Is the page of the panel open on which this step is done? `panel` is {page, tab, part} of what is open, page null if nothing. */
export const isHere = (step, panel) => step.service ? panel.page === "ground" && panel.part === "services"
  : panel.page === "systems" && panel.tab === tabOf(step);

/** {verb, goal, place} around the name of the control: 轉 [IR 1] 到 NAV・頂板・「慣性」分頁. */
export function whereTexts(step, panel) {
  if (step.service) return {verb: "按", goal: "", place: isHere(step, panel) ? "就在這一頁" : "「地勤」面板"};
  const title = CONTROL_GROUPS.find(g => g.id === tabOf(step)).title;
  return {
    verb: VERBS[controlById(step.id).motion.kind], goal: step.goal && "到 " + step.goal,
    place: PLACES[step.view] + (isHere(step, panel) ? "・就在這一頁" : panel.page ? "・「" + title + "」分頁" : "")
  };
}

/** What is said once it is done. The crew has only been told; an engine that was switched on is not running yet. */
export const doneText = step => step.service ? "已通知地勤：" + step.label : "完成：" + step.label + (step.goal && " → " + step.goal);

/** The answer to an action, with the name of the control in front unless it begins with that itself. */
export const answerOf = (name, message) => message.startsWith(name) ? message : name + "：" + message;

/** Where lines may break: after a comma, a phrase longer than a line anywhere. The spaces around Latin words stay with them. */
export const phrases = text => text.split(/(?<=[，、。：])/);

/** The last words, once there is no step left. */
export const END = Object.freeze({index: STEPS.length - 1, total: STEPS.length, text: "飛機準備好了，可以後推", why: "接著按「開始後推」。啟動引擎、滑行到起飛，下方會一項一項說。"});

/** How long the user is left to look at what a step has done, before the next one is asked for: 示意, our own choice. */
export const LOOK_MS = 4000;

/** What the way on is called when it leads to a control or a panel; the words between which a line may break. */
export const JUMP = Object.freeze(["跳到", "下一個"]);

/** Instead of the reason there, while the bar of the departure has not arrived. */
export const COMING = "離場控制還在載入，好了會自己接上。";

const target = step => step.service || step.id;
const sameTask = (a, b) => a.index === b.index && target(a) === target(b) && a.position === b.position;
/** The same step goes on with another button, which may lie further down the page. */
export const isMoved = (before, after) => !!before && !!after?.many && before.index === after.index && target(before) !== target(after);
/**
 * Has the user just done what `before` asked for? `pressed` is the id of the control or service touched since then. A step
 * that only gave way to something else, because a switch was set back, is not done. s: the state now.
 */
export function achieved(before, after, pressed, s) {
  if (!before || before.waiting) return false;
  if (!after) return true;
  // The guide may go on ahead of a step that waits, and come back to it: what counts is the step itself.
  if (after.index !== before.index) return STEPS[before.index].done(s) || after.index > before.index && pressed === target(before);
  if (before.many && after.many) return false; // one of several buttons of the same step
  return after.index === before.index && pressed === target(before) && (after.waiting || !sameTask(before, after));
}

/**
 * The strip steps back while there is only something to wait for: "waiting", then "ready" once that is done, until the user
 * asks for the next step. "": the strip is there. before, after: steps; quiet: what it was. isGoing(id): the procedure
 * still runs; finished(id): "" or what is said once it is done; pressed: what the user has just touched.
 */
export function quietNow(quiet, before, after, {isGoing, finished, pressed = null}) {
  if (!after) return "";
  if (after.waiting) return isGoing(after.waits) ? "waiting" : ""; // else it needs the user, and the strip says why
  if (quiet === "waiting") return finished(before.waits) ? "ready" : "";
  return quiet === "ready" && !pressed && sameTask(before, after) ? "ready" : "";
}
