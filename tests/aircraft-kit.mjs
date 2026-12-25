// SPDX-License-Identifier: GPL-2.0-only
// Aircraft states used by several system tests, reached with the same actions a user would take.
import {initialState,operate,advance,requestService,selectPosition} from "../src/sim.mjs";
import {newApu,pressApuStart,setApuMaster,stepApu} from "../src/apu-cycle-logic.mjs";
import {restoreApu} from "../src/apu-logic.mjs";
import {INERTIAL_KNOB,newInertial,stepInertial,turnInertialKnob} from "../src/inertial-cycle-logic.mjs";
import {LATITUDE} from "../src/inertial-logic.mjs";

/** Lets time pass in steps of a quarter second, like the application does. Returns everything the user was told. */
export function run(s,seconds){
  const told=[];
  for(let i=0;i<seconds*4;i++)if(advance(s,.25))told.push(s.last);
  return told;
}
export const press=(s,...ids)=>ids.map(id=>operate(s,id));

/** The signs the guide asks for, each one press from a cold aircraft. */
export const SIGNS=["SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch"];
export const IR_KNOBS=["IR1ModeKnb","IR2ModeKnb","IR3ModeKnb"];
/** Seconds of a full alignment at Songshan. */
export const ALIGNED=331;
/** All three selectors at NAV, and the time that takes. */
export function align(s){press(s,...IR_KNOBS);run(s,ALIGNED);return s;}
/** What the three units are like this many seconds after their selectors were turned, with power all the time. */
export const unitsAt=(positions,seconds=ALIGNED)=>positions.map(position=>
  stepInertial(turnInertialKnob(newInertial(),INERTIAL_KNOB[position],LATITUDE),seconds,{powered:true}));

/** Does what a step of the guide asks for, by pressing exactly the highlighted button. */
export const follow=(s,step)=>step.service?requestService(s,step.service):step.position===undefined?operate(s,step.id):selectPosition(s,step.id,step.position);
/** The ground crew checks the stand and gives the signal. */
export function clearToStart(s){requestService(s,"clearance");run(s,25);return s;}

export function onGroundPower(){
  const s=initialState();press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");return s;
}
/** Seconds from the START button to AVAIL when MASTER has only just been pressed: 20 for the flap, 46 for the APU. */
export const APU_STARTS=66;
/** Seconds from closing the bleed and MASTER OFF until the APU stands: 120 to cool, 50 to run down. */
export const APU_STOPS=170;
/** MASTER and START were pressed this many seconds ago. */
export const startedApu=seconds=>stepApu(pressApuStart(setApuMaster(newApu(),true,true),true),seconds,true);
/** The same aircraft with this APU. */
export const giveApu=(s,apu)=>{restoreApu(s,{apu});return s;};
/** Ground power, APU running and its bleed air on. */
export function withApuBleed(){
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,APU_STARTS+1);press(s,"APUBleedBtn");run(s,2);return s;
}
/** On its own power, with the cable of the ground power taken away. */
export function withoutCable(s){if(s.externalPower)operate(s,"ExtPwrBtn");requestService(s,"power");run(s,60);return s;}
export function withEngine2(){
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,60);return s;
}
/** Both engines at idle, everything of the start switched off again. */
export function withBothEngines(){
  const s=withEngine2();press(s,"Lcutoff");run(s,60);
  selectPosition(s,"eng_mode",1);press(s,"APUBleedBtn","ExtPwrBtn","APUMasterBtn");run(s,APU_STOPS);return s;
}
