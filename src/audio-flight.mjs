// SPDX-License-Identifier: GPL-2.0-only
// The moving part of the sound: asks flight-sounds-logic.mjs what the aircraft sounds like now and hands it to audio.mjs, which
// owns the voices. Keeps only what was heard last, so that every joint and every lock is heard once. Nothing is rounded to a
// clock: single sounds follow the metres and the marks that the aircraft passes, and are laid on the clock of the sound ahead of time.
import {createAirframeMotion,flightOf} from "./airframe-motion-logic.mjs";
import {HITS,LAYER_KEYS,LAYERS,aroundLevels,createLimit,flightEvents,flightMix,idleOutside,leapt,readFlight,roadHits,sourceOf,speechLevel} from "./flight-sounds-logic.mjs";
import {FLIGHT_LOOP_NAMES,FLIGHT_SHOT_NAMES} from "./flight-tones-logic.mjs";
import {wayTo} from "./mix-logic.mjs";

const AHEAD=.3;       // seconds of real time for which hits are laid on the clock; the state has to come more often than that
const AT_ONCE=.1;     // seconds between two changes of the loops
const LATER=.05;      // seconds by which a creak is laid ahead, so that it does not depend on when the picture came
const TOO_LATE=.15;   // seconds: what should have been heard longer ago is left out, after a picture that took long
const CALM=Object.freeze({speed:0});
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
  let a={},b={},known=false,readAt=0,mixedAt=-1,laid=null,backwards=false,calm=false,enough=createLimit();
  // The same wings and struts as those of the picture, for the trim that creaks with them. The picture may not be there, or show less motion.
  const body=createAirframeMotion(),flight={};
  const mix={levels:{},rates:{},bed:NaN},idle={},hits=[],ways=new Map();
  const play=(sound,strength,delay,wheel)=>{
    const hit=HITS[sound];if(!(strength>0))return;
    for(const part of wheel&&hit.main||hit.parts)if(!(calm&&part[0]==="creak"))strike(part,strength,delay+part[3],{from:wheel===0?"nose":hit.from,side:hit.side||0});
  };
  /** Lays what the wheels will meet in the next moment on the clock, each once. */
  function road(f,hurry){
    const v=f.ground*hurry,to=f.rolled+v*AHEAD;
    if(laid===null||backwards!==f.backwards){backwards=f.backwards;laid=f.rolled;}
    if(!f.down||!v||to<=laid)return;
    for(const {at,sound,strength,wheel} of roadHits(f,laid,to,hurry,hits)){const delay=(at-f.rolled)/v;if(delay>-TOO_LATE&&enough(now()+delay))play(sound,strength,Math.max(0,delay),wheel);}
    laid=to;
  }
  /** The trim creaks when wings and struts really move, which airframe-motion-logic.mjs says: never while it is parked. */
  function trim(s,hurry,wind,quiet){
    const t=now(),{events}=body.update(flightOf(s,flight),t,wind,{hurry});
    if(!quiet)for(const {kind,size,at} of events)if(kind==="creak")play("creak",size,Math.max(0,at+LATER-t));
  }
  function forget(){known=false;laid=null;enough=createLimit();body.jumped();}
  return {
    mix,
    get around(){return aroundLevels(b);},
    get bed(){return mix.bed;},
    /** While somebody speaks, the factor for the background. */
    get depth(){return speechLevel(mix.bed);},
    setCalm(value){calm=!!value;},
    /**
     * Reads the state. ear: 0 flight deck, 1 outside, 2 cabin; at: where outside; hurry: speed of time, still: it stands still; wind: {speed: kt};
     * quiet: only the loops, no single sounds.
     * True when the loops have to change now.
     */
    read(s,{weather,ear,at,open,moving,hurry=1,still=false,wind=CALM,quiet=false,force=false}){
      [a,b]=[b,a];readFlight(s,weather,b,still);const t=now();
      if(known&&leapt(a,b,t-readAt,hurry))forget();
      readAt=t;if(!b.still)trim(s,hurry,wind,quiet||!known);
      if(!known||quiet)laid=null;
      else if(!b.still){flightEvents(a,b,(sound,strength)=>play(sound,strength,0));road(b,hurry);} // what is laid already is not laid again after a pause
      const touch=known&&a.down!==b.down;known=true; // wheels are heard and gone at once
      if(!force&&!touch&&t-mixedAt<AT_ONCE&&t>=mixedAt)return false;
      mixedAt=t;ways.clear();
      const way=name=>{let v=ways.get(name);if(v===undefined)ways.set(name,v=wayTo(name,at,open,moving).gain);return v;};
      flightMix(b,ear,ear===1?{ways:way,idle:idleOutside(s.engines,way,idle)}:{},mix);
      return true;
    },
    /** After a pause or a jump nothing of what lies between is heard. */
    forget
  };
}
