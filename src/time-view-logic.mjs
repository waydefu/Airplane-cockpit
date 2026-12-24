// SPDX-License-Identifier: GPL-2.0-only
// How fast time runs, in words: the speeds to choose from, why it may not run faster, and what is told when fast time ends.
// Pure rules; wait-chip.mjs draws them, time-logic.mjs decides the speed. What is waited for: waits-logic.mjs.
import {ALERTS} from "./alerts-logic.mjs";
import {FACTORS} from "./clock-logic.mjs";
import {LIMIT_TEXT} from "./departure-texts.mjs";

const CALM_MS = 1500;         // real time, see comes()

/**
 * Does the countdown come now? In real time at once. With a chosen speed many things are over within a second, and a chip
 * that flashes tells nobody anything. isThere: it is in sight already; isCalled: the guide waits for it; ms: since there is
 * something to say.
 */
export const comes = (shown, pace, {isThere = false, isCalled = false, ms = 0} = {}) => shown && (isThere || isCalled || pace.tone === "" || ms >= CALM_MS);

/** Why time runs slower than wanted, and how fast instead: 引擎啟動中，暫時 ×1. */
export const limitText = ({why, most}) => why ? LIMIT_TEXT[why] + "，暫時 ×" + most : LIMIT_TEXT[""];

/**
 * {hint, tone, speed, reason, speeds}. time: that of the runner, see time-logic.mjs. tone: "fast", "limited" (slower than wanted) or
 * "" in real time. held: no time passes until the cockpit is there. reason: why not faster.
 * speeds: [{factor, chosen, free}] for the choice.
 */
export function paceOf(time, {held = false} = {}) {
  const wish = time.waiting ? FACTORS.at(-1) : time.chosen, limited = time.factor < wish && time.why !== "", fast = time.factor > 1;
  return {
    hint: held ? "駕駛艙準備好後才繼續" : limited ? limitText(time) : time.waiting ? "快轉到完成，聲音照常" : fast ? "時間加快中，聲音照常" : "照真實時間，可以先做別的",
    tone: limited ? "limited" : fast ? "fast" : "", speed: "×" + time.factor, reason: limitText(time),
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
