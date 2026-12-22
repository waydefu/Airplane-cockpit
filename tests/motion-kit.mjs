// SPDX-License-Identifier: GPL-2.0-only
// The moving aircraft for several tests: the state with its two new parts, and time that passes as in the application.
import {advance,operate,selectPosition} from "../src/sim.mjs";
import {newClock,skip} from "../src/clock-logic.mjs";
import {advanceDeparture,initialDeparture,startDeparture,timeStops} from "../src/departure-logic.mjs";
import {selectFlaps} from "../src/flight-controls-logic.mjs";
import {advanceMotion,beginTakeoff,initialMotion,placeOnRunway} from "../src/motion-logic.mjs";
import {MASS_WITHOUT_FUEL,aircraftMass,takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {press,run,withBothEngines} from "./aircraft-kit.mjs";

/** `told` collects the ids of the calls and the sentences of new stages. */
export function moving(s=withBothEngines()){
  Object.assign(s,{motion:initialMotion(),departure:initialDeparture()});
  return {s,clock:newClock(),told:[]};
}
export const stepsOf=(flight,each=()=>{})=>({
  motion:seconds=>{flight.told.push(...advanceMotion(flight.s,seconds));each(flight.s);},
  system:seconds=>{advance(flight.s,seconds);const text=advanceDeparture(flight.s,seconds);if(text)flight.told.push(text);if(timeStops(flight.s))flight.clock.paused=true;}
});
/** Lets time pass until done(s); fails after `most` seconds. Returns the seconds. */
export function until(flight,done,most,each){
  const steps=stepsOf(flight,each);
  for(let t=0;t<most;t+=.5){
    if(done(flight.s))return t;
    skip(flight.clock,.5,steps);
  }
  throw Error("not reached in "+most+" s, stage "+flight.s.departure.stage+", phase "+flight.s.motion.phase);
}
export const atStage=id=>s=>s.departure.stage===id;

/** Everything the crew does before the push-back, with the controls of the cockpit. */
export function readyToLeave(){
  const flight=moving(),{s}=flight;
  press(s,"IR1ModeKnb","IR2ModeKnb","IR3ModeKnb");
  if(!s.beacon)operate(s,"BeaconLtSwtch");
  selectPosition(s,"FlapsLever",1);run(s,40);
  return flight;
}
export function lineUp(){
  const flight=readyToLeave();startDeparture(flight.s);
  until(flight,atStage("lineUp"),1800);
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
