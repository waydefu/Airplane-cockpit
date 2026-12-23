#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// The air conditioning in the flight deck, made from nothing but numbers: no recording is read here.
//
//   node scripts/synth-aircond.mjs OUT.f32      one loop with PAD samples more on each side, mono, 32-bit float
//
// Three noises sound together: the fan and the pack below the floor, the air in the ducts, the air at the outlets. Each is
// a sum of sine waves with a whole number of cycles in the loop and a random phase, so the loop has no seam at all. The
// slow swell of each has whole cycles too. The levels were set by measurement, so that the flight deck keeps the sound it
// had: within 2 dB in each third octave from 50 Hz to 8 kHz, and the same loudness within 0.2 LU. There is no fan whistle,
// because there was none.
import fs from "node:fs";
import {fileURLToPath} from "node:url";

export const RATE=22050,PERIOD=75000,PAD=3307;
const LOWEST=66,HIGHEST=8000; // Hz: nothing below what a small loudspeaker can play, nothing above what the encoder keeps
/** Power per hertz in dB at a frequency, and the swells [cycles per loop, depth]. */
export const SOURCES=Object.freeze([
  {name:"fan and pack",seed:3,power:f=>-39.3-15*Math.log10(1+(1.61*(f/36-36/f))**2),swell:[[2,.08],[5,.06],[9,.05]]},
  {name:"ducts",seed:11,power:f=>-45.6-16.4*Math.log10(1+(f/114.5)**2),swell:[[3,.04],[7,.035]]},
  {name:"outlets",seed:29,power:f=>-91.4-7*Math.log10(1+(f/1212)**2),swell:[[4,.02],[11,.02]]}
]);

function random(seed){ // Mulberry32
  let a=seed>>>0;
  return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
}
/** Exactly one period of the loop. */
export function synthesise(){
  const loop=new Float64Array(PERIOD),part=new Float64Array(PERIOD),turn=2*Math.PI/PERIOD;
  for(const {seed,power,swell} of SOURCES){
    const next=random(seed);part.fill(0);
    for(let k=1;k*RATE/PERIOD<HIGHEST;k++){
      const f=k*RATE/PERIOD,phase=2*Math.PI*next(),edge=1/(1+(LOWEST/f)**8)*Math.min(1,(HIGHEST-f)/400);
      const level=power(f)+10*Math.log10(edge*RATE/PERIOD);
      if(level<-130)continue;
      // One sine wave, each sample from the two before it.
      const size=Math.SQRT2*10**(level/20),twice=2*Math.cos(turn*k);
      let before=size*Math.cos(phase-turn*k),now=size*Math.cos(phase);
      for(let i=0;i<PERIOD;i++){part[i]+=now;const after=twice*now-before;before=now;now=after;}
    }
    for(let i=0;i<PERIOD;i++)loop[i]+=part[i]*swell.reduce((g,[cycles,depth],n)=>g+depth*Math.sin(turn*cycles*i+n*2.1+seed),1);
  }
  return loop;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const loop=synthesise(),out=new Float32Array(PERIOD+2*PAD);
  for(let i=0;i<out.length;i++)out[i]=loop[(i-PAD+PERIOD)%PERIOD];
  fs.writeFileSync(process.argv[2],out);
}
