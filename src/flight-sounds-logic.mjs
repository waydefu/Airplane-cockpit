// SPDX-License-Identifier: GPL-2.0-only
// What the moving aircraft sounds like, from the stand to the gate: how loud each layer is, how high, and which single sounds
// come when. Pure functions of what the aircraft really does; nothing selected gets in here. audio.mjs plays the result.
//
// The way of a level: a law gives the level in dB(A) as it would be at the place of the ear; all layers together give the
// loudness of the background, which is compressed for a loudspeaker; the layers share it as they do in reality.
// At idle and below nothing here adds anything: the sound of the parked aircraft is that of audio-items.mjs, unchanged.
//
// Published: cabin levels of two A321 (Ozcan, Nemlioglu 2006), 74 dB(A) as the mean of whole flights in the flight deck of one
// A320 (Lower, Bagshaw 1996), rolling noise 34 dB for ten times the speed on dry and 26 on wet roads (TRL LR601), wind noise with
// the fifth power of the speed (Corcos, Liepmann, NACA TM 1420, abstract), the tone of the nose gear (AIAA 2024-3398), joints of at
// most 6.1 m (FAA AC 150/5320-6G). The rest, above all how the total is shared between the layers, is fitted to that and 示意.
import {REPORTED,airAt,indicated,KNOT} from "./air-logic.mjs";
import {STRUT_TRAVEL} from "./airframe-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {thrustShare} from "./engine-power-logic.mjs";
import {IDLE_N1,IDLE_N2} from "./engine-logic.mjs";
import {spoilersOut} from "./flight-controls-logic.mjs";
import {DUCK} from "./mix-logic.mjs";

const clamp=(v,low=0,high=1)=>Math.min(high,Math.max(low,v));
/** 0 below a, 1 above b, without a corner between. */
export const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const power=db=>10**(db/10),decibels=p=>10*Math.log10(p),tens=(k,ratio)=>ratio>0?k*Math.log10(ratio):-Infinity;

// ---- what the aircraft does ----
const WET=Object.freeze({rain:1,fog:.25}); // how much water lies on the pavement, 示意
/**
 * Reads the real movement out of the state. weather: that of the page. What a state does not have yet counts as standing still.
 * A landing has to give: motion.height, verticalSpeed, airspeed, groundSpeed, gear, brakes, pitchRate, u and v along the runway,
 * airframe.compression, wheelSpeed and reverser, and the spoilers.
 */
export function readFlight(s,weather="clear",out={}){
  const m=s.motion||{},parts=s.airframe||{},still=[0,0,0];
  out.n1=[0,1].map(i=>s.engines[i].ff>0||s.engines[i].phase==="idle"?s.engines[i].n1:0); // only a burning engine has a jet
  out.reverser=[...parts.reverser||[0,0]];
  out.height=m.height||0;out.down=out.height<STRUT_TRAVEL[1]; // the tyres stay on the ground until the struts are out, and touch it before they give way
  out.ias=indicated(m.airspeed||0,airAt(m.plan?.weather||REPORTED,out.height))/KNOT;
  out.ground=Math.abs(m.groundSpeed||0);out.sink=Math.max(0,-(m.verticalSpeed||0));
  out.noseSink=out.down?Math.max(0,-(m.pitchRate||0))*WHEELBASE:out.sink;
  out.gear=m.gear??1;out.brakes=m.brakes||0;
  out.strut=[...parts.compression||(out.down?[1,1,1]:still)];out.wheel=(parts.wheelSpeed||still).map(Math.abs);
  out.steer=out.down?Math.abs(m.noseWheel||0):0;
  out.flaps=s.flaps||0;out.spoilers=spoilersOut(s);
  out.wet=WET[weather]||0;out.rain=weather==="rain"?1:0;
  // Where it is, in metres that only grow while it rolls: along the runway on it, else along the way there.
  out.runway=Math.abs(m.v??1e4)<=RUNWAY.width/2&&(m.u??-1)>=0&&m.u<=RUNWAY.length;
  out.place=(out.runway?m.u:m.way)||0;out.backwards=m.phase==="pushback";
  out.over=m.phase==="ended"; // the demonstration is over and the picture stands still
  return out;
}

