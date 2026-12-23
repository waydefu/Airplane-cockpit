// SPDX-License-Identifier: GPL-2.0-only
// What can be heard and why: the tables of recordings and synthesised beds, and the pure rules that turn the
// simulator state into sound levels. No Web Audio and no DOM here; audio.mjs plays it.
//
// Adding a sound: a line in scripts/build-audio.sh (or in SYNTHESISED), one entry in SAMPLES, and for a loop its rule
// in LOOPS. tests/audio.test.mjs compares the tables with public/audio/a320/sources.json.
import {hasAc,hasDc} from "./electrical-logic.mjs";
import {apuSpeedSettles,stepApu} from "./apu-cycle-logic.mjs";
import {packFlowing} from "./bleed-logic.mjs";
import {IDLE_N2} from "./engine-logic.mjs";
import {yellowPumpRunning,bluePumpRunning} from "./hydraulic-logic.mjs";
import {flapsMoving,slatsMoving} from "./flight-controls-logic.mjs";
import {controlById} from "./controls.mjs";

// The simulator's own durations, so one schedule per phase stays in step with the simulated speed.
/** Recordings in public/audio/a320. loopStart/loopEnd come from sources.json. The engine is a CFM56, not a LEAP. */
export const SAMPLES=Object.freeze({
  button:{file:"button.wav",gain:.5},
  fcu:{file:"fcu.wav",gain:.45},
  switch:{file:"switch.wav",gain:.4},
  knob:{file:"knob.wav",gain:.3},
  lever:{file:"lever.wav",gain:.55},
  relay:{file:"relay.wav",gain:.6},
  chime:{file:"chime.mp3",gain:.35},
  avionics:{file:"avionics.mp3",gain:.32,loopStart:.149977,loopEnd:4.068345},
  aircond:{file:"aircond.mp3",gain:.6,loopStart:.149977,loopEnd:3.551338},
  apu:{file:"apu.mp3",gain:.22,loopStart:.149977,loopEnd:2.871066},
  engineInside:{file:"engine-inside.mp3",gain:.5,loopStart:.149977,loopEnd:5.149977},
  engineOutside:{file:"engine-outside.mp3",gain:.45,loopStart:.149977,loopEnd:6.049977},
  starter:{file:"starter.mp3",gain:.4,loopStart:.149977,loopEnd:4.649977},
  flaps:{file:"flaps.mp3",gain:.35,loopStart:.149977,loopEnd:3.649977},
  ptu:{file:"ptu.mp3",gain:.5,loopStart:.149977,loopEnd:1.449388}
});
/** Made in the browser by audio-synth.mjs. `tone`: contains a steady tone, which needs another kind of seam. */
export const SYNTHESISED=Object.freeze({
  wind:{seconds:12.1,channels:1,gain:.3},
  gust:{seconds:8.7,channels:2,gain:.3},
  apron:{seconds:10.3,channels:1,gain:.3},
  rain:{seconds:6.1,channels:2,gain:.6},
  pump:{seconds:4,channels:1,gain:.12,tone:true},  // electric hydraulic pump: no recording exists in the archive
  gpu:{seconds:5,channels:1,gain:.3,tone:true}      // diesel of the ground power unit
});

// ---- rules: each returns the level 0–1 and may return a playback rate; level 0 means silent
const PLACES=Object.freeze({inside:0,outside:1});
/** Speed 0–1 of a turning engine against its idle speed. Below the idle speed the recording is played lower and quieter. */
export function engineSound(engine){
  const speed=Math.min(1.1,Math.max(0,engine.n2/IDLE_N2)),burning=engine.phase==="lit"||engine.phase==="idle";
  return {level:speed<.03?0:speed**1.6*(burning?1:.6),rate:.3+.7*speed};
}
const engineLoop=(i,sample,place,pan)=>({sample,place,pan,
  // The two engines never run at exactly the same speed; the slight beat between them is heard in reality too.
  hear(s){const {level,rate}=engineSound(s.engines[i]);return {level,rate:rate*(i?1.012:1)};}});
const on=(test,rate=1)=>({level:test?1:0,rate});
/**
 * Every looping sound of the aircraft and the unit that feeds it. bus: volume control, "cockpit" if left out; place: loudness inside and outside (示意, by ear); fade: seconds;
 * hear(state): what it does now. The APU is not here: its run-up is scheduled in one go by audio.mjs.
 */
