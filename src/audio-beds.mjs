// SPDX-License-Identifier: GPL-2.0-only
// Sounds made in the browser from noise and tones, without a recording. Each is rendered once, off the main thread.
// Everything that feeds a bed (noise, pulses, slow changes) repeats exactly once per loop, so the loop has no seam.
import {random} from "./audio-texture.mjs";

const RATE=24000,LEAD=.4; // Hz; seconds for the filters to settle
// LEAP-1A: N1 100 % = 3856 rpm, N2 100 % = 16645 rpm (EASA type certificate data sheet E.110), 18 fan blades. Idle: 20.1 % and 70.2 %.
export const LEAP=Object.freeze({n1Hz:3856/60,n2Hz:16645/60,blades:18,idleN1:20.1,idleN2:70.2});
export const FAN_IDLE_HZ=LEAP.blades*LEAP.n1Hz*LEAP.idleN1/100;  // blades passing one point: 232.5 Hz
export const SHAFT_IDLE_HZ=LEAP.n2Hz*LEAP.idleN2/100;            // turns of the core shaft: 194.7 Hz

/** seconds: loop length. shot: played once. tones [multiple of base, level] and noise bands [level, ...filters]. */
export const BEDS=Object.freeze({
  // Which multiples are heard (1, 2, 3, 4, 6), and that the second is not weaker than the first, is read from the CFM56 starter
  // and idle recordings; the base is that of the LEAP-1A.
  shaft:{seconds:9.3,base:SHAFT_IDLE_HZ,wander:.005,partials:[[1,.15],[2,.17],[3,.08],[4,.12],[6,.07]],blur:2.2,q:14},
  fan:{seconds:8.3,base:FAN_IDLE_HZ,wander:.006,partials:[[1,.26],[2,.15],[3,.08]],blur:2.2,q:16},
  startAir:{seconds:7.7},burner:{seconds:6.7},airflow:{seconds:12.7},
  gpu:{seconds:6},rain:{seconds:9.1,channels:2},apuMotor:{seconds:5.3},
  slide:{seconds:.2,shot:true}
});