// ---- where the ear is ----
const REFERENCE=1.6; // the level that the sources of mix-logic.mjs have at their reference distance, where the numbers for outside belong
export const EARS=Object.freeze({inside:0,outside:1,cabin:2});
/**
 * real: dB(A) of the parked aircraft with both engines at idle; ours: what that is here in LUFS, as measured in the browser; slope: how much of a
 * real step is kept; top: never louder than this, LUFS. Outside both depend on the place, see idleOutside().
 */
const EAR=Object.freeze([
  {real:62,ours:-22,slope:.45,top:-15.5},
  {real:85,ours:-18,slope:.45,top:-10.5},
  {real:64,ours:-22,slope:.38,top:-15.5}
]);

// ---- layers ----
const V_ROLL=72; // m/s, about the speed at lift-off
const IDLE_SHARE=thrustShare(IDLE_N1);
/** Level of one engine: jet, core and fan. Steps only above idle, so that the approved sound of the idling engine stays. */
const engineLevel=(n1,reverser)=>52+tens(14,Math.max(1,thrustShare(n1)/IDLE_SHARE))+6*reverser;
const engine=share=>(f,i)=>{
  const n1=f.n1[i],over=n1>IDLE_N1?power(engineLevel(n1,f.reverser[i]))-power(52):0;
  return over>0?decibels(over*share(n1,f.reverser[i])/2):-Infinity; // two engines make the level together
};
const buzzing=n1=>smooth(n1,70,88); // the tips of the blades come near the speed of sound
const doorsOpen=gear=>smooth(gear*(1-gear),0,.06);
const shaftRate=n1=>Math.max(.05,n1/76);
/**
 * level(f, i): dB(A) on the flight deck; ear: dB more [there, outside at about 25 m, in the cabin over the wing]; rate(f, i): pitch;
 * from: the source of mix-logic.mjs, [inside, outside]; only: the ears that hear it at all; follow: seconds in which it follows, .3 if left out.
 */
