// SPDX-License-Identifier: GPL-2.0-only
// How the sounds are mixed: the way from each machine to the ear, how far the background steps back while somebody speaks,
// and the limit at the end. Pure rules and numbers; audio-mixer.mjs turns them into Web Audio nodes.
// Positions are those of the aircraft (metres, +x aft, +y up, +z left). Every level and frequency is our own choice (示意).

export const decibels=db=>10**(db/20);
const clamp01=v=>Math.min(1,Math.max(0,Number(v)||0));

// ---- the end of the chain ----
/**
 * The browser's compressor. A knee of 0 leaves everything below the threshold exactly as it is. The threshold is as high as
 * the peaks of the speech files, so that a voice alone neither gets quieter nor takes a warning down with it.
 */
export const LIMITER=Object.freeze({threshold:-2,knee:0,ratio:12,attack:.003,release:.25}); // dB, dB, 1, seconds, seconds
/**
 * The gain that the compressor adds by itself: the Web Audio specification takes the gain of its curve for a signal at
 * full scale, inverts it and raises it to the power of 0.6. What follows must take it away again.
 */
export const makeUp=({threshold,ratio}=LIMITER)=>decibels(-threshold*(1-1/ratio))**.6;
/** The compressor needs milliseconds to act. What is still too high then is rounded off: straight up to `from`, never above `to`. */
export const CEILING=Object.freeze({from:.75,to:.95,range:4}); // range: the largest input, 12 dB above full scale
export function ceiling(x){
  const {from,to}=CEILING,size=Math.abs(x);
  return size<=from?x:Math.sign(x)*(from+(to-from)*Math.tanh((size-from)/(to-from)));
}

// ---- the tone of the background ----
/**
 * What makes all loops fuller: [kind, Hz, Q, dB] of the browser's own filters. Switches, chimes, warnings and voices go past it (what is
 * heard from the apron through an open door does not). Chosen by
 * the maintainer by ear, 2026-12-24. weigh() counts it in, so whoever changes it changes the loudness of every place too.
 */
export const TONE=Object.freeze([["lowshelf",130,0,5],["peaking",190,.8,2]]);

// ---- the background while somebody speaks ----
// Switches, chimes and warnings go past this: they are never lowered. Only what is heard from the apron through an open door is.
export const DUCK=Object.freeze({level:.5,least:.14,down:.15,hold:.8,up:1.6}); // -6 dB, and -17.1 at most, beside an engine with take-off thrust; the rest in seconds
const RETURN=8; // straight pieces of the way back, which is even in dB: from far down it is no more sudden than from near
/** Loudness of the speech files on both ears at full volume, LUFS; how far the background is kept below a voice, dB. */
export const VOICE=-15.4,UNDER_SPEECH=-10.5;
/** The factor for the background while somebody speaks: half where it is quiet, and less where it is louder. Both in LUFS. least: how much of it stays in any case. */
export const speechLevel=(background,voice=VOICE,least=DUCK.least)=>Math.min(DUCK.level,Math.max(least,decibels(voice+UNDER_SPEECH-background)));
/** Level at time t of a list of [time, level] with straight lines between them; 1 without a list. */
export function levelAt(plan,t){
  if(!plan.length)return 1;
  if(t<=plan[0][0])return plan[0][1];
  for(let i=1;i<plan.length;i++){
    const [t0,a]=plan[i-1],[t1,b]=plan[i];
    if(t<t1)return a+(b-a)*(t-t0)/(t1-t0);
  }
  return plan.at(-1)[1];
}
/** Up from a level at time t. */
const climb=(t,from,to=1,seconds=DUCK.up)=>Array.from({length:RETURN+1},(_,i)=>[t+seconds*i/RETURN,i<RETURN?from*(to/from)**(i/RETURN):to]);
/**
 * What the background does from `now` if somebody speaks until `end`; `plan` is what it was about to do. end=now: speech was stopped. It is
 * still lower than it has to be if the last line was beside the engines: then it comes up no faster than anything else, see CROSSING.
 */
