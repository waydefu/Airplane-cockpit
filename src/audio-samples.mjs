// SPDX-License-Identifier: GPL-2.0-only
// What can be heard and why: the tables that audio.mjs plays, put together from audio-items.mjs, and the pure rules that
// turn the simulator state into sounds. No Web Audio and no DOM here.
//
// Adding a sound: a line in scripts/build-audio.sh or a sound in audio-beds.mjs, and a row here or in audio-items.mjs.
// tests/audio.test.mjs compares the tables with public/audio/a320/sources.json.
import {hasAc,hasDc} from "./electrical-logic.mjs";
import {apuSpeedSettles,stepApu} from "./apu-cycle-logic.mjs";
import {ITEMS,PUT_BACK} from "./audio-items.mjs";
import {FLIGHT_LOOPS} from "./audio-flight.mjs";
import {EARS} from "./flight-sounds-logic.mjs";
import {controlById} from "./controls.mjs";

/** What was never changed. */
const KEPT=Object.freeze({
  samples:{chime:{file:"chime.mp3"}},
  loops:{
    wind:{sample:"wind",gain:.3,bus:"ambient",from:"apron"},gust:{sample:"gust",gain:.3,bus:"ambient",from:"apron"},
    apron:{sample:"apron",gain:.3,bus:"ambient",from:"apron"}
  },
  clicks:{chime:()=>[["chime",.35,1,0]]} // also rung before an announcement, see chatter.mjs
});
/** The tables {samples, loops, clicks} with these items as they were before. */
export function tablesWith(putBack){
  const tables={samples:{},loops:{},clicks:{}},rows=Object.entries(ITEMS).map(([id,item])=>putBack.includes(id)?item.before:item.now);
  for(const row of [KEPT,...rows])for(const kind of Object.keys(row))Object.assign(tables[kind],row[kind]);
  return tables;
}
const tables=tablesWith(PUT_BACK);
export const SAMPLES=Object.freeze(tables.samples);
/** Every looping sound. Those with `flight` belong to the moving aircraft, see audio-flight.mjs; the others without hear() follow the weather, see ambientLevels(). */
export const LOOPS=Object.freeze({...tables.loops,...FLIGHT_LOOPS});
export const CLICKS=Object.freeze(tables.clicks);

export const placeNumber=place=>EARS[place]??0;
/**
 * The third place, a seat in the cabin over the wing: loudness of the machines there, where it is not that of the flight deck. The fans of
 * the avionics are far ahead; pumps, transfer unit and the drive of the flaps lie below the floor. 示意, the total fitted to 64 dB(A) in two A321.
 */
const CABIN=Object.freeze({avionics:.25,aircond:1.5,airflow:1.25,yellowPump:.9,bluePump:.8,ptu:1.25,flaps:1,gpu:.6});
export const loudnessAt=(name,{place},where)=>where===EARS.cabin?place[0]&&(CABIN[name]??place[0]):place[where];
/** How loud a press is heard: outside they were always softer; a passenger hears the chime, not the switches. */
export const clickAt=(kind,where)=>where===EARS.cabin?kind==="chime"?1:.12:where?.6:1;
const WEATHER=Object.freeze({
  clear:{wind:.5,gust:.35,apron:1,rain:0},
  cloudy:{wind:.8,gust:.7,apron:.9,rain:0},
  rain:{wind:1,gust:.8,apron:.5,rain:1},
  fog:{wind:.25,gust:.1,apron:.6,rain:0}
});
// [inside, outside, cabin] before the way through the airframe. More inside: the wind strikes the skin itself, and a cold flight deck
// should not seem broken on a phone. The drops strike the windshield; outside they are far away.
const AMBIENT_PLACE=Object.freeze({wind:[2.1,1.2,1.8],gust:[2.3,1.3,2],apron:[3.2,1.8,3.2],rain:[1,.6,.6]});
/** Levels of the weather beds for weather, local time and place; Songshan's apron is quiet at night. */
export function ambientLevels(weather,hours=12,place=0){
  const w=WEATHER[weather]||WEATHER.clear,h=((Number(hours)||0)%24+24)%24,levels={};
  for(const name of Object.keys(w))levels[name]=w[name]*AMBIENT_PLACE[name][place]*(name==="apron"&&(h>=23||h<6)?.3:1);
  return levels;
}

// Controls whose mechanism differs from that of their kind.
const CONTROL_CLICK=Object.freeze({
  eng_mode:"rotary",Lcutoff:"master",Rcutoff:"master",FlapsLever:"flapLever",SpdBrk:"speedBrake",ParkBrk:"parkBrake",thr_l_body:"thrust",thr_r_body:"thrust"
});
/**
 * Which of CLICKS the control makes. It says the control moved, not that a system reacted. "dimmer" is a brightness knob,
 * which is silent between its ends.
 */
export function clickFor(id){
  const {sound="button",motion}=controlById(id)||{};
  return CONTROL_CLICK[id]??{knob:"rotary",dimmer:"dimmer"}[motion?.kind]??(sound==="lever"?"thrust":sound);
}

export const clamp01=v=>Math.min(1,Math.max(0,Number(v)||0));
const APU_SOUND={off:"off",waiting:"start",starting:"start",available:"run",cooling:"run",stopping:"stop"};
export {apuSpeedSettles};
/** The speed of an APU, 0..1, this many seconds later if nobody touches it. */
export const apuLater=(unit,seconds)=>stepApu(unit,seconds,unit.powered).n/100;
/** Audible APU speed for simulated N 0..1: slow on the starter, then accelerating. */
export function apuSpeed(progress){const p=clamp01(progress);return .3*p+.7*p*p*(3-2*p);}
export const apuRate=n=>.22+.78*apuSpeed(n);
export const apuLevel=n=>.22*Math.pow(apuSpeed(n),1.3);
/** The parts of the simulator state that cause one-shots or the APU sound. Writes into `out`. */
export function readAudioState(s,out={}){
  out.bat1=!!s.batteries?.[0];out.bat2=!!s.batteries?.[1];
  out.ext=!!s.externalPower;out.gen=!!(s.apuAvailable&&s.apuGenerator);
  out.ac=hasAc(s);out.dc=hasDc(s);
  out.belts=!!s.seatbelts;
  out.lights=Object.values(s.lights||{}); // positions 0–1 of the brightness knobs
  out.master=!!s.apuMaster;
  out.unit=s.apu; // the whole APU: it also says how the speed goes on
  out.apu=APU_SOUND[s.apu.phase];if(out.apu==="start"&&s.apuN===0)out.apu="off"; // the flap opens, nothing turns yet
  out.apuN=clamp01(s.apuN/100);
  return out;
}
/** Calls emit(name of CLICKS) for every one-shot caused by going from `a` to `b`. */
export function audioEvents(a,b,emit){
  if(a.ext!==b.ext)emit("relay");
  if(a.gen!==b.gen)emit("relayGen");
  if(a.bat1!==b.bat1||a.bat2!==b.bat2)emit("relayBattery");
  if(a.belts!==b.belts&&b.dc)emit("chime");
  if(b.lights.some((v,i)=>v!==a.lights[i]&&(v<=0||v>=1)))emit("dimmerEnd");
}
