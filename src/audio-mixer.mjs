// SPDX-License-Identifier: GPL-2.0-only
// Builds the mix of mix-logic.mjs from Web Audio nodes:
//   loop ─ way (lowpass, level, side) ─ scene (inside or outside) ─ background (steps back for speech) ─ tone ─ volume of its bus ─ master ─ limiter ─ speaker
//   switches, chimes, warnings ─────────────────────────────────────────────────────────────────── volume of the cockpit ┘
//   speech ─────────────────────────────────────────────────────────────────────────────────────── its own volume ┘
// Going in or out, or to another view outside, begins a new scene: what was heard fades with all its ways as they were, and what is heard now comes over it.
import {AT_CUTOFF,CEILING,CROSSING,FIRST_EAR,FIRST_HEAD,LIMITER,SOURCES,TONE,arrivalPlan,ceiling,duckPlan,leavingPlan,levelAt,makeUp,wayTo} from "./mix-logic.mjs";

export const BUSES=Object.freeze(["master","cockpit","ambient","atc","chatter"]);
const LOWERED=["cockpit","ambient"]; // the buses whose loops step back while somebody speaks

/** Between `input` and the speaker: nothing gets louder than the ceiling, and nothing quiet is changed. */
function limiter(ctx,input,output){
  if(!ctx.createDynamicsCompressor||!ctx.createWaveShaper){input.connect(output);return;}
  const press=ctx.createDynamicsCompressor(),level=ctx.createGain(),shape=ctx.createWaveShaper(),steps=4096,curve=new Float32Array(steps+1);
  for(const [name,value] of Object.entries(LIMITER))press[name].value=value;
  // A curve spans the inputs from -1 to 1, so what comes in is made smaller by `range` and the curve makes up for it.
  for(let i=0;i<=steps;i++)curve[i]=ceiling((2*i/steps-1)*CEILING.range);
  level.gain.value=1/(makeUp()*CEILING.range);shape.curve=curve;
  input.connect(press);press.connect(level);level.connect(shape);shape.connect(output);
}
/** Lays TONE behind a node and returns the last filter. */
const toned=(ctx,from)=>TONE.reduce((node,[kind,hz,Q,db])=>{
  const f=ctx.createBiquadFilter();f.type=kind;f.frequency.value=hz;f.gain.value=db;if(Q)f.Q.value=Q;node.connect(f);return f;
},from);
/** Lays a list of [time, level] on a gain, from now on. */
function lay(param,plan,now){
  param.cancelScheduledValues(0);
  if(!plan.length)param.setValueAtTime(1,now);
  plan.forEach(([t,level],i)=>i?param.linearRampToValueAtTime(level,t):param.setValueAtTime(level,t));
}
/** gainFor(bus): what each bus starts with. */
export function createMixer(ctx,gainFor){
  const buses={},background={};
  let plan=[],until=0,low=1; // speech: what the background does, how long and how far
  let outside=false,ear=FIRST_EAR,head=FIRST_HEAD,opening=0,takes=0; // takes: seconds of the change that arrive() ends
  for(const bus of BUSES){buses[bus]=ctx.createGain();buses[bus].gain.value=gainFor(bus);}
  for(const bus of BUSES)if(bus!=="master")buses[bus].connect(buses.master);
  for(const bus of LOWERED){background[bus]=ctx.createGain();toned(ctx,background[bus]).connect(buses[bus]);}
  limiter(ctx,buses.master,ctx.destination);
  const target=(param,value,constant)=>param.setTargetAtTime(value,ctx.currentTime,constant);
  const wayNow=name=>wayTo(name,outside?ear:null,opening,head);
  /** level: 0 is silent until arrive(). loud, laid: see arrivalPlan(). */
  function begin(level){
    const made={ways:{},out:{},loud:-Infinity,laid:[{since:ctx.currentTime,plan:[[0,level]]}]};
    for(const bus of LOWERED){made.out[bus]=ctx.createGain();made.out[bus].gain.value=level;made.out[bus].connect(background[bus]);}
    return made;
  }
  function follow(made,plan){
    const now=ctx.currentTime;made.laid.push({since:now,plan});
    for(const bus of LOWERED)lay(made.out[bus].gain,plan,now);
  }
  let scene=begin(1),gone=[]; // gone: those that fade or have just faded
  function wayOf(name,bus){
    const {ways,out}=scene;
    if(ways[name])return ways[name].input;
    const {gain,cutoff,pan}=wayNow(name),input=ctx.createBiquadFilter(),level=ctx.createGain(),side=ctx.createStereoPanner?.();
    input.type="lowpass";input.Q.value=AT_CUTOFF;input.frequency.value=cutoff;level.gain.value=gain;input.connect(level);
    if(side){side.pan.value=pan;level.connect(side);side.connect(out[bus]);}else level.connect(out[bus]);
    ways[name]={input,level,side};return input;
  }
  function moveWays(seconds){
    const constant=seconds/3;
    for(const [name,way] of Object.entries(scene.ways)){
      const {gain,cutoff,pan}=wayNow(name);
      target(way.input.frequency,cutoff,constant);target(way.level.gain,gain,constant);if(way.side)target(way.side.pan,pan,constant);
    }
  }
  function speak(level){
    const now=ctx.currentTime;low=level;plan=duckPlan(plan,now,until,low);
    for(const bus of LOWERED)lay(background[bus].gain,plan,now);
  }
  return {
    buses,
    /** The node that a loop with this source (or none) and bus goes to. alert: a warning, which never steps back. */
    out:(from,bus,alert)=>alert?buses[bus]:from in SOURCES?wayOf(from,bus):scene.out[bus],
    /** The way of such a source at the present place, or null without one. */
    way:from=>from in SOURCES?wayNow(from):null,
    /** Where the ear is, [x, y, z, and the point looked at], and how far something is open, see openness(). */
    stand(isOutside,place,open){outside=isOutside;if(outside)ear=place;else head=place;opening=open;},
    /** The same while the listener moves: all ways follow within so many seconds. */
    listen(place,open,seconds){
      const was=outside?ear:head,still=place.every((v,i)=>Math.abs(v-was[i])<.02);
      if(still&&open===opening)return;
      this.stand(outside,place,open);moveWays(seconds);
    },
    /**
     * Goes to another scene, see stand(). loud: how loud the old one is now at its full level, LUFS. Loops that go on are started again
     * after this, unheard until arrive() tells how loud they are. Returns the seconds in which the old ones fade.
     */
    cross(isOutside,place,open,loud){
      const now=ctx.currentTime,old=scene;takes=isOutside&&outside?CROSSING.view:CROSSING.seconds;
      gone=gone.filter(one=>{if(one.over>now-1)return true;for(const bus of LOWERED)one.out[bus].disconnect();return false;});
      old.loud=loud;old.over=now+takes;gone.push(old);
      follow(old,leavingPlan(now,levelAt(old.laid.at(-1).plan,now),takes));
      this.stand(isOutside,place,open);scene=begin(0);
      return takes;
    },
    arrive(loud){follow(scene,arrivalPlan(ctx.currentTime,loud,gone,takes));},
    setVolume(bus){target(buses[bus].gain,gainFor(bus),.03);},
    /** Somebody speaks for so many seconds from now; 0: no longer. The background steps back to `level` and returns by itself. */
    speech(seconds,level){until=ctx.currentTime+seconds;speak(level);},
    get speaking(){return ctx.currentTime<until-.05;},
    /** The background has become louder while somebody speaks. */
    deepen(level){if(level<low*.9)speak(level);}
  };
}
