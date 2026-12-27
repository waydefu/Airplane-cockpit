// SPDX-License-Identifier: GPL-2.0-only
// The moving aircraft for several tests: the state with its new parts, time that passes as in the application, and a user
// who does what the rules ask for.
import {adjustFcu,advance,operate,selectPosition} from "../src/sim.mjs";
import {SYSTEM_STEP,newClock,skip} from "../src/clock-logic.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {advanceDeparture,holdTakeoff,initialDeparture,openNeeds,startDeparture} from "../src/departure-logic.mjs";
import {timeStops} from "../src/departure-time-logic.mjs";
import {engineRunning,engineStarting} from "../src/engine-logic.mjs";
import {selectFlaps} from "../src/flight-controls-logic.mjs";
import {irNavigates} from "../src/inertial-logic.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {lightsAt} from "../src/lights-order-logic.mjs";
import {startAllowed} from "../src/start-talk-logic.mjs";
import {advanceMotion,beginTakeoff,initialMotion,placeOnRunway} from "../src/motion-logic.mjs";
import {MASS_WITHOUT_FUEL,aircraftMass,takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {ALIGNED,IR_KNOBS,press,run,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";

export const alignedUnits=s=>[0,1,2].every(i=>irNavigates(s,i));

/** `told` collects the ids of the calls and the sentences of new stages; `user` acts after each step of the systems. */
export function moving(s=withBothEngines()){
  boardAll(s);
  Object.assign(s,{motion:initialMotion(),departure:initialDeparture(),groundSpoilers:0});
  return {s,clock:newClock(),told:[],user:null};
}
/** One step of the systems as the page does it. */
export function systemStep(flight,seconds){
  const {s}=flight;
  advance(s,seconds);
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
/** Until the tractor pushes, with somebody who only does what is asked for: the beacon and the brake. Afterwards the user is who he was. */
export function untilPush(flight,most=500,each){
  const {user}=flight;flight.user=follower({starts:false});
  try{return until(flight,atStage("pushback"),most,each);}finally{flight.user=user;}
}

/**
 * Somebody who follows what is asked for: the engines in the push-back, each after the answer, then every open point that names a control. One
 * action at most every `pause` seconds; what has been done is noted in `did`.
 */
export function follower({pause=4,starts=true}={}){
  let rest=pause;const did=[];
  const act=(s,id,position)=>{did.push(id);rest=pause;position===undefined?operate(s,id):selectPosition(s,id,position);};
  const user=(s,seconds)=>{
    const {stage}=s.departure;
    if((rest-=seconds)>0||!["confirmPush","chocks","brakesOff","pushback","pushed","uncoupling","afterStart","askTaxi","holding","askLineUp","lineUp"].includes(stage))return;
    if(starts&&["pushback","pushed"].includes(stage)&&!(engineRunning(s,0)&&engineRunning(s,1))){
      if(s.engineMode!==1)return act(s,"eng_mode",2);
      const next=[1,0].find(i=>!engineRunning(s,i));
      if(engineStarting(s,next)||!startAllowed(s))return stage==="pushed"&&!s.parkingBrake?act(s,"ParkBrk",1):undefined;
      return act(s,next?"Rcutoff":"Lcutoff");
    }
    const open=openNeeds(s).find(({control})=>control);
    if(open)act(s,open.control,open.position);
  };
  return Object.assign(user,{did});
}

/** The three units turned to NAV and really aligned. */
function aligned(flight){
  const {s}=flight;
  press(s,...IR_KNOBS);until(flight,alignedUnits,ALIGNED+1);
}
/** Above the end of the climb, as the crew selects it before the push-back. */
const chooseAltitude=s=>adjustFcu(s,"altitude",5000-s.altitude);
/** The lights and signs that are on before the push-back. */
export const lightsOn=s=>{for(const {id,want} of [...lightsAt("stand"),...lightsAt("push")])selectPosition(s,id,want);};
/** Everything the crew does before the push-back, with both engines running already: the short way for many tests. */
export function readyToLeave(){
  const flight=moving(),{s}=flight;
  aligned(flight);chooseAltitude(s);
  lightsOn(s);
  selectPosition(s,"FlapsLever",1);run(s,40);
  flight.user=follower();
  return flight;
}
/** The usual way: engines off, the APU gives power and air, pumps on, flaps still in. */
export function readyWithApu(){
  const s=withApuBleed();
  const flight=moving(s);press(s,...PUMP_BUTTONS,"fd1","fd2");
  aligned(flight);chooseAltitude(s);
  press(s,"ExtPwrBtn");lightsOn(s);run(s,2);
  flight.user=follower();
  return flight;
}
/** On the runway, cleared for the take-off, and the lights for it are on. */
export const readyToGo=s=>s.departure.stage==="lineUp"&&!openNeeds(s).length;
/** On the runway, waiting for the user. */
export function lineUp(){
  const flight=readyToLeave();startDeparture(flight.s);
  until(flight,atStage("lineUp"),1800);holdTakeoff(flight.s);until(flight,readyToGo,60);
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
