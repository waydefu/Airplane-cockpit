// SPDX-License-Identifier: GPL-2.0-only
// Sounds made in the browser from noise and tones, without a recording. Each is rendered once, off the main thread.
// Everything that feeds a bed (noise, pulses, slow changes) repeats exactly once per loop, so the loop has no seam.
import {random} from "./audio-texture.mjs";

const FULL_RATE=24000,LEAD=.4; // Hz; seconds for the filters to settle
// LEAP-1A: N1 100 % = 3856 rpm, N2 100 % = 16645 rpm (EASA type certificate data sheet E.110), 18 fan blades, fan 78 inches across. Idle: 20.1 % and 70.2 %.
export const LEAP=Object.freeze({n1Hz:3856/60,n2Hz:16645/60,blades:18,fanMetres:1.981,idleN1:20.1,idleN2:70.2});
export const FAN_IDLE_HZ=LEAP.blades*LEAP.n1Hz*LEAP.idleN1/100;  // blades passing one point: 232.5 Hz
export const SHAFT_IDLE_HZ=LEAP.n2Hz*LEAP.idleN2/100;            // turns of the core shaft: 194.7 Hz
/** The hydraulic pump at the gearbox: its tone is 1.90 times that of the core shaft (gear ratio of the same data sheet, nine pistons). */
export const PUMP_TONE=1.9;
export const WHINE_HZ=960;       // blades passing one point in the whine at rate 1: N1 83 %, about take-off power
export const BUZZ_HZ=50; // turns of the fan in the buzz-saw at rate 1: N1 77.8 %
export const DING_HZ=494,GROWL_HZ=160,CRANK_HZ=LEAP.n2Hz*.25; // at rate 1; audio-items.mjs says how they move

/**
 * seconds: loop length. shot: played once. air: smooth noise beside the tones, [lowpass Hz, level]. partials: tones [multiple of base, level] that wander by a share of their pitch and
 * swell by a share (sway) of their level, each with a narrow band of noise around it (blur, q). lows: noise as a sum of
 * rate: samples a second if it has no treble. grain: how much the noise is torn into gusts of a tenth of a second and less.
 * [lowpass Hz, level] above floor Hz, press: how hard its peaks are rounded off; fitted to the octaves of a spectrum.
 */
export const BEDS=Object.freeze({
  // The fan of a large bypass engine: a smooth stream of air, and in it one even tone, the passing of its blades; twice that is much weaker, more is next to nothing.
  // Never let it swell with each turn, nor its multiples stand out: that is a propeller (tests/audio-fan.test.mjs). How strong the air is: 示意.
  fan:{rate:16000,seconds:8.3,base:FAN_IDLE_HZ,wander:.004,sway:.1,partials:[[1,.07],[2,.014],[3,.0025]],blur:1.7,q:12,air:[[900,1]]},
  // The whistle of the fan under power: the passing of its blades and its multiples, the second the strongest. Measured in four references of the
  // user (REFERENCES, section 5): the second stands 13 to 23 dB over what is around it, the others 7 to 15. It begins above idle: down there its multiples would be a hum.
  whine:{rate:16000,seconds:5.1,base:WHINE_HZ,wander:.0012,sway:.34,partials:[[1,.2],[2,.42],[3,.17],[4,.12]],blur:.35,q:26},
  // The tail pipe from idle on (示意): thick air, most of it from 150 to 900 Hz, where the speaker of a phone still plays, torn into gusts.
  wash:{rate:16000,seconds:5.7,lows:[[180,.6],[450,1],[1100,1.5],[2600,.6]],floor:90,swell:.2,press:1.1,grain:.3},
  // Measured in two cabin recordings that fit the LEAP-1A, see REFERENCES: the core shaft and the pump, about equally strong,
  // and next to nothing else there. The three high ones are the whistle of an idling turbine; their pitch is from the sound of a simulator (示意). The multiples of the pump are stronger here than there, for the speaker of a phone (示意).
  shaft:{seconds:9.3,base:SHAFT_IDLE_HZ,wander:.0028,sway:.38,partials:[[1,.3],[PUMP_TONE,.3],[2*PUMP_TONE,.06],[3*PUMP_TONE,.06],[6.57,.05],[9.87,.11],[11.86,.045]],blur:.8,q:20},
  // The deep rush below the shaft, which rises during a start. The two recordings do not have it: it is here because it sounds better (示意).
  // It was a row of clear tones once; such tones side by side are a propeller, so now it is noise.
  deep:{rate:12000,seconds:10.7,lows:[[95,1.7],[240,1.2],[520,.35]],floor:36,swell:.1},
  // The low growl after light-off. Measured: the first two equally strong, the third 8 dB weaker; third and fourth raised for a phone (示意).
  growl:{seconds:8.9,base:GROWL_HZ,wander:.0035,sway:.14,partials:[[1,.25],[2,.25],[3,.18],[4,.11]],blur:1.2,q:12},
  crank:{rate:12000,seconds:6.1,base:CRANK_HZ,wander:.003,sway:.2,partials:[[1,.6],[2,.06]],blur:.5,q:12}, // the core shaft on the starter
  rumble:{seconds:11.3,lows:[[130,.2],[600,1.1],[4000,.02]],floor:45,swell:.05},             // an idling engine behind the cabin wall
  roar:{seconds:5.9,lows:[[80,1.3],[190,1.1],[520,1.1],[1500,2],[3500,1.1],[7000,.7]],floor:38,swell:.26,press:1.05,grain:.36}, // the jets above idle: deep and uneven, with much above 300 Hz for the speaker of a phone (示意)
  // What is felt more than heard: the push of the thrust, deep and smooth. Never the multiples of one turn of the fan: evenly spaced deep tones
  // are the sound of a propeller, and none of the references has them (tests/audio-fan.test.mjs).
  body:{rate:12000,seconds:6.7,lows:[[75,1.5],[170,1.3],[420,.8]],floor:32,swell:.16,press:1},
  buzz:{seconds:4.16,patterns:3}, // whole turns of the fan; the seam needs a length of 1920 samples times a whole number
  road:{seconds:12.1,lows:[[70,2.41],[250,.687],[900,.417],[2500,.036]],floor:35,swell:.12}, // the motorway beside Songshan, far away
  flapMotor:{seconds:4.7,base:560,wander:.0015,sway:.12,partials:[[1,.26],[2,.24],[3,.1],[4,.08],[6,.05],[8,.035]],blur:.5,q:16},
  startAir:{seconds:7.7},burner:{seconds:6.7},airflow:{seconds:12.7},
  gpu:{seconds:6},rain:{seconds:9.1,channels:2},apuMotor:{seconds:5.3},
  slide:{seconds:.2,shot:true},ding:{seconds:1.1,shot:true}
});