export const LAYERS=Object.freeze({
  roar:{sample:"roar",engines:true,ear:[0,33,10],from:["engine","jet"],level:engine((n,r)=>.78*(1-.75*r)),rate:(f,i)=>clamp((200+12*f.n1[i])/1112,.3,1.2)},
  hum:{sample:"hum",engines:true,ear:[0,24,9],from:["engine","engine"],level:engine(()=>.2),rate:(f,i)=>shaftRate(f.n1[i])},
  buzz:{sample:"buzz",engines:true,ear:[-3,38,4],from:["engine","engine"],level:engine(n=>.12*buzzing(n)),rate:(f,i)=>Math.max(.05,f.n1[i]/84)},
  reverse:{sample:"reverse",engines:true,ear:[0,34,10],from:["engine","engine"],level:engine((n,r)=>.75*r),rate:(f,i)=>clamp(.7+.004*f.n1[i],.7,1.1)},
  rush:{sample:"rush",ear:[0,8,-1.5],level:f=>73+tens(50,f.ias/250)+decibels(smooth(f.ias,15,45)),rate:f=>clamp(.8+.0009*f.ias,.8,1.15)},
  tread:{sample:"tread",ear:[0,24,13],from:["","gear"],follow:.1,level:f=>f.down?66+tens(34.4,f.ground/V_ROLL):-Infinity,rate:f=>.5+.55*clamp(f.ground/V_ROLL)},
  rumble:{sample:"rumble",ear:[0,8,4],from:["","gear"],follow:.1,level:f=>f.down?54+tens(10,f.ground/8)+decibels(smooth(f.ground,.1,3)):-Infinity,
    rate:f=>.7+.6*clamp(f.ground/V_ROLL)},
  water:{sample:"water",ear:[0,26,10],from:["","gear"],follow:.1,level:f=>f.down&&f.wet?67.5+tens(25.9,f.ground/V_ROLL)+decibels(f.wet):-Infinity,rate:f=>.6+.5*clamp(f.ground/V_ROLL)},
  // The nose wheels are pushed sideways in a turn; on a wet taxiway they slide quietly.
  scrub:{sample:"tread",ear:[0,14,-6],from:["","nose"],level:f=>54+tens(20,f.steer/.6)+tens(10,Math.min(f.ground,6)/4)-9*f.wet,rate:()=>1.75},
  // Gear and doors in the wind. While it moves the doors stand open, whatever the legs do.
  gear:{sample:"gearRush",ear:[0,20,8],from:["","gear"],level:f=>f.down?-Infinity:66+tens(60,f.ias/140)+tens(20,Math.max(f.gear,doorsOpen(f.gear)))+4*doorsOpen(f.gear),rate:f=>clamp(.75+.0018*f.ias,.8,1.15)},
  flapBuffet:{sample:"buffet",ear:[0,20,8],from:["","wing"],level:f=>f.ias>40?60+tens(10,f.flaps/10)+tens(60,f.ias/140):-Infinity,rate:()=>1.25},
  spoilerBuffet:{sample:"buffet",ear:[0,18,8],from:["","wing"],follow:.15,level:f=>f.ias>25?66+tens(20,f.spoilers)+tens(60,f.ias/130):-Infinity,rate:()=>.9},
  // The nose wheels still turn when they come to rest under the floor.
  spin:{sample:"rumble",ear:[0,-99,-14],only:[1,0,1],level:f=>f.down?-Infinity:58+tens(20,f.wheel[0]/70)+decibels(smooth(1-f.gear,.4,.95)),rate:f=>clamp(.3+f.wheel[0]/60,.3,1.6)},
  moan:{sample:"moan",ear:[-3,20,2],from:["","gear"],level:f=>f.down?57+tens(20,f.brakes)-5*f.wet+decibels(smooth(f.ground,.05,.5)*(1-smooth(f.ground,1.6,3.4))):-Infinity,
    rate:f=>.8+.14*Math.min(3.4,f.ground)},
  glass:{sample:"water",ear:[0,-99,-7],only:[1,0,1],level:f=>f.rain&&f.ias>20?decibels(power(50+tens(15,1+f.ias/40))-power(52.6)):-Infinity,rate:f=>clamp(1.1+.001*f.ias,1,1.5)},
  tone:{sample:"gearTone",ear:[0,70,0],only:[0,1,0],from:["","nose"],level:f=>f.down?-Infinity:6+tens(126,f.ias*KNOT/70)+tens(20,f.gear),rate:()=>1}
});
const UNLIKE=1.006; // the two engines never turn at quite the same speed; the slow beat is heard in reality too
const LAYER_ROWS=Object.entries(LAYERS).flatMap(([name,layer])=>(layer.engines?[0,1]:[-1]).map(i=>({key:name+(i<0?"":i+1),i,layer,from:[0,1].map(out=>layer.from?.[out]?layer.from[out]+(i<0?"":i+1):"")})));
export const LAYER_KEYS=Object.freeze(LAYER_ROWS.map(({key})=>key));
/** Name of the source of mix-logic.mjs for a layer, "" for what is everywhere. */
export const sourceOf=(key,ear)=>LAYER_ROWS.find(row=>row.key===key).from[ear===EARS.outside?1:0];
/** Levels in dB(A) of all layers at this ear, before any distance, by key. */
export function realLevels(f,ear=0,out={}){
  for(const {key,i,layer} of LAYER_ROWS)out[key]=layer.only?.[ear]===0?-Infinity:layer.level(f,i)+layer.ear[ear];
  return out;
}
/** dB(A) with the background of the aircraft at idle, for comparison with what was measured in real ones. */
export const realTotal=(f,ear=0)=>decibels(power(EAR[ear].real)+Object.values(realLevels(f,ear)).reduce((sum,l)=>sum+power(l),0));

/**
 * Loudness in LUFS of a background that is `rise` dB louder in reality than one of `ours`. It never passes `top`, and
 * comes to it without a corner; what is there already gets louder by one more dB at most.
 */
