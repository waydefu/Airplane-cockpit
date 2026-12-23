// SPDX-License-Identifier: GPL-2.0-only
// The sounds of the moving aircraft as numbers: made from noise and tones, no recording and no download. Plain arrays, no Web
// Audio, so node can measure them. Every loop is a circle: noise, tones and slow changes come round exactly once or a whole
// number of times, and each filter has gone round before it is written down. All spectra are our own choice (示意).
// Low sounds have a partner between 300 and 1,000 Hz, because the loudspeaker of a phone plays nothing below.
import {random} from "./audio-texture.mjs";

export const RATE=24000;     // Hz
export const LOUDNESS=-20;   // LUFS of every loop at gain 1, so that levels can be calculated
const LEAD=6000;             // samples that a filter runs before the circle begins
const PIECE=32768;           // samples between two pauses
const TURN=2*Math.PI;

// ---- tools ----
/** One second-order filter (R. Bristow-Johnson, Audio EQ Cookbook) round the circle, in place. */
function filter(data,type,frequency,q=.707){
  const w=TURN*frequency/RATE,cos=Math.cos(w),alpha=Math.sin(w)/2/q,a0=1+alpha;
  const [b0,b1,b2]={low:[(1-cos)/2,1-cos,(1-cos)/2],high:[(1+cos)/2,-1-cos,(1+cos)/2],band:[alpha,0,-alpha]}[type].map(v=>v/a0);
  return run(data,b0,b1,b2,-2*cos/a0,(1-alpha)/a0);
}
function run(data,b0,b1,b2,a1,a2){
  const n=data.length;let x1=0,x2=0,y1=0,y2=0;
  for(let i=-LEAD;i<n;i++){
    const x=i<0?data[(i%n+n)%n]:data[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
    x2=x1;x1=x;y2=y1;y1=y;if(i>=0)data[i]=y;
  }
  return data;
}
/** Mean square as the ear weighs it (ITU-R BS.1770), for this rate. */
export function* loudnessSteps(data){
  const shelf=Math.tan(Math.PI*1681.97/RATE),high=10**(4/20),q=.7072,band=high**.4997,a=1+shelf/q+shelf*shelf,copy=Float32Array.from(data);
  run(copy,(high+band*shelf/q+shelf*shelf)/a,2*(shelf*shelf-high)/a,(high-band*shelf/q+shelf*shelf)/a,2*(shelf*shelf-1)/a,(1-shelf/q+shelf*shelf)/a);
  yield;
  const k=Math.tan(Math.PI*38.135/RATE),b=1+k/.5003+k*k;
  run(copy,1,-2,1,2*(k*k-1)/b,(1-k/.5003+k*k)/b);
  yield;
  let sum=0;for(const v of copy)sum+=v*v;
  return -.691+10*Math.log10(sum/copy.length+1e-20);
}
function noise(length,rnd){const d=new Float32Array(length);for(let i=0;i<length;i++)d[i]=2*rnd()-1;return d;}
/** Noise through a list of [type, frequency, q], times `level`, added to `out`. */
function* hiss(out,rnd,level,...filters){
  const d=noise(out.length,rnd);yield;
  for(const f of filters){filter(d,...f);yield;}
  let sum=0;for(const v of d)sum+=v*v;
  const scale=level/Math.sqrt(sum/d.length); // `level` is what is left after the filters
  for(let i=0;i<d.length;i++)out[i]+=d[i]*scale;
  yield;
}
/** A slow curve that comes round: sums of whole turns between `from` and `to` Hz, about -1 to 1, as many samples as asked. */
function wave(length,rnd,from,to,parts=9){
  const seconds=length/RATE,tones=Array.from({length:parts},()=>[Math.max(1,Math.round((from+(to-from)*rnd())*seconds)),TURN*rnd()]);
  const every=48,points=Math.ceil(length/every)+1,table=new Float32Array(points);
  for(let i=0;i<points;i++)for(const [turns,phase] of tones)table[i]+=Math.sin(TURN*turns*i*every/length+phase);
  const scale=1/Math.sqrt(parts*2);
  return i=>{const p=i/every,k=Math.floor(p),f=p-k;return (table[k]*(1-f)+table[Math.min(points-1,k+1)]*f)*scale;};
}
/** Louder and quieter by `decibels` along a curve. */
function shake(out,curve,decibels){const k=decibels*Math.LN10/20*1.5;for(let i=0;i<out.length;i++)out[i]*=Math.exp(k*curve(i));}
/** Multiples of one shaft that wander together. partials: [multiple, level]. */
function* shaft(out,rnd,hertz,wander,partials){
  const seconds=out.length/RATE,turns=Math.round(hertz*seconds),drift=wave(out.length,rnd,.3,2.5);
  const phases=partials.map(()=>TURN*rnd()),swells=[];
  for(let k=0;k<partials.length;k++){swells.push(wave(out.length,rnd,.4,3,4));if(k%4===3)yield;}
  const strength=wander*hertz*TURN/RATE;let ahead=0;
  // The wandering part of the angle has to come round as well: its mean is taken away.
  let mean=0;for(let i=0;i<out.length;i++){mean+=drift(i);if(i%PIECE===PIECE-1)yield;}
  mean/=out.length;yield;
  const angle=new Float32Array(out.length);
  for(let i=0;i<out.length;i++){angle[i]=ahead;ahead+=strength*(drift(i)-mean);if(i%PIECE===PIECE-1)yield;}
  yield;
  for(const [k,[multiple,level]] of partials.entries()){
    const swell=swells[k],phase=phases[k];
    for(let i=0;i<out.length;i++){
      out[i]+=level*(1+.35*swell(i))*Math.sin(multiple*(TURN*(turns*i%out.length)/out.length+angle[i])+phase);
      if(i%PIECE===PIECE-1)yield;
    }
    yield;
  }
}

// ---- loops: the machine and the air, without an end ----
/** At which N1 and speeds a loop plays with its own pitch: see the rates in flight-sounds-logic.mjs. */
const LOOP=Object.freeze({
  // Jet and core: a deep broad roar that is never quite even. At rate 1: N1 76 percent.
  roar:{seconds:7.9,*make(out,rnd){
    yield* hiss(out,rnd,1,["low",330,.6],["high",45]);yield* hiss(out,rnd,.62,["band",560,.6]);yield* hiss(out,rnd,.24,["high",800],["low",2300,.5]);
    shake(out,wave(out.length,rnd,.4,5),1.3);}},
  // The shaft of the fan: its multiples from the third on are what a phone can play. At rate 1: 48.9 Hz, N1 76 percent.
  hum:{seconds:7.1,*make(out,rnd){
    yield* shaft(out,rnd,48.9,.003,[[1,.5],[2,.55],[3,.5],[4,.42],[5,.4],[6,.36],[7,.26],[8,.28],[9,.18],[10,.16],[12,.12],[15,.07]]);}},
  // Buzz-saw: the blades pass the air near the speed of sound, no two alike, so all multiples of the shaft are heard. Rate 1: 54 Hz.
  buzz:{seconds:6.3,*make(out,rnd){
    yield* shaft(out,rnd,54,.002,Array.from({length:22},(_,k)=>[k+3,(.25+.75*rnd())*(k<4?.5:1)/(1+k/14)]));}},
  // Air along the skin: falls gently from low to high, and is steady.
  rush:{seconds:7.3,*make(out,rnd){
    yield* hiss(out,rnd,.8,["low",260,.5],["high",60]);yield* hiss(out,rnd,.8,["band",620,.45]);yield* hiss(out,rnd,.62,["high",900,.5],["low",3600,.5]);
    shake(out,wave(out.length,rnd,.2,1.6),.5);}},
  // Tyres on the grain of the pavement.
  tread:{seconds:6.7,*make(out,rnd){
    yield* hiss(out,rnd,1,["band",170,.7],["high",70]);yield* hiss(out,rnd,.6,["band",470,.8]);
    shake(out,wave(out.length,rnd,7,19),1.4);shake(out,wave(out.length,rnd,.5,3),1);}},
  // Unevenness, felt through the struts more than heard: slow lumps of a deep rumble, and loose trim that goes with it.
  rumble:{seconds:7.7,*make(out,rnd){
    yield* hiss(out,rnd,1,["low",95,.8],["high",34]);yield* hiss(out,rnd,.3,["band",340,1.1]);
    shake(out,wave(out.length,rnd,2,9),2.6);}},
  // Water between tyre and runway, and rain that streams along the glass.
  water:{seconds:5.9,*make(out,rnd){
    yield* hiss(out,rnd,1,["high",650],["low",3800,.6]);yield* hiss(out,rnd,.35,["band",420,.8]);shake(out,wave(out.length,rnd,3,14),1.1);}},
  // The open gear and its doors in the wind.
  gearRush:{seconds:6.1,*make(out,rnd){
    yield* hiss(out,rnd,1,["band",230,.6],["high",60]);yield* hiss(out,rnd,.55,["band",640,.8]);
    shake(out,wave(out.length,rnd,2,7),1.7);}},
  // Torn-off air behind spoilers and flaps beats on the structure: slow uneven blows.
  buffet:{seconds:7.5,*make(out,rnd){
    yield* hiss(out,rnd,1,["low",120,.8],["high",24]);yield* hiss(out,rnd,.32,["band",390,.9]);
    shake(out,wave(out.length,rnd,3,8,7),4);}},
  // Fan air thrown forward by the open reverser: harsher than the jet.
  reverse:{seconds:6.9,*make(out,rnd){
    yield* hiss(out,rnd,.7,["low",260,.6],["high",45]);yield* hiss(out,rnd,1,["band",680,.6]);yield* hiss(out,rnd,.42,["high",1000],["low",2600,.5]);
    shake(out,wave(out.length,rnd,11,34),2);shake(out,wave(out.length,rnd,.6,4),1);}},
  // Carbon brakes just before the stop: a moan. At rate 1: 185 Hz.
  moan:{seconds:4.3,*make(out,rnd){
    yield* shaft(out,rnd,185,.008,[[1,1],[2,.6],[3,.42],[4,.16],[6,.1]]);yield* hiss(out,rnd,.12,["band",420,1.2]);shake(out,wave(out.length,rnd,5,13),2.4);}},
  // A narrow tone of the nose gear in the wind, measured on the ground under landing aircraft at 1,710 Hz (AIAA 2024-3398).
  gearTone:{seconds:3.7,*make(out,rnd){yield* hiss(out,rnd,1,["band",1710,28],["band",1710,12]);}}
});

// ---- single sounds: they begin and end ----
/** A struck body: tones [Hz, level, seconds until it has fallen to a third]. */
function strike(out,at,tones,rnd,attack=.0015){
  const from=Math.round(at*RATE);
  for(const [hertz,level,fall] of tones){
    const phase=.6*rnd(),n=Math.min(out.length-from,Math.round(fall*7*RATE));
    for(let i=0;i<n;i++){const t=i/RATE;out[from+i]+=level*Math.min(1,t/attack)*Math.exp(-t/fall)*Math.sin(TURN*hertz*t+phase);}
  }
}
/** Noise that rises and falls: [seconds up, seconds down to a third]. */
function* burst(out,rnd,level,[up,fall],at,...filters){
  const d=new Float32Array(out.length);yield* hiss(d,rnd,level,...filters);
  const from=Math.round(at*RATE);
  for(let i=from;i<out.length;i++){const t=(i-from)/RATE;out[i]+=d[i]*Math.min(1,t/up)*Math.exp(-Math.max(0,t-up)/fall);}
  yield;
}
const SHOT=Object.freeze({
  // A tyre rolls over a joint: a soft double blow and the floor that answers.
  joint:{seconds:.36,*make(out,rnd){strike(out,0,[[62,1,.05],[118,.5,.035],[340,.28,.016],[610,.12,.01]],rnd,.004);yield* burst(out,rnd,.18,[.004,.03],0,["band",420,.8]);}},
  // A strut at its stop, a gear door: heavy, short, metal around it.
  knock:{seconds:.5,*make(out,rnd){strike(out,0,[[84,1,.06],[151,.55,.04],[330,.4,.03],[725,.2,.018]],rnd,.002);yield* burst(out,rnd,.2,[.002,.025],0,["band",700,.7]);}},
  // What a blow leaves for the loudspeaker of a phone: floor and panels, without the deep part. It goes together with one of the others.
  thump:{seconds:.4,*make(out,rnd){strike(out,0,[[318,1,.055],[447,.8,.045],[596,.6,.036],[871,.42,.026],[1240,.26,.018]],rnd,.004);yield* burst(out,rnd,.42,[.004,.05],0,["band",640,.6]);}},
  // The hook of a lock snaps in.
  lock:{seconds:.42,*make(out,rnd){strike(out,0,[[112,.8,.045],[405,.6,.03],[980,.36,.02],[1630,.2,.012]],rnd,.001);
    strike(out,.045,[[150,.5,.03],[720,.3,.02],[1310,.16,.012]],rnd,.001);yield* burst(out,rnd,.14,[.001,.012],0,["high",900],["low",4200]);}},
  // The wheels take the weight.
  impact:{seconds:.9,*make(out,rnd){strike(out,0,[[43,1,.11],[71,.8,.08],[118,.5,.05],[290,.3,.03],[520,.18,.02]],rnd,.006);
    yield* burst(out,rnd,.32,[.006,.07],0,["low",420,.6],["high",50]);}},
  // Loose trim, bins and seats answer.
  rattle:{seconds:.85,*make(out,rnd){
    for(let k=0,t=.02;t<.7;k++,t+=.022+.05*rnd())strike(out,t,[[380+260*rnd(),.55*Math.exp(-t/.25),.007],[1150+900*rnd(),.4*Math.exp(-t/.22),.004]],rnd,.0007);
    yield* burst(out,rnd,.05,[.02,.2],0,["band",900,.7]);}},
  // Panels rub on each other: stick and slip, a row of tiny jerks that gets faster, heard through the panel.
  creak:{seconds:.42,*make(out,rnd){
    for(let t=.01,k=0;t<.33;k++,t+=.0145-.006*t/.33+.002*rnd())strike(out,t,[[430,.8*Math.sin(Math.PI*t/.34),.006],[1040,.5*Math.sin(Math.PI*t/.34),.004],[1710,.2,.002]],rnd,.0006);
    yield;}},
  // Standing tyres are dragged up to the speed of the runway; the rubber smokes.
  screech:{seconds:.55,*make(out,rnd){
    yield* burst(out,rnd,1,[.012,.09],0,["band",1250,2.2]);yield* burst(out,rnd,.55,[.008,.06],0,["band",2500,1.4]);yield* burst(out,rnd,.4,[.01,.12],0,["band",420,.8]);}},
  // The same on a wet runway: no screech, water is thrown out.
  splash:{seconds:.95,*make(out,rnd){yield* burst(out,rnd,1,[.02,.22],0,["high",500],["low",3600,.6]);yield* burst(out,rnd,.5,[.01,.09],0,["band",240,.7]);}}
});
export const FLIGHT_SOUNDS=Object.freeze({...LOOP,...SHOT});
export const FLIGHT_LOOP_NAMES=Object.freeze(Object.keys(LOOP)),FLIGHT_SHOT_NAMES=Object.freeze(Object.keys(SHOT));

/** Pauses often, so that the caller can spread the work. Returns {data, loopStart, loopEnd}: a loop at LOUDNESS, a single sound with its peak at 1. */
export function* flightSoundSteps(name){
  const {seconds,make}=FLIGHT_SOUNDS[name],shot=name in SHOT,out=new Float32Array(Math.round(seconds*RATE));
  yield* make(out,random([...name].reduce((h,c)=>h*31+c.charCodeAt(0)|0,11)));
  let scale;
  if(shot){
    const end=Math.round(.03*RATE);for(let i=0;i<end;i++)out[out.length-1-i]*=i/end;
    let peak=0;for(const v of out)peak=Math.max(peak,Math.abs(v));scale=1/peak;
  }else scale=10**((LOUDNESS-(yield* loudnessSteps(out)))/20);
  yield;
  for(let i=0;i<out.length;i++)out[i]*=scale;
  return {data:out,loopStart:0,loopEnd:shot?0:out.length/RATE};
}