export function duckPlan(plan,now,end,low=DUCK.level){
  const start=levelAt(plan,now);
  if(end<=now)return start===1?[]:[[now,start],...climb(now+DUCK.hold,start)];
  const takes=Math.max(DUCK.down,HALF*20*Math.log10(low/start)/CROSSING.most),until=Math.max(now+takes,end)+DUCK.hold;
  return [...(low>start?climb(now,start,low,takes):[[now,start],[now+takes,low]]),...climb(until,low)];
}

// ---- from one place to another ----
/** Seconds between inside and outside, and from one view outside to the next; how many dB louder it may get within half a second, whatever the change. */
export const CROSSING=Object.freeze({seconds:.5,view:.15,most:4});
const HALF=.5; // seconds: the time that `most` is for
const STEPS=16,STEP=1/16,HUGE=40; // parts of a change; seconds, once the first part is over; dB: as much louder as anything is after silence
/** How many dB louder it gets from one loudness() to another. */
export const riseOf=(before,after)=>after===-Infinity?0:Math.min(HUGE,after-before);
/** What was heard goes. from: its level now. */
export const leavingPlan=(now,from=1,seconds=CROSSING.seconds)=>Array.from({length:STEPS+1},(_,i)=>[now+seconds*i/STEPS,from*Math.cos(i/STEPS*Math.PI/2)]);
/** Power of all scenes together. A scene is {loud: LUFS at full level, laid: [{since, plan}]}; the last plan laid by then holds, see levelAt(). */
const powerOf=(scenes,t)=>scenes.reduce((sum,{loud,laid})=>{const last=laid.findLast(({since})=>since<=t);return last?sum+10**(loud/10)*levelAt(last.plan,t)**2:sum;},0);
/**
 * What is heard from now on comes, of `loud` LUFS at its full level. gone: the scenes that fade or have just faded. Together it is as
 * loud as before and then goes to the new loudness, without a hole and without a jump: where it gets much louder it takes longer. The
 * least of the last half second counts, so that several quick changes together get no louder than one.
 */
export function arrivalPlan(now,loud,gone,seconds=CROSSING.seconds){
  if(loud===-Infinity)return [[now,1]];
  const {most}=CROSSING,own=10**(loud/10),born=Math.min(...gone.map(({laid})=>laid[0].since)),before=powerOf(gone,now),plan=[];
  let least=before;for(let t=now-HALF;t<now;t+=HALF/10)if(t>=born)least=Math.min(least,powerOf(gone,t));
  const rise=riseOf(10*Math.log10(least),loud),may=t=>own*10**((most*(t-now)/HALF-rise)/10); // the most at time t, if it has far to go
  const first=rise>most?Math.min(own,Math.max(before,may(now+seconds))):own; // where it has got to when the old ones are gone
  const over=Math.max(now+seconds,...gone.map(({laid})=>laid.at(-1).plan.at(-1)[0])),there=rise>most?now+HALF*rise/most:over; // the old ones are gone; all is as loud as it gets
  const add=(t,all)=>plan.push([t,Math.sqrt(Math.min(1,Math.max(0,all-powerOf(gone,t))/own))]);
  for(let i=0;i<=STEPS;i++){const turn=i/STEPS*Math.PI/2;add(now+seconds*i/STEPS,before*Math.cos(turn)**2+first*Math.sin(turn)**2);}
  for(let t=now+seconds+STEP;t<Math.max(over,there);t+=STEP)add(t,Math.min(own,Math.max(first,may(t))));
  plan.push([Math.max(over,there)+STEP,1]);
  return plan;
}
/** Seconds in which a machine comes in whose recording was late: the more it adds, the longer. rise: see riseOf().
 * A straight ramp of what adds `more` times the power grows fastest a little after its beginning; so long, it is `most` dB there. */
export const lateFade=rise=>Math.min(4,Math.max(1.5,HALF*Math.sqrt(10**(rise/10)-1)/(10**(CROSSING.most/20)-10**(-CROSSING.most/20))||0));