export function compressed(rise,ours,slope,top){
  const room=Math.max(1,top-ours),wanted=slope*Math.max(0,rise);
  return ours+wanted/(1+(wanted/room)**4)**.25;
}
// Loudness of the approved loops outside at a way of 1, LUFS: noise from the nozzle, tones from the inlet; wind and apron. Measured.
const NOZZLE=-20.25,INLET=-31.75,OUTDOORS=-25;
/** How loud the aircraft outside is without any layer of this module: {ours: LUFS here, real: the same place in reality, as power}. */
export function idleOutside(engines,ways,out={}){
  let ours=power(OUTDOORS),real=power(50);
  for(const i of [0,1]){
    const jet=ways("jet"+(i+1)),inlet=ways("engine"+(i+1)),turning=clamp(engines[i].n2/IDLE_N2)**3.2;
    ours+=turning*(power(NOZZLE)*jet*jet+power(INLET)*inlet*inlet);
    real+=turning*power(EAR[1].real)/4*(jet*jet+inlet*inlet)/REFERENCE**2;
  }
  out.ours=decibels(ours);out.real=real;return out;
}
/**
 * The mix at one ear. ways(source): how loud that source arrives there; idle: outside, what idleOutside() says.
 * Returns {bed: LUFS of the whole background, levels: {key: gain of a loop of -20 LUFS, before its way}, rates}.
 */
export function flightMix(f,ear=0,{ways=()=>REFERENCE,idle=null}={},out={levels:{},rates:{}}){
  const {slope,top}=EAR[ear],levels=out.levels,rates=out.rates,ours=idle?idle.ours:EAR[ear].ours,base=idle?idle.real:power(EAR[ear].real);let sum=0;
  const wayOf=from=>ear===EARS.outside&&from[1]?ways(from[1]):0; // 0: not from anywhere, it is as loud as it is
  for(const {key,i,layer,from} of LAYER_ROWS){
    const way=(wayOf(from)||REFERENCE)/REFERENCE,p=layer.only?.[ear]===0?0:power(layer.level(f,i)+layer.ear[ear])*way*way;
    levels[key]=p>0?p:0;rates[key]=p>0?layer.rate(f,i)*(i===1?UNLIKE:1):rates[key]||1;sum+=levels[key];
  }
  const bed=compressed(decibels(1+sum/base),ours,slope,top),fresh=power(bed)-power(ours);
  for(const {key,from} of LAYER_ROWS){
    const way=wayOf(from)||1,share=sum>0?levels[key]/sum:0;
    const gain=Math.sqrt(Math.max(0,fresh)*share)*10/Math.max(1e-3,way); // 10: the loops have -20 LUFS
    levels[key]=gain*way<5e-4?0:gain*(f.over?.5:1);
  }
  out.bed=bed;return out;
}
/** The same for a moment of the wind: {speed, mean: kt; gust: 0–1}, as the wind of the page says it. At the mean speed it is 1. */
export const windLevels=wind=>wind?.mean>0?{wind:clamp((wind.speed/wind.mean)**1.25,.5,2.2),gust:clamp((wind.speed/wind.mean)**1.25*(1+.5*(wind.gust||0)),.5,2.6)}:{wind:1,gust:1};
/** How much of the sounds of the apron and of the weather is left: both stay behind on the ground, and the wind of the speed covers the rest. */
export function aroundLevels(f){
  const away=1-smooth(f.height,20,300);
  return {apron:away*(1-.9*smooth(f.ground,4,30)),wind:away*(1-smooth(f.ias,35,90)),gust:away*(1-smooth(f.ias,35,90)),rain:1};
}

