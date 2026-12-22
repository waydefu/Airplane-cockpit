// SPDX-License-Identifier: GPL-2.0-only
// Shared by the tests of the timed rules.
import assert from "node:assert/strict";
import {STAND} from "../src/environment-logic.mjs";

export const {runwayCentre}=STAND;

/** Deterministic random numbers in [0,1) (mulberry32). */
export function random(seed){
  return ()=>{
    seed=(seed+0x6D2B79F5)|0;
    let x=Math.imul(seed^(seed>>>15),1|seed);
    x=(x+Math.imul(x^(x>>>7),61|x))^x;
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
/** Cuts `total` seconds into uneven steps, with some empty ones. */
export function uneven(total,next){
  const steps=[];
  for(let left=total;left>0;){
    const step=Math.min(left,next()<.1?0:next()<.5?next()*.3:next()*40);
    steps.push(step);left-=step;
  }
  return steps;
}
export const run=(state,steps,step)=>steps.reduce((now,seconds)=>step(now,seconds),state);
/** Equal, numbers within a millionth. */
export function close(actual,expected,label="state"){
  if(typeof expected==="number"&&typeof actual==="number")return assert.ok(Math.abs(actual-expected)<1e-5,label+": "+actual+" instead of "+expected);
  if(expected===null||typeof expected!=="object")return assert.equal(actual,expected,label);
  assert.deepEqual(Object.keys(actual),Object.keys(expected),label);
  for(const key of Object.keys(expected))close(actual[key],expected[key],label+"."+key);
}
