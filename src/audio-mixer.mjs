// SPDX-License-Identifier: GPL-2.0-only
// Builds the mix of mix-logic.mjs from Web Audio nodes:
//   loop ─ way (lowpass, level, side) ─ scene (inside or outside) ─ background (steps back for speech) ─ volume of its bus ─ master ─ limiter ─ speaker
//   switches, chimes, warnings ─────────────────────────────────────────────────────────────────── volume of the cockpit ┘
//   speech ─────────────────────────────────────────────────────────────────────────────────────── its own volume ┘
// Going in or out begins a new scene: what was heard fades with all its ways as they were, and what is heard now comes over it.
import {CEILING,CROSSING,FIRST_EAR,FIRST_HEAD,LIMITER,SOURCES,arrivalPlan,calmly,ceiling,duckPlan,leavingPlan,levelAt,makeUp,wayTo} from "./mix-logic.mjs";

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
  let outside=false,ear=FIRST_EAR,head=FIRST_HEAD,opening=0,gently=0,calm=0; // gently: time constant for levels until `calm`
  for(const bus of BUSES){buses[bus]=ctx.createGain();buses[bus].gain.value=gainFor(bus);}
  for(const bus of BUSES)if(bus!=="master")buses[bus].connect(buses.master);
  for(const bus of LOWERED){background[bus]=ctx.createGain();background[bus].connect(buses[bus]);}
  limiter(ctx,buses.master,ctx.destination);
  const target=(param,value,constant)=>param.setTargetAtTime(value,ctx.currentTime,constant);
  const wayNow=name=>wayTo(name,outside?ear:null,opening,head);
  function begin(){
    const made={ways:{},out:{},plan:[]};
    for(const bus of LOWERED){made.out[bus]=ctx.createGain();made.out[bus].connect(background[bus]);}
    return made;
  }
  let scene=begin(),gone=null; // gone: the one that fades or has faded
  function wayOf(name,bus){
    const {ways,out}=scene;
    if(ways[name])return ways[name].input;
    const {gain,cutoff,pan}=wayNow(name),input=ctx.createBiquadFilter(),level=ctx.createGain(),side=ctx.createStereoPanner?.();
    input.type="lowpass";input.Q.value=-3;input.frequency.value=cutoff;level.gain.value=gain;input.connect(level); // -3 dB: no bump at the cutoff
    if(side){side.pan.value=pan;level.connect(side);side.connect(out[bus]);}else level.connect(out[bus]);
    ways[name]={input,level,side};return input;
  }
  function moveWays(seconds){
    const constant=seconds/3,level=ctx.currentTime<calm?Math.max(constant,gently):constant;
    for(const [name,way] of Object.entries(scene.ways)){
      const {gain,cutoff,pan}=wayNow(name);
      target(way.input.frequency,cutoff,constant);target(way.level.gain,gain,level);if(way.side)target(way.side.pan,pan,constant);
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
    /**
     * place: where the ear is, [x, y, z, and the point looked at], outside or inside, whichever holds now; open: how far something is
     * open, see openness(). louder(): how many dB louder it will be, for a jump to another view.
     */
    listen(place,open,seconds,louder){
      const was=outside?ear:head,still=place.every((v,i)=>Math.abs(v-was[i])<.02);
      if(still&&open===opening)return;
      if(outside)ear=place;else head=place;opening=open;
      if(louder){gently=calmly(louder(),seconds/3);calm=ctx.currentTime+gently*4;}
      moveWays(seconds);
    },
    /** Goes in or out. Loops that go on are started again after this; then arrive() tells how many dB louder they are than those before. Returns the seconds in which those fade. */
    cross(isOutside,place,open){
      const now=ctx.currentTime,old=scene,plan=leavingPlan(now,levelAt(old.plan,now));
      if(gone&&gone.over<now)for(const bus of LOWERED)gone.out[bus].disconnect();
      gone=Object.assign(old,{over:now+CROSSING.seconds});
      for(const bus of LOWERED)lay(old.out[bus].gain,plan,now);
      outside=isOutside;if(outside)ear=place;else head=place;opening=open;calm=0;scene=begin();
      return CROSSING.seconds;
    },
    arrive(rise){
      const now=ctx.currentTime;scene.plan=arrivalPlan(now,rise);
      for(const bus of LOWERED)lay(scene.out[bus].gain,scene.plan,now);
    },
    setVolume(bus){target(buses[bus].gain,gainFor(bus),.03);},
    /** Somebody speaks for so many seconds from now; 0: no longer. The background steps back to `level` and returns by itself. */
    speech(seconds,level){until=ctx.currentTime+seconds;speak(level);},
    get speaking(){return ctx.currentTime<until-.05;},
    /** The background has become louder while somebody speaks. */
    deepen(level){if(level<low*.9)speak(level);}
  };
}
