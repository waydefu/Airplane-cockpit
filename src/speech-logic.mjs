// SPDX-License-Identifier: GPL-2.0-only
// How long it takes until somebody answers. Pure rules for speech-player.mjs; the ranges stand with the lines.
export const REPLY=Object.freeze({
  gap:.55,             // seconds between two lines that name no range
  skew:1.8,longest:8,  // short delays are more frequent than long ones, as on a real frequency; none is longer than this
  showAfter:1.5,showOver:2 // the notice appears after showAfter seconds if the whole delay is longer than showOver
});
/** A value of [from,to]; skew above 1 prefers the lower end. random() gives 0–1. */
export const between=([from,to],random,skew=1)=>from+(to-from)*random()**skew;
/** Seconds of silence before a line that answers another one. */
export const replyDelay=(line,random)=>line.wait?Math.min(REPLY.longest,between(line.wait,random,REPLY.skew)):REPLY.gap;
/** What the subtitle says during the silence before `line`, and after how many seconds; null: nothing. */
export function waitNotice(line,delay){
  if(line.cut)return {at:.3,text:"（略）"}; // time was left out here: nobody owes an answer
  return delay>REPLY.showOver?{at:REPLY.showAfter,text:"等待回覆…"}:null;
}
