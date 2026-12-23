// SPDX-License-Identifier: GPL-2.0-only
// The moving part of the sound: asks flight-sounds-logic.mjs what the aircraft sounds like now and hands it to audio.mjs, which
// owns the voices. Keeps only what was heard last, so that every joint and every lock is heard once. Nothing is rounded to a
// clock: single sounds follow the metres and the marks that the aircraft passes, and are laid on the clock of the sound ahead of time.
import {HITS,LAYER_KEYS,LAYERS,aroundLevels,flightEvents,flightMix,idleOutside,readFlight,roadHits,sourceOf,speechLevel} from "./flight-sounds-logic.mjs";
import {FLIGHT_LOOP_NAMES,FLIGHT_SHOT_NAMES} from "./flight-tones-logic.mjs";
import {wayTo} from "./mix-logic.mjs";

const AHEAD=.3;       // seconds of real time for which hits are laid on the clock; the state has to come more often than that
const AT_ONCE=.1;     // seconds between two changes of the loops
const JUMP=60;        // metres: farther than that nobody rolls between two readings
const TOO_LATE=.15;   // seconds: what should have been heard longer ago is left out, after a picture that took long
const layerOf=key=>LAYERS[key.replace(/\d$/,"")];
const rows=outside=>LAYER_KEYS.filter(key=>outside?layerOf(key).only?.[1]!==0:layerOf(key).only?.[0]!==0).map(key=>[key+(outside?"Outside":""),
  Object.freeze({sample:layerOf(key).sample,gain:1,place:outside?[0,1]:[1,0],flight:key,from:sourceOf(key,outside?1:0)||undefined,follow:layerOf(key).follow})]);
/** For the table of loops of audio-samples.mjs: every layer once as heard inside and once as heard outside, if it is heard there. */
export const FLIGHT_LOOPS=Object.freeze(Object.fromEntries([...rows(false),...rows(true)]));
/** What the moving aircraft needs, in the order in which it is needed. */
export const FLIGHT_SAMPLES=Object.freeze([...new Set(["rumble","joint","knock","roar","hum","tread","rush",...FLIGHT_LOOP_NAMES,...FLIGHT_SHOT_NAMES])]);
/** The aircraft leaves its stand, or an engine gives more than idle: from here on the sounds are made ready. */
export const flightNear=s=>!!s.motion&&(s.motion.phase!=="parked"||s.engines.some(e=>e.n1>21));

/** strike(part, strength, seconds from now, {from, side}): plays one part of HITS. now(): seconds of the clock of the sound. */
export function createFlight({now,strike}){
  let a={},b={},known=false,mixedAt=-1,laid=null,laidOn=null,calm=false;
  const mix={levels:{},rates:{},bed:NaN},idle={},hits=[],ways=new Map();
  const play=(sound,strength,delay,wheel)=>{
    const hit=HITS[sound];if(!(strength>0))return;
    for(const part of wheel&&hit.main||hit.parts)if(!(calm&&part[0]==="creak"))strike(part,strength,delay+part[3],{from:wheel===0?"nose":hit.from,side:hit.side||0});
  };
  /** Lays what the wheels will meet in the next moment on the clock, each once. */
  function road(f,hurry){
    const on=f.runway?"runway":f.backwards?"back":"way",v=f.ground*hurry,to=f.place+v*AHEAD;
    if(laidOn!==on||!(Math.abs(f.place-laid)<JUMP*Math.max(1,hurry)+v)){laidOn=on;laid=f.place;}
    if(!f.down||!v||to<=laid)return;
    for(const {at,sound,strength,wheel} of roadHits(f,laid,to,hurry,hits)){const delay=(at-f.place)/v;if(delay>-TOO_LATE)play(sound,strength,Math.max(0,delay),wheel);}
    laid=to;
  }
  return {
    mix,
    get around(){return aroundLevels(b);},
    get bed(){return mix.bed;},
    /** While somebody speaks, the factor for the background. */
    get depth(){return speechLevel(mix.bed);},
    setCalm(value){calm=!!value;},
    /**
     * Reads the state. ear: 0 flight deck, 1 outside, 2 cabin; at: where outside; hurry: speed of time; quiet: only the loops, no single sounds.
     * True when the loops have to change now.
     */
    read(s,{weather,ear,at,open,moving,hurry=1,quiet=false,force=false}){
      [a,b]=[b,a];readFlight(s,weather,b);
      if(known&&!quiet){flightEvents(a,b,(sound,strength)=>play(sound,strength,0));road(b,hurry);}else laidOn=null;
      const touch=known&&a.down!==b.down;known=true; // wheels are heard and gone at once
      const t=now();if(!force&&!touch&&t-mixedAt<AT_ONCE&&t>=mixedAt)return false;
      mixedAt=t;ways.clear();
      const way=name=>{let v=ways.get(name);if(v===undefined)ways.set(name,v=wayTo(name,at,open,moving).gain);return v;};
      flightMix(b,ear,ear===1?{ways:way,idle:idleOutside(s.engines,way,idle)}:{},mix);
      return true;
    },
    /** After a pause or a jump nothing of what lies between is heard. */
    forget(){known=false;laidOn=null;}
  };
}
