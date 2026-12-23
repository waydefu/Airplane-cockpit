// SPDX-License-Identifier: GPL-2.0-only
// What the line about time says: which procedure can be waited for, how long it still takes, how fast time runs and why it
// may not run faster. Pure rules; time-control.mjs draws it, time-logic.mjs decides the speed.
import {ALERTS} from "./alerts-logic.mjs";
import {FACTORS} from "./clock-logic.mjs";
import {LIMIT_TEXT} from "./departure-texts.mjs";
import {countdown} from "./timing-logic.mjs";

// Real time holds while an engine starts, and doors and flaps are done before anybody has read the line.
const NOT_OFFERED = Object.freeze(["engine1", "engine2", "doors", "flaps"]);
const LEAST_SECONDS = 10;     // a shorter wait is not worth a line that comes and goes
const CALM_MS = 1500;         // real time, see comes()
const UNKNOWN_SECONDS = 30;   // where nobody knows how long it takes, only to choose between several

/**
 * The procedure that the line is about, out of runningProcedures(), or null: what is waited for already, what the guide waits
 * for (wanted: its id), else the longest one. known: the id the line was about before; that one stays until it is done.
 */
export function offered(running, {waiting = "", wanted = "", known = ""} = {}) {
  const long = running.filter(({id, left}) => !NOT_OFFERED.includes(id) && (left === null || left >= LEAST_SECONDS || id === known || id === waiting));
  const seconds = ({left}) => left ?? UNKNOWN_SECONDS;
  return long.find(({id}) => id === waiting) || long.find(({id}) => id === wanted) ||
    long.reduce((most, next) => !most || seconds(next) > seconds(most) ? next : most, null);
}

/**
 * Does the line come now? In real time at once. With a chosen speed many things are over within a second, a door for example,
 * and a line that flashes tells nobody anything. isThere: it is in sight already; ms: since there is something to say.
 */
export const comes = (view, isThere, ms) => view.shown && (isThere || view.tone === "" || ms >= CALM_MS);

/** Why time runs slower than wanted, and how fast instead: 引擎啟動中，暫時 ×1. */
export const limitText = ({why, most}) => why ? LIMIT_TEXT[why] + "，暫時 ×" + most : LIMIT_TEXT[""];

/**
 * {shown, id, what, hint, tone, speed, canWait, waits, wanted, speeds}. time: that of the runner, see time-logic.mjs.
 * tone: "fast", "limited" (slower than wanted) or "" in real time. canWait: there is something to wait for; waits: it is being
 * waited for; wanted: the guide does not go on before it is done. held: no time passes until the cockpit is there. speeds: [{factor, chosen, free}] for the choice.
 */
export function timeView(time, running, {wanted = "", known = "", held = false} = {}) {
  const thing = offered(running, {waiting: time.waiting, wanted, known}), waits = time.waiting !== "";
  const wish = waits ? FACTORS.at(-1) : time.chosen, limited = time.factor < wish && time.why !== "", fast = time.factor > 1;
  const hint = held ? "駕駛艙準備好後才繼續" : limited ? limitText(time) : waits ? "快轉到完成，聲音照常" : fast ? "時間加快中，聲音照常"
    : thing?.id === wanted ? "下一步要等它完成" : "會自己進行，可以先做別的";
  return {
    shown: thing !== null || fast || limited, id: thing?.id || "",
    what: !thing ? "時間" : thing.text + (thing.left === null ? "" : " " + countdown(thing.left)),
    hint, tone: limited ? "limited" : fast ? "fast" : "", speed: "×" + time.factor,
    canWait: thing !== null, waits, wanted: thing !== null && thing.id === wanted && !waits,
    speeds: FACTORS.map(factor => ({factor, chosen: factor === wish, free: factor <= time.most}))
  };
}

/**
 * What the user is told after a report of the runner, or "". before: the time as it was, {factor, waiting}. Only fast time
 * can end, so in real time there is just what the aircraft has to say. The wait is over as well when what was waited for cannot go
 * on without the user: missing says why, see heldUp(). recent: what was said a moment ago, which the end must not wipe away.
 */
export function newsText({texts = [], alerts = [], notes = []}, before, time, {missing = "", recent = ""} = {}) {
  const join = parts => [...new Set(parts)].join(" · "), news = texts.slice(-2), said = join(news), back = "時間回到 ×" + time.factor;
  if (notes.includes("alert") && (before.factor > 1 || before.waiting)) return join([ALERTS[alerts[0]], ...news.slice(-1)]) + "。" + back;
  if (notes.includes("done")) {
    const ends = missing && !said.includes(missing) ? join([...news.slice(-1), missing]) : said;
    return (ends || recent || "等待結束") + "。" + back; // whatever ended it: nobody claims that it was done
  }
  return said;
}
