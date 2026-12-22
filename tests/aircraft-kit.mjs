// SPDX-License-Identifier: GPL-2.0-only
// Aircraft states used by several system tests, reached with the same actions a user would take.
import {initialState,operate,advance,requestService,selectPosition} from "../src/sim.mjs";

/** Lets time pass in steps of a quarter second, like the application does. Returns everything the user was told. */
export function run(s,seconds){
  const told=[];
  for(let i=0;i<seconds*4;i++)if(advance(s,.25))told.push(s.last);
  return told;
}
export const press=(s,...ids)=>ids.map(id=>operate(s,id));

/** Does what a step of the guide asks for, by pressing exactly the highlighted button. */
export const follow=(s,step)=>step.service?requestService(s,step.service):step.position===undefined?operate(s,step.id):selectPosition(s,step.id,step.position);
/** The ground crew checks the stand and gives the signal. */
export function clearToStart(s){requestService(s,"clearance");run(s,25);return s;}

export function onGroundPower(){
  const s=initialState();press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");return s;
}
/** Ground power, APU running and its bleed air on. */
export function withApuBleed(){
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,9);press(s,"APUBleedBtn");run(s,2);return s;
}
export function withEngine2(){
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,60);return s;
}
/** Both engines at idle, everything of the start switched off again. */
export function withBothEngines(){
  const s=withEngine2();press(s,"Lcutoff");run(s,60);
  selectPosition(s,"eng_mode",1);press(s,"APUBleedBtn","ExtPwrBtn","APUMasterBtn");run(s,20);return s;
}
