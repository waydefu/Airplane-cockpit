// SPDX-License-Identifier: GPL-2.0-only
// The moving aircraft for several tests: the state with its new parts, time that passes as in the application, and a user
// who does what the rules ask for.
import {advance,initialState,operate,selectPosition} from "../src/sim.mjs";
import {SYSTEM_STEP,newClock,skip} from "../src/clock-logic.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {advanceDeparture,holdTakeoff,initialDeparture,openNeeds,startDeparture} from "../src/departure-logic.mjs";
import {timeStops} from "../src/departure-time-logic.mjs";
import {hasDc} from "../src/electrical-logic.mjs";
import {engineRunning,engineStarting} from "../src/engine-logic.mjs";
import {selectFlaps} from "../src/flight-controls-logic.mjs";
import {INERTIAL_KNOB,inertialPhase,newInertial,stepInertial,turnInertialKnob} from "../src/inertial-cycle-logic.mjs";
import {advanceMotion,beginTakeoff,initialMotion,placeOnRunway} from "../src/motion-logic.mjs";
import {MASS_WITHOUT_FUEL,aircraftMass,takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {press,run,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";

const LATITUDE=25.07; // of Songshan: 331 s
// As long as sim.mjs does not know the units that take their time, this kit lets them align beside it.
const ALIGNS_BY_ITSELF="inertial" in initialState();
function align(s,seconds){
  if(ALIGNS_BY_ITSELF)return;
  const inputs={powered:hasDc(s),moving:s.motion.groundSpeed>0};
  s.inertial=s.inertial.map((unit,i)=>stepInertial(turnInertialKnob(unit,INERTIAL_KNOB[s.ir[i]],LATITUDE),seconds,inputs));
}
export const alignedUnits=s=>s.inertial.every(unit=>inertialPhase(unit)==="nav");

/** `told` collects the ids of the calls and the sentences of new stages; `user` acts after each step of the systems. */
export function moving(s=withBothEngines()){
  Object.assign(s,{motion:initialMotion(),departure:initialDeparture(),groundSpoilers:0});
  s.inertial??=[newInertial(),newInertial(),newInertial()];
  return {s,clock:newClock(),told:[],user:null};
}
/** One step of the systems as the page does it. */
export function systemStep(flight,seconds){
  const {s}=flight;
  advance(s,seconds);align(s,seconds);
  const text=advanceDeparture(s,seconds);
  if(text)flight.told.push(text);
  flight.user?.(s,seconds);
  return text;
}
export const stepsOf=(flight,each=()=>{})=>({
  motion:seconds=>{flight.told.push(...advanceMotion(flight.s,seconds));each(flight.s);},
  system:seconds=>{systemStep(flight,seconds);if(timeStops(flight.s))flight.clock.paused=true;}
});
/** Lets time pass until done(s); fails after `most` seconds. Returns the seconds. Looks after every step of the systems: a stage may last only one. */
export function until(flight,done,most,each){
  const steps=stepsOf(flight,each);
  for(let t=0;t<most;t+=SYSTEM_STEP){
    if(done(flight.s))return t;
    skip(flight.clock,SYSTEM_STEP,steps);
  }
  throw Error("not reached in "+most+" s, stage "+flight.s.departure.stage+", phase "+flight.s.motion.phase+": "+openNeeds(flight.s).map(n=>n.text));
}
export const wait=(flight,seconds,each)=>skip(flight.clock,seconds,stepsOf(flight,each));
export const atStage=id=>s=>s.departure.stage===id;

/**
 * Somebody who follows what is asked for: the engines in the push-back, then every open point that names a control. One
 * action at most every `pause` seconds; what has been done is noted in `did`.
 */
export function follower({pause=4,starts=true}={}){
  let rest=pause;const did=[];
  const act=(s,id,position)=>{did.push(id);rest=pause;position===undefined?operate(s,id):selectPosition(s,id,position);};
  const user=(s,seconds)=>{
    const {stage}=s.departure;
    if((rest-=seconds)>0||!["pushback","pushed","uncoupling","afterStart","askTaxi","holding"].includes(stage))return;
    if(starts&&["pushback","pushed"].includes(stage)&&!(engineRunning(s,0)&&engineRunning(s,1))){
      if(s.engineMode!==1)return act(s,"eng_mode",2);
      const next=[1,0].find(i=>!engineRunning(s,i));
      if(engineStarting(s,next))return stage==="pushed"&&!s.parkingBrake?act(s,"ParkBrk",1):undefined;
      return act(s,next?"Rcutoff":"Lcutoff");
    }
    const open=openNeeds(s).find(({control})=>control);
    if(open)act(s,open.control,open.position);
  };
  return Object.assign(user,{did});
}

/** The three units turned to NAV and really aligned, which takes 331 s. */
function aligned(flight){
  const {s}=flight;
  for(const id of ["IR1ModeKnb","IR2ModeKnb","IR3ModeKnb"])selectPosition(s,id,1);
  until(flight,alignedUnits,340);
}
/** Everything the crew does before the push-back, with both engines running already: the short way for many tests. */
export function readyToLeave(){
  const flight=moving(),{s}=flight;
  aligned(flight);
  if(!s.beacon)operate(s,"BeaconLtSwtch");
  selectPosition(s,"FlapsLever",1);run(s,40);
  flight.user=follower();
  return flight;
}
/** The usual way: engines off, the APU gives power and air, pumps on, flaps still in. */
export function readyWithApu(){
  const s=withApuBleed();
  for(let i=0;i<480&&!s.apuAvailable;i++)run(s,.25);
  if(!s.apuBleed)operate(s,"APUBleedBtn");
  const flight=moving(s);press(s,...PUMP_BUTTONS,"fd1","fd2");
  aligned(flight);
  press(s,"ExtPwrBtn");if(!s.beacon)operate(s,"BeaconLtSwtch");run(s,2);
  flight.user=follower();
  return flight;
}
/** On the runway, waiting for the user. */
export function lineUp(){
  const flight=readyToLeave();startDeparture(flight.s);
  until(flight,atStage("lineUp"),1800);holdTakeoff(flight.s);
  return flight;
}
/** Straight onto the runway with this weight, both engines at idle, take-off begun. */
export function rolling(mass,flaps=1,conditions={}){
  const flight=moving(),{s}=flight,fuel=mass-MASS_WITHOUT_FUEL,wing=Math.min(6200,fuel/2);
  s.fuel.kg=[wing,fuel-2*wing,wing];selectFlaps(s,flaps);run(s,60);placeOnRunway(s);
  const plan=takeoffPlan(aircraftMass(s),flaps,conditions);
  if(!beginTakeoff(s,plan))throw Error("the take-off did not begin");
  return flight;
}