// ---- through the airframe ----
/** What opens the flight deck to the outside, 0–1. The rear doors are 25 m away. The cargo doors lead to holds that are closed off. */
const OPENINGS=Object.freeze([
  s=>s.doors.L1,s=>s.doors.R1,s=>.4*s.doors.L4,s=>.4*s.doors.R4,
  s=>Math.max(0,...s.cockpitWindows||[]) // [left, right] 0–1: no window can be opened yet, whoever adds one sets this
]);
export const openness=s=>s?Math.max(...OPENINGS.map(read=>clamp01(read(s)))):0;
/** The filter in the way of a machine: Hz where it takes nothing away; dB at its cutoff, so that there is no bump. */
export const CLEAR=20000,AT_CUTOFF=-3;
export const HULL=Object.freeze({closed:{db:-14,cutoff:900},open:{db:-6,cutoff:4000}});
/** Everything outside as it is heard inside, with an opening of 0–1. */
export const hull=opening=>({
  gain:decibels(HULL.closed.db+(HULL.open.db-HULL.closed.db)*opening),
  cutoff:HULL.closed.cutoff*(HULL.open.cutoff/HULL.closed.cutoff)**opening
});

// ---- outside: distance and direction ----
/**
 * at: position. ref: metres at which it has the level that audio-items.mjs gives it. faces: -1 it is loudest ahead of it, 1 behind it;
 * back: dB and cutoff on the other side. hull: it is heard inside only through the skin and what is open; inside: dB and cutoff of
 * its way into the flight deck otherwise. Without `at` it is all around. level: how much louder it is outside than in the table; 1.4
 * of it make up for the panner, which gives each ear 3 dB less of a sound in the middle. rolloff: see ROLLOFF. shaded: the
 * fuselage may stand before it. clear: cutoff outside.
 */
