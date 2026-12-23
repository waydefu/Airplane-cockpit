// SPDX-License-Identifier: GPL-2.0-only
// Builds the mix of mix-logic.mjs from Web Audio nodes:
//   loop ─ way (lowpass, level, side) ─ background (steps back for speech) ─ volume of its bus ─ master ─ limiter ─ speaker
//   switches, chimes, warnings ──────────────────────────────────────────── volume of the cockpit ┘
//   speech ──────────────────────────────────────────────────────────────── its own volume ┘
import {CEILING,LIMITER,SOURCES,ceiling,duckPlan,makeUp,wayTo} from "./mix-logic.mjs";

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
/** gainFor(bus): what each bus starts with. */
export function createMixer(ctx,gainFor){
  const buses={},background={},ways={};
  let plan=[],ear=null,opening=0; // ear: where outside, null inside
  for(const bus of BUSES){buses[bus]=ctx.createGain();buses[bus].gain.value=gainFor(bus);}
  for(const bus of BUSES)if(bus!=="master")buses[bus].connect(buses.master);
  for(const bus of LOWERED){background[bus]=ctx.createGain();background[bus].connect(buses[bus]);}
  limiter(ctx,buses.master,ctx.destination);
  const target=(param,value,seconds)=>param.setTargetAtTime(value,ctx.currentTime,seconds/3);
  function wayOf(name,bus){
    if(ways[name])return ways[name].input;
    const {gain,cutoff,pan}=wayTo(name,ear,opening),input=ctx.createBiquadFilter(),level=ctx.createGain(),side=ctx.createStereoPanner?.();
    input.type="lowpass";input.Q.value=-3;input.frequency.value=cutoff;level.gain.value=gain;input.connect(level); // -3 dB: no bump at the cutoff
    if(side){side.pan.value=pan;level.connect(side);side.connect(background[bus]);}else level.connect(background[bus]);
    ways[name]={input,level,side};return input;
  }
  function moveWays(seconds){
    for(const [name,way] of Object.entries(ways)){
      const {gain,cutoff,pan}=wayTo(name,ear,opening);
      target(way.input.frequency,cutoff,seconds);target(way.level.gain,gain,seconds);if(way.side)target(way.side.pan,pan,seconds);
    }
  }
  return {
    buses,
    /** The node that a loop with this source (or none) and bus goes to. alert: a warning, which never steps back. */
    out:(from,bus,alert)=>alert?buses[bus]:from in SOURCES?wayOf(from,bus):background[bus],
    /** place: null inside, or [x, y, z, and the point looked at] outside; open: how far something is open, see openness(). */
    listen(place,open,seconds){
      const still=ear===place||ear&&place&&place.every((v,i)=>Math.abs(v-ear[i])<.02);
      if(still&&open===opening)return;
      ear=place;opening=open;moveWays(seconds);
    },
    setVolume(bus){target(buses[bus].gain,gainFor(bus),.09);},
    /** Somebody speaks for so many seconds from now; 0: no longer. The background steps back and returns by itself. */
    speech(seconds){
      const now=ctx.currentTime;plan=duckPlan(plan,now,now+seconds);
      for(const bus of LOWERED){
        const param=background[bus].gain;param.cancelScheduledValues(0);
        if(!plan.length){param.setValueAtTime(1,now);continue;}
        plan.forEach(([t,level],i)=>i?param.linearRampToValueAtTime(level,t):param.setValueAtTime(level,t));
      }
    }
  };
}