/** White noise as long as the loop, so that it repeats with it. */
function whiteNoise(ctx,length,seed){
  const buffer=ctx.createBuffer(1,length,RATE),d=buffer.getChannelData(0),rnd=random(seed);
  for(let i=0;i<length;i++)d[i]=2*rnd()-1;
  return buffer;
}
/** rest(): awaited between pieces of work on the main thread, so that the caller can spread them. */
export async function renderBed(name,Offline,rest=async()=>{}){
  const spec=BEDS[name],length=Math.round(spec.seconds*RATE),lead=spec.shot?0:Math.round(LEAD*RATE),channels=spec.channels||1;
  const ctx=new Offline(channels,lead+length,RATE),merger=channels>1?ctx.createChannelMerger(channels):null;merger?.connect(ctx.destination);
  const play=buffer=>{const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.start();return s;};
  const chain=(from,to,level,...filters)=>{
    let node=from;
    for(const [type,frequency,Q=.7,gain=0] of filters){
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=Q;f.gain.value=gain;node.connect(f);node=f;
    }
    const g=ctx.createGain();g.gain.value=level;node.connect(g);g.connect(to);return g;
  };
  // Slow change with a whole number of cycles per loop.
  const sway=(param,cycles,depth)=>{
    const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=cycles/spec.seconds;g.gain.value=depth;o.connect(g);g.connect(param);o.start();
  };
  for(let ch=0;ch<channels;ch++){
    if(ch)await rest();
    const out=ctx.createGain();if(merger)out.connect(merger,0,ch);else out.connect(ctx.destination);
    const seed=[...name].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7)+ch*977,noise=()=>play(whiteNoise(ctx,length,seed));
    if(spec.partials){
      // A machine tone is never quite still: all multiples of one shaft wander together, and turbulence blurs each into a narrow band.
      const base=Math.round(spec.base*spec.seconds)/spec.seconds,white=noise();
      spec.partials.forEach(([multiple,level],i)=>{
        const o=ctx.createOscillator(),f=base*multiple;o.frequency.value=f;
        sway(o.frequency,3,f*spec.wander);sway(o.frequency,11,f*spec.wander*.5);sway(o.frequency,29,f*spec.wander*.3);o.start();
        const g=chain(o,out,level);sway(g.gain,2+i,level*.22);sway(g.gain,7+3*i,level*.18);
        chain(white,out,level*spec.blur*Math.sqrt(spec.q/multiple),["bandpass",f,spec.q],["bandpass",f,spec.q/3]);
      });
    }else if(name==="startAir"){          // air rushing through the starter: a broad hiss, and a low floor so that the shaft does not stand out more than in the recording
      const white=noise(),g=chain(white,out,.55,["bandpass",1150,.8],["lowpass",3000]);sway(g.gain,3,.05);sway(g.gain,8,.04);
      chain(white,out,.5,["bandpass",420,1.2]);
      chain(white,out,.8,["lowpass",230],["highpass",35]);
    }else if(name==="burner"){            // light-off: a deep, uneven roar
      const white=noise(),g=chain(white,out,1.5,["lowpass",330,.6],["highpass",60]);sway(g.gain,5,.3);sway(g.gain,13,.25);sway(g.gain,23,.18);
      chain(white,out,.35,["bandpass",700,.7]);
    }else if(name==="airflow"){           // air from the outlets
      const white=noise(),g=chain(white,out,.55,["highpass",260,.5],["lowpass",1250,.4],["lowpass",4200,.5]);sway(g.gain,2,.03);sway(g.gain,5,.025);
    }else if(name==="gpu"){
      // Diesel with six cylinders at 2000 rpm: 100 power strokes a second, not all alike, and the radiator fan.
      const strokes=ctx.createBuffer(1,length,RATE),d=strokes.getChannelData(0),rnd=random(seed),cylinder=[1,.82,.94,.76,1.04,.88],each=RATE/100;
      for(let k=0;k<length/each;k++){
        if(k%100===99)await rest();
        const size=cylinder[k%6]*(.9+.2*rnd()),at=Math.round(k*each+rnd()*8);
        for(let i=0;i<150;i++)d[(at+i)%length]+=size*Math.exp(-i/22)*(1-.5*rnd());
      }
      const hits=play(strokes);await rest();
      chain(hits,out,1.25,["highpass",35],["lowpass",240,.8]);chain(hits,out,.85,["bandpass",310,1.6]);chain(hits,out,.5,["bandpass",780,1.4]);
      const white=noise(),g=chain(white,out,.32,["bandpass",650,.7]);sway(g.gain,4,.05);chain(white,out,.85,["lowpass",130],["highpass",40]);
    }else if(name==="rain"){
      // Water on glass and skin: a soft bed, and drops of many sizes; big drops are rarer and deeper.
      const white=noise();await rest();
      const g=chain(white,out,.32,["highpass",260,.5],["lowpass",1100,.4],["lowpass",4200,.5]);sway(g.gain,2,.03);
      for(const [perSecond,frequency,Q,level] of [[210,2100,1.6,1.6],[80,1050,2,2.3],[26,470,2.4,3.7]]){
        const drops=ctx.createBuffer(1,length,RATE),d=drops.getChannelData(0),rnd=random(seed+perSecond);
        for(let i=0;i<length;i+=1+Math.floor(-Math.log(1-rnd())*RATE/perSecond))d[i]=(rnd()<.5?-1:1)*(.15+.9*rnd()**3);
        chain(play(drops),out,level,["bandpass",frequency,Q]);
      }
    }else if(name==="apuMotor"){          // electric starter motor: gear whine, at rate 1 for full speed
      const f=Math.round(620*spec.seconds)/spec.seconds;
      for(const [multiple,level,type] of [[1,.35,"triangle"],[2,.12,"sine"],[.25,.2,"triangle"]]){
        const o=ctx.createOscillator();o.type=type;o.frequency.value=Math.round(f*multiple*spec.seconds)/spec.seconds;sway(o.frequency,17,f*multiple*.003);o.start();
        const g=chain(o,out,level);sway(g.gain,31,level*.2);
      }
      chain(noise(),out,.35,["bandpass",900,1]);
    }else if(name==="slide"){             // a lever moving in its track
      const g=chain(noise(),out,0,["bandpass",1500,.9],["highpass",500]);
      g.gain.setValueAtTime(0,0);g.gain.linearRampToValueAtTime(.5,.03);g.gain.linearRampToValueAtTime(.3,.13);g.gain.linearRampToValueAtTime(0,.2);
    }
  }
  await rest();
  const all=await ctx.startRendering(),buffer=ctx.createBuffer(channels,length,RATE);
  for(let ch=0;ch<channels;ch++)buffer.getChannelData(ch).set(all.getChannelData(ch).subarray(lead,lead+length));
  return {buffer,loopStart:0,loopEnd:length/RATE};
}