export const LOOPS=Object.freeze({
  avionics:{sample:"avionics",place:[1,0],fade:[2.5,1.4],hear:s=>on(hasAc(s))},
  aircond:{sample:"aircond",place:[1,0],fade:[3,2],hear:s=>({level:[0,.75,1][packFlowing(s,0)+packFlowing(s,1)],rate:1})},
  engine1Inside:engineLoop(0,"engineInside",[1,0],-.35),
  engine2Inside:engineLoop(1,"engineInside",[1,0],.35),
  engine1Outside:engineLoop(0,"engineOutside",[0,1],0),
  engine2Outside:engineLoop(1,"engineOutside",[0,1],0),
  starter:{sample:"starter",place:[1,0],fade:[1.5,2.5],hear:s=>on(s.engines.some(e=>e.starterTurning))},
  ptu:{sample:"ptu",place:[.8,1],fade:[.05,.15],hear:s=>on(s.hydraulics.ptuRunning)},
  flaps:{sample:"flaps",place:[.35,1],fade:[.3,.4],hear:s=>on(flapsMoving(s)||slatsMoving(s))},
  yellowPump:{sample:"pump",place:[.5,1],fade:[.5,.7],hear:s=>on(yellowPumpRunning(s))},
  bluePump:{sample:"pump",place:[.5,1],fade:[.5,.7],hear:s=>on(bluePumpRunning(s),1.06)},
  // The unit runs as long as it stands there connected, whether or not the aircraft uses its power.
  gpu:{sample:"gpu",bus:"ambient",place:[.18,1],fade:[2,2],hear:s=>on(s.externalConnected)}
});
export const APU_PLACE=Object.freeze([1,1.8]);
/** Outside, the wind is not dulled by the cockpit, and the drops on the windshield are far away. */
const AMBIENT_PLACE=Object.freeze({wind:[1,1.2],gust:[1,1.3],apron:[1,1.8],rain:[1,.6]});
export const placeNumber=place=>PLACES[place]??0;

const WEATHER=Object.freeze({
  clear:{wind:.5,gust:.35,apron:1,rain:0},
  cloudy:{wind:.8,gust:.7,apron:.9,rain:0},
  rain:{wind:1,gust:.8,apron:.5,rain:1},
  fog:{wind:.25,gust:.1,apron:.6,rain:0}
});
/** Mechanical sound of a control. It says the control moved, not that a system reacted. */
export function soundForControl(id){return controlById(id)?.sound||"button";}

export const clamp01=v=>Math.min(1,Math.max(0,Number(v)||0));
const APU_SOUND={off:"off",waiting:"start",starting:"start",available:"run",cooling:"run",stopping:"stop"};
export {apuSpeedSettles};
/** The speed of an APU, 0..1, this many seconds later if nobody touches it. */
export const apuLater=(unit,seconds)=>stepApu(unit,seconds,unit.powered).n/100;
/** Audible APU speed for simulated N 0..1: slow on the starter, then accelerating. */
export function apuSpeed(progress){const p=clamp01(progress);return .3*p+.7*p*p*(3-2*p);}
export const apuRate=n=>.22+.78*apuSpeed(n);
export const apuLevel=n=>SAMPLES.apu.gain*Math.pow(apuSpeed(n),1.3);
/** Levels of the weather beds for weather, local time and place; Songshan's apron is quiet at night. */
export function ambientLevels(weather,hours=12,place=0){
  const w=WEATHER[weather]||WEATHER.clear,h=((Number(hours)||0)%24+24)%24,levels={};
  for(const name of Object.keys(w))levels[name]=w[name]*AMBIENT_PLACE[name][place]*(name==="apron"&&(h>=23||h<6)?.3:1);
  return levels;
}
/** The parts of the simulator state that cause one-shots or the APU sound. Writes into `out`. */
export function readAudioState(s,out={}){
  out.bat1=!!s.batteries?.[0];out.bat2=!!s.batteries?.[1];
  out.ext=!!s.externalPower;out.gen=!!(s.apuAvailable&&s.apuGenerator);
  out.ac=hasAc(s);out.dc=hasDc(s);
  out.belts=!!s.seatbelts;
  out.master=!!s.apuMaster;
  out.unit=s.apu; // the whole APU: it also says how the speed goes on
  out.apu=APU_SOUND[s.apu.phase];if(out.apu==="start"&&s.apuN===0)out.apu="off"; // the flap opens, nothing turns yet
  out.apuN=clamp01(s.apuN/100);
  return out;
}
/** Calls emit(name,options) for every one-shot caused by going from `a` to `b`. */
export function audioEvents(a,b,emit){
  if(a.ext!==b.ext)emit("relay");
  if(a.gen!==b.gen)emit("relay",{gain:.7,rate:1.08});
  if(a.bat1!==b.bat1||a.bat2!==b.bat2)emit("relay",{gain:.35,rate:1.25});
  if(a.belts!==b.belts&&b.dc)emit("chime");
}