// ---- single sounds: counted by metres, or by a value that passes a mark, never by a clock ----
export const WHEELBASE=12.64; // m, Airbus, Aircraft Characteristics
const SLAB=6.1,LAMP=30;       // m: the largest slab allowed, real ones at Songshan are not known; centre line lights of runway 10
const CRACKS=23;              // m between places where a crack may be, 示意: the runway is mostly asphalt, without regular joints
const MOST_A_SECOND=5,FARTHEST=1000; // m at once; more is a jump
/** The same number always gives the same share, 0 to 1. */
export function chance(n,seed=0){
  let x=Math.imul(n^seed*7919,0x9E3779B1);x^=x>>>15;x=Math.imul(x,0x85EBCA6B);x^=x>>>13;x=Math.imul(x,0xC2B2AE35);
  return ((x^x>>>16)>>>0)/4294967296;
}
/** Every n-th hit that is left when `rate` would come in a second. */
const thinned=rate=>Math.max(1,Math.ceil(rate/MOST_A_SECOND-1e-9));
/**
 * What the wheels roll over between two places of the aircraft: a list of {at: metres, sound, strength 0–1.4, wheel: 0 nose, 1 main}.
 * hurry: how much faster than life time goes; then some are left out, but never others are put in.
 */
export function roadHits(f,from,to,hurry=1,out=[]){
  out.length=0;
  if(!f.down||!(to>from)||to-from>FARTHEST)return out;
  const lead=f.backwards?-WHEELBASE:WHEELBASE,v=f.ground,joint=clamp(v/8,.05,1.6)**.6*(1-smooth(v,17,27));
  const row=(size,shift,each)=>{for(let k=Math.floor((from+shift)/size)+1;k*size-shift<=to;k++)each(k,k*size-shift);};
  const add=(at,sound,strength,wheel)=>{if(strength>.02)out.push({at,sound,strength,wheel});};
  if(!f.runway){
    const every=thinned(2*v/SLAB*hurry);
    for(const wheel of [0,1])row(SLAB,wheel?0:lead,(k,at)=>{if(k%every===0)add(at,"joint",joint*(.7+.6*chance(k,1)),wheel);});
  }else{
    const crack=.45+.55*smooth(v,5,60),every=thinned((2*.4/CRACKS+.5/LAMP)*v*hurry);
    for(const wheel of [0,1])row(CRACKS,wheel?0:lead,(k,at)=>{const c=chance(k,2);if(c<.4&&k%every===0)add(at+c*30,"joint",crack*(.5+2*c)*smooth(v,.2,4),wheel);});
    row(LAMP,lead,(k,at)=>{if(chance(k,3)<.5&&k%every===0)add(at,"lamp",(.5+chance(k,4))*smooth(v,3,15),0);});
  }
  // The panels of the cabin give way to the struts, on concrete more than on the runway.
  row(25,0,(k,at)=>{if(chance(k,5)<.35&&k%thinned(v/25*hurry*2)===0)add(at,"creak",(.4+.8*chance(k,6))*smooth(v,1,6),1);});
  return out.sort((a,b)=>a.at-b.at);
}
const LOCKS=[[.06,.94,0],[.04,.96,1],[.02,.98,2]]; // of the gear: passed while going up, while coming down, which leg; order 示意
/** Level of a touchdown for a sink rate in m/s: 0 at 0, 1 at 3 m/s; 1 m/s is 6 dB below that. */
export const impactOf=sink=>sink>0?Math.min(1.25,(sink/3)**.63):0;
/** Calls emit(sound, strength) for what happened between two readings. */
export function flightEvents(a,b,emit){
  const up=(key,mark,from=a[key],to=b[key])=>from<mark&&to>=mark,falls=(key,mark)=>a[key]>mark&&b[key]<=mark;
  // wheels and runway
  const main=f=>Math.max(f.strut[1],f.strut[2]);
  if(!a.down&&b.down){
    const hard=impactOf(a.sink);
    emit("touchMain",hard);
    if(b.ground>20)emit(b.wet>.5?"splash":"screech",clamp(1-.6*b.wet)*smooth(b.ground-a.wheel[1],10,60)*(.6+.4*hard));
  }
  if(b.down&&main(a)>.01&&a.strut[0]<=.01&&b.strut[0]>.01)emit("touchNose",impactOf(Math.max(a.noseSink,b.noseSink)));
  if(a.down&&!b.down&&b.ias>60){emit("strutOut",1);emit("strutOut2",.8);}
  // gear: unlocked, three locks, doors shut
  if(a.gear===1&&b.gear<1&&!b.down)emit("unlock",1);
  if(a.gear===0&&b.gear>0)emit("unlock",.9);
  for(const [high,low,leg] of LOCKS)if(falls("gear",high)||up("gear",low))emit("lock"+leg,1);
  if(a.gear>0&&b.gear===0||a.gear<1&&b.gear===1)emit("doors",1);
  // on the ground: the tractor pulls, the aircraft comes to rest on its brakes
  if(b.down&&a.ground===0&&b.ground>0&&b.backwards)emit("jerk",1);
  if(b.down&&a.ground>0&&b.ground===0)emit("settle",a.backwards?.8:clamp(.35+b.brakes*.6));
}