/** White noise as long as the loop, so that it repeats with it. */
function whiteNoise(ctx,length,seed,rate){
  const buffer=ctx.createBuffer(1,length,rate),d=buffer.getChannelData(0),rnd=random(seed);
  for(let i=0;i<length;i++)d[i]=2*rnd()-1;
  return buffer;
}
/** rest(): awaited between pieces of work on the main thread, so that the caller can spread them. */
export async function renderBed(name,Offline,rest=async()=>{}){
  const spec=BEDS[name],RATE=spec.rate||FULL_RATE,length=Math.round(spec.seconds*RATE),lead=spec.shot?0:Math.round(LEAD*RATE),channels=spec.channels||1;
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
    const seed=[...name].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7)+ch*977,noise=()=>play(whiteNoise(ctx,length,seed,RATE));
    if(spec.partials){
      // A machine tone is never quite still: all multiples of one shaft wander together, and turbulence blurs each into a narrow band.
      const white=noise(),swell=spec.sway??.2;
      spec.partials.forEach(([multiple,level],i)=>{
        const o=ctx.createOscillator(),f=Math.round(spec.base*multiple*spec.seconds)/spec.seconds;o.frequency.value=f;
        sway(o.frequency,3,f*spec.wander);sway(o.frequency,11,f*spec.wander*.5);sway(o.frequency,29,f*spec.wander*.3);o.start();
        const g=chain(o,out,level);for(const cycles of [2+i,5+2*i,11+3*i])sway(g.gain,cycles,level*swell*.82);
        chain(white,out,level*spec.blur*Math.sqrt(spec.q/multiple),["bandpass",f,spec.q],["bandpass",f,spec.q/3]);
      });
      for(const [frequency,level] of spec.air||[]){const g=chain(noise(),out,level,["lowpass",frequency,.5],["highpass",220,.5]);sway(g.gain,3,level*.04);sway(g.gain,7,level*.03);}
    }else if(spec.lows){
      const white=noise();let to=out;
      if(spec.press){                      // its peaks are rounded off, so that it can be loud without the limiter: louder, not harder
        const shape=ctx.createWaveShaper(),range=4,push=ctx.createGain(),steps=1024;push.gain.value=1/range;
        shape.curve=Float32Array.from({length:steps+1},(_,i)=>Math.tanh((2*i/steps-1)*range*spec.press)/spec.press);push.connect(shape);shape.connect(out);to=push;
      }
      if(spec.grain){                      // torn air, coarse and never regular: noise below 25 Hz moves the level
        const torn=ctx.createGain();torn.connect(to);to=torn;
        chain(play(whiteNoise(ctx,length,seed+1,RATE)),torn.gain,spec.grain*24,["lowpass",25],["highpass",4]);
      }
      spec.lows.forEach(([frequency,level],i)=>{const g=chain(white,to,level,["lowpass",frequency],["highpass",spec.floor]);sway(g.gain,2+i,level*spec.swell);sway(g.gain,5+2*i,level*spec.swell*.7);});
    }else if(name==="buzz"){              // the buzz-saw of the fan: a shock of each blade, none like the next, so every multiple of one turn sounds
      const turn=RATE/BUZZ_HZ,white=noise();
      for(let k=0;k<spec.patterns;k++){   // what the shocks look like changes slowly: three rows of blades that swell in turn, all at the same speed
        const row=ctx.createBuffer(1,turn,RATE),d=row.getChannelData(0),rnd=random(seed+k*7919);
        for(let b=0;b<LEAP.blades;b++){
          const at=(b+.7*(rnd()-.5))*turn/LEAP.blades,size=.25+1.5*rnd()**1.5; // a jump, then an even way back over a whole turn
          for(let i=0;i<turn;i++)d[i]+=size*(.5-((i-at+turn)%turn)/turn);
        }
        const s=play(row);for(const [cycles,depth] of [[2,.004],[7,.003],[13,.002]])sway(s.playbackRate,cycles,depth);
        const g=chain(s,out,.3,["highpass",240],["peaking",800,.7,6],["lowpass",2600]);sway(g.gain,1+k,.11);sway(g.gain,5+3*k,.08);
      }
      const g=chain(white,out,.1,["bandpass",900,.8]);sway(g.gain,3,.03); // torn air around it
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
      chain(hits,out,1.25,["highpass",35],["lowpass",240,.8]);chain(hits,out,.95,["bandpass",310,1.6]);chain(hits,out,.9,["bandpass",780,1.2]);
      const white=noise(),g=chain(white,out,.55,["bandpass",700,.6]);sway(g.gain,4,.05);chain(white,out,.6,["lowpass",130],["highpass",40]);
      // Steady tones of a real unit under load (REFERENCES); their levels are a guess.
      for(const [frequency,level] of [[267,.05],[533,.06],[900,.05],[3200,.02]]){
        const o=ctx.createOscillator();o.frequency.value=Math.round(frequency*spec.seconds)/spec.seconds;o.start();sway(chain(o,out,level).gain,5,level*.2);
      }
    }else if(name==="rain"){
      // Water on glass and skin: a quiet bed, and single crisp drops of many sizes; big drops are rarer and deeper. 示意, chosen by ear by the user.
      const white=noise();await rest();
      const g=chain(white,out,.105,["highpass",900,.5],["lowpass",5200,.4],["lowpass",9000,.5]);sway(g.gain,2,.03);
      for(const [perSecond,frequency,Q,level] of [[150,4300,1.2,1.45],[75,2700,1.6,2.45],[30,1600,2.1,3.4],[9,850,2.4,3.5]]){
        const drops=ctx.createBuffer(1,length,RATE),d=drops.getChannelData(0),rnd=random(seed+perSecond);
        for(let i=0;i<length;i+=1+Math.floor(-Math.log(1-rnd())*RATE/perSecond))d[i]=(rnd()<.5?-1:1)*Math.min(.62,.15+.9*rnd()**3); // the few biggest would stand out like knocks
        chain(play(drops),out,level,["bandpass",frequency,Q]);
      }
    }else if(name==="apuMotor"){          // electric starter motor: gear whine, at rate 1 for full speed
      const f=Math.round(620*spec.seconds)/spec.seconds;
      for(const [multiple,level,type] of [[1,.35,"triangle"],[2,.12,"sine"],[.25,.2,"triangle"]]){
        const o=ctx.createOscillator();o.type=type;o.frequency.value=Math.round(f*multiple*spec.seconds)/spec.seconds;sway(o.frequency,17,f*multiple*.003);o.start();
        const g=chain(o,out,level);sway(g.gain,31,level*.2);
      }
      chain(noise(),out,.35,["bandpass",900,1]);
    }else if(name==="ding"){              // cabin chime: a pure tone, held for a moment, then 38 dB a second quieter
      const o=ctx.createOscillator();o.frequency.value=DING_HZ;o.start();const g=chain(o,out,0).gain;
      g.setValueAtTime(0,0);g.linearRampToValueAtTime(.65,.006);g.setValueAtTime(.65,.12);g.exponentialRampToValueAtTime(.65*10**(-38*.94/20),1.06);g.linearRampToValueAtTime(0,1.1);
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