// The levels and rolloffs of engines, APU and power unit are fitted to the real dB(A) of tests/real-levels.mjs, whose differences are made
// smaller for a phone; browser-sound.mjs compares every place.
const engine=z=>({at:[8.81,-2.3,z],ref:28,level:1.4,rolloff:.18,faces:-1,back:[-8,3500],shaded:true}),jet=z=>({at:[13.28,-2.3,z],ref:30,level:1.85,rolloff:.03,faces:1,back:[-1,5000],hull:true,shaded:true});
const buzz=z=>({...engine(z),rolloff:.27,back:[-14,2500],inside:[0,1800]}); // the shocks run forward out of the inlet: next to nothing of them behind
const plume=z=>({...jet(z),rolloff:.13,at:[17.5,-2.3,z],back:[-6,4000]});
const inlet=z=>({...engine(z),rolloff:.27,back:[-12,2200]});     // the blades are heard from ahead: behind the wing next to nothing of them is left
const pipe=z=>({...jet(z),rolloff:.2,at:[16,-2.3,z],back:[-9,2200],hull:false,inside:[0,2000]}); // and the tail pipe from behind
const door=z=>({at:[2.9,-.3,z],ref:6,level:.5,clear:2500});
export const SOURCES=Object.freeze({
  engine1:engine(5.75),engine2:engine(-5.75), // what comes out of the inlet: fan, shaft, starter
  jet1:jet(5.75),jet2:jet(-5.75),
  plume1:plume(5.75),plume2:plume(-5.75), // with thrust the roar comes from where the jet tears the air, some metres behind the nozzle
  buzz1:buzz(5.75),buzz2:buzz(-5.75),
  inlet1:inlet(5.75),inlet2:inlet(-5.75),pipe1:pipe(5.75),pipe2:pipe(-5.75), // the blades of the fan, and the tail pipe
  apu:{at:[34.9,1.9,0],ref:22,level:4,rolloff:.42,faces:1,back:[-.8,6000],inside:[-2.4,2800]}, // at the wing and the tail it is louder than the flight deck with both engines at idle
  gpu:{at:[-5.6,-3,-4.7],ref:14,level:2.4,rolloff:.6,hull:true},
  belly:{at:[17.5,-1.9,0],ref:20,level:2.1,inside:[6.5,CLEAR]}, // hydraulic pumps, flap motor: where exactly is not known
  ptu:{at:[17.5,-1.9,0],ref:20,level:2.1,inside:[6.5,1000]}, // the same place; dull through the floor
  doorL1:door(1.95),doorR1:door(-1.95), // what happens on the flight deck, heard from the apron while that door is open
  apron:{hull:true}
});
// Metres: nearer than this nothing gets louder; the exponent of the distance, less than 1 because machines are large and phones small;
// how far to one side, outside and through the structure of the aircraft; dB behind the back.
const NEAR=9,ROLLOFF=.7,ASIDE=.8,ASIDE_INSIDE=.35,BEHIND=-3;
/** Where the first outside view stands, until the camera tells: position and the point it looks at. */
export const FIRST_EAR=Object.freeze([-14,-1.2,13,6,-1.2,0]);
/** The same inside: the captain's view. */
export const FIRST_HEAD=Object.freeze([.24,.62,.52,-.55,.30,.35]);
/** Where a source is for somebody at the first three of six numbers who looks at the point of the other three: -1 to 1 each. */
function bearing(at,ear){
  const x=at[0]-ear[0],z=at[2]-ear[2],lookX=ear[3]-ear[0],lookZ=ear[5]-ear[2],size=Math.max(.01,Math.hypot(x,z))*Math.max(.01,Math.hypot(lookX,lookZ));
  return {ahead:(x*lookX+z*lookZ)/size,right:(z*lookX-x*lookZ)/size};
}
// The fuselage as a tube, and the ground, metres. dB behind it: over the ground, where the sound also comes below the belly, and where that is shut off too.
const BODY=Object.freeze({from:-.5,to:34,y:-.2,radius:2,edge:.3,ground:-4,loss:[-2.5,-7]});
/** How far the tube stands in the straight way between two points: 0 not at all, 1 fully, in between near its edge. */
function hidden(p,q){
  const dy=q[1]-p[1],dz=q[2]-p[2],y=p[1]-BODY.y,z=p[2],t=clamp01(-(y*dy+z*dz)/Math.max(1e-6,dy*dy+dz*dz)),x=p[0]+t*(q[0]-p[0]);
  return clamp01(Math.min(x-BODY.from,BODY.to-x))*clamp01((BODY.radius-Math.hypot(y+t*dy,z+t*dz))/BODY.edge);
}
/** What the fuselage takes away between a source and an ear, dB. */
export function shade(at,ear){
  const direct=hidden(at,ear),ground=direct&&hidden([at[0],2*BODY.ground-at[1],at[2]],ear);
  return direct&&direct*(BODY.loss[0]+(BODY.loss[1]-BODY.loss[0])*ground);
}
/** The way from a source to an ear outside: [x, y, z, and the point it looks at]. */
function throughAir({at,ref,level=1,rolloff=ROLLOFF,faces=0,back=[0,CLEAR],shaded,clear=CLEAR},ear){
  if(!at)return {gain:level,cutoff:CLEAR,pan:0};
  const distance=Math.max(.01,Math.hypot(at[0]-ear[0],at[1]-ear[1],at[2]-ear[2])),{ahead,right}=bearing(at,ear);
  const away=faces?(1+faces*(at[0]-ear[0])/distance)/2:0; // 0 in front of the opening, 1 on the other side
  return {
    gain:level*(ref/Math.max(NEAR,distance))**rolloff*decibels(away*back[0]+Math.max(0,-ahead)*BEHIND+(shaded?shade(at,ear):0)),
    cutoff:clear*(back[1]/CLEAR)**away,pan:ASIDE*right
  };
}
/** The way of a source {gain, cutoff, pan}. ear: null inside, where `head` tells how it is turned, as [x, y, z, x, y, z] too; opening: see openness(). */
export function wayTo(name,ear,opening=0,head=FIRST_HEAD){
  const source=SOURCES[name];
  if(ear)return throughAir(source,ear);
  const [db,cutoff]=source.inside||[0,CLEAR],way=source.hull?hull(opening):{gain:decibels(db),cutoff};
  return {...way,pan:source.at?ASIDE_INSIDE*bearing(source.at,head).right:0};
}