/**
 * What a single sound is made of: parts [sample, peak [flight deck, outside, cabin] in dB of full scale, rate, seconds later], where it
 * comes from outside, and its side, left negative. 示意. -99: not heard there.
 * "thump" is what a phone can play of a blow: without it engines and wind covered joints, locks and the touchdown completely.
 */
export const HITS=Object.freeze({
  joint:{parts:[["joint",[-17,-36,-28],1.15,0],["thump",[-12.5,-99,-24],1.1,.002]],main:[["joint",[-27,-32,-18],.92,0],["thump",[-18,-99,-13.5],.9,.002]],from:"gear"},
  lamp:{parts:[["joint",[-25,-99,-36],1.7,0],["thump",[-15,-99,-28],1.35,.001]]},
  creak:{parts:[["creak",[-36,-99,-24],1,0]]},
  touchMain:{parts:[["impact",[-8,-12,-5.5],1,0],["thump",[-5,-99,-5],.85,.004],["thump",[-5.5,-99,-5.5],.97,.024],["rattle",[-12,-99,-10],1,.03],["creak",[-34,-99,-24],.9,.35],["creak",[-99,-99,-27],1.1,.62]],from:"gear"},
  touchNose:{parts:[["impact",[-10,-20,-19],1.3,0],["thump",[-5,-99,-15],1,.003],["thump",[-6,-99,-16],1.12,.02],["rattle",[-12,-99,-20],1.1,.025]],from:"nose"},
  screech:{parts:[["screech",[-34,-12,-24],1,0]],from:"gear"},
  splash:{parts:[["splash",[-30,-14,-22],1,0]],from:"gear"},
  strutOut:{parts:[["knock",[-24,-30,-18],.85,.1],["thump",[-15,-99,-9.5],.8,.102]],from:"gear",side:-.25},
  strutOut2:{parts:[["knock",[-25,-31,-18],.9,.19],["thump",[-16,-99,-9.5],.84,.192]],from:"gear",side:.25},
  unlock:{parts:[["knock",[-19,-28,-17],1.1,0],["thump",[-6,-99,-7],1.1,.002],["lock",[-25,-34,-23],1,.12]],from:"gear"},
  lock0:{parts:[["lock",[-11,-30,-22],1,0],["thump",[-7,-99,-18],1.2,.001]],from:"nose"},
  lock1:{parts:[["lock",[-20,-30,-13],.86,0],["thump",[-15,-99,-9],1,.001]],from:"gear",side:-.3},
  lock2:{parts:[["lock",[-20,-30,-13],.9,0],["thump",[-15,-99,-9],1.05,.001]],from:"gear",side:.3},
  doors:{parts:[["knock",[-19,-30,-18],.95,0],["thump",[-6,-99,-7],.9,.002]],from:"gear"},
  jerk:{parts:[["knock",[-20,-30,-26],.8,0]],from:"nose"},
  settle:{parts:[["knock",[-27,-38,-29],.7,0],["creak",[-41,-99,-29],.85,.3]],from:"nose"}
});

// ---- while somebody speaks ----
const UNDER_SPEECH=-28,DEEPEST=.1; // LUFS of the background then, 7 dB below a voice; the smallest factor
/** The factor for the background while somebody speaks: half for the parked aircraft, as it always was, and less when it is louder. */
export const speechLevel=bed=>clamp(10**((UNDER_SPEECH-bed)/20),DEEPEST,DUCK.level);
