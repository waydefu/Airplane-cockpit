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

// ---- the background while somebody speaks ----
// Switches, chimes and warnings go past this: they are never lowered.
export const DUCK=Object.freeze({level:.5,down:.15,hold:.8,up:1.2}); // -6 dB; the rest in seconds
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
/** What the background does from `now` if somebody speaks until `end`; `plan` is what it was about to do. end=now: speech was stopped. */
export function duckPlan(plan,now,end,low=DUCK.level){
  const start=levelAt(plan,now);
  if(end<=now)return start===1?[]:[[now,start],[now+DUCK.hold,start],[now+DUCK.hold+DUCK.up,1]];
  const down=now+DUCK.down,until=Math.max(down,end)+DUCK.hold;
  return [[now,start],[down,low],[until,low],[until+DUCK.up,1]];
}

// ---- through the airframe ----
/** What opens the flight deck to the outside, 0–1. The rear doors are 25 m away. The cargo doors lead to holds that are closed off. */
const OPENINGS=Object.freeze([
  s=>s.doors.L1,s=>s.doors.R1,s=>.4*s.doors.L4,s=>.4*s.doors.R4,
  s=>Math.max(0,...s.cockpitWindows||[]) // [left, right] 0–1: no window can be opened yet, whoever adds one sets this
]);
export const openness=s=>s?Math.max(...OPENINGS.map(read=>clamp01(read(s)))):0;
const CLEAR=20000; // Hz: a filter that takes nothing away
const HULL=Object.freeze({closed:{db:-14,cutoff:900},open:{db:-6,cutoff:4000}});
/** Everything outside as it is heard inside, with an opening of 0–1. */
export const hull=opening=>({
  gain:decibels(HULL.closed.db+(HULL.open.db-HULL.closed.db)*opening),
  cutoff:HULL.closed.cutoff*(HULL.open.cutoff/HULL.closed.cutoff)**opening,pan:0
});

// ---- outside: distance and direction ----
/**
 * at: position. ref: metres at which it has the level that audio-items.mjs gives it. faces: -1 it is loudest ahead of it, 1 behind it;
 * back: dB and cutoff on the other side. pan: its side as heard inside through the structure; hull: it is heard inside only
 * through the skin and what is open. Without `at` it is all around. level: how much louder it is outside than in the table; 1.4
 * of it make up for the panner, which gives each ear 3 dB less of a sound in the middle. rolloff: see ROLLOFF.
 */
const engine=(z,pan)=>({at:[9.04,-2.3,z],ref:28,level:1.6,faces:-1,back:[-9,3500],pan}),jet=z=>({at:[13.51,-2.3,z],ref:30,level:1.6,faces:1,back:[-4,5000],hull:true});
export const SOURCES=Object.freeze({
  engine1:engine(5.63,-.3),engine2:engine(-5.63,.3), // what comes out of the inlet: fan, shaft, starter
  jet1:jet(5.63),jet2:jet(-5.63),
  apu:{at:[34.9,1.9,0],ref:22,level:3.4,rolloff:.5,faces:1,back:[-3,6000]}, // stands out from the wind even in the first view, 72 m away on an upright phone
  gpu:{at:[-5.6,-3,-4.7],ref:14,level:1.4,hull:true},
  // Of the moving aircraft: only heard outside from there, inside they are felt through the structure.
  nose:{at:[2.7,-3.6,0],ref:28,level:1.6},gear:{at:[15.34,-3.5,0],ref:28,level:1.6},wing:{at:[18.5,-1.5,0],ref:28,level:1.6},
  apron:{hull:true}
});
const NEAR=5,ROLLOFF=.7,ASIDE=.8,BEHIND=-3; // metres; less than 1/distance, because machines are large and phones small; pan; dB behind the back
/** Where the first outside view stands, until the camera tells: position and the point it looks at. */
export const FIRST_EAR=Object.freeze([-14,-1.2,13,6,-1.2,0]);
const SOUND=340,left={pitch:1}; // m/s
/**
 * An ear that stands still while the aircraft passes hears it where it was when the sound left it, and higher or lower.
 * moving: velocity of the aircraft past the ear, m/s in its own axes (flying forwards: [-v, 0, 0]). Returns the place in the
 * axes of the aircraft now; info.pitch: factor for the pitch, info.late: seconds the sound took.
 */
export function seenBySound(at,ear,moving,info={}){
  const d=[0,1,2].map(i=>ear[i]-at[i]),speed=Math.min(.9*SOUND,Math.hypot(...moving)),dv=d[0]*moving[0]+d[1]*moving[1]+d[2]*moving[2];
  const rest=SOUND*SOUND-speed*speed,late=(dv+Math.sqrt(dv*dv+rest*(d[0]**2+d[1]**2+d[2]**2)))/rest,way=Math.max(.01,SOUND*late);
  const towards=[0,1,2].reduce((sum,i)=>sum+(d[i]+moving[i]*late)*moving[i],0)/way;
  info.late=late;info.pitch=1/(1-towards/SOUND);
  return at.map((v,i)=>v-moving[i]*late);
}
/** The way from a source to an ear outside: [x, y, z, and the point it looks at]. */
function throughAir({at,ref,level=1,rolloff=ROLLOFF,faces=0,back=[0,CLEAR]},ear,moving){
  if(!at)return {gain:level,cutoff:CLEAR,pan:0,pitch:1};
  if(moving)at=seenBySound(at,ear,moving,left);
  const x=at[0]-ear[0],y=at[1]-ear[1],z=at[2]-ear[2],distance=Math.max(.01,Math.hypot(x,y,z)),level2=Math.max(.01,Math.hypot(x,z));
  const lookX=ear[3]-ear[0],lookZ=ear[5]-ear[2],look=Math.max(.01,Math.hypot(lookX,lookZ));
  const ahead=(x*lookX+z*lookZ)/(level2*look),right=(z*lookX-x*lookZ)/(level2*look);
  const shade=faces?(1+faces*x/distance)/2:0; // 0 in front of the opening, 1 on the other side
  return {
    gain:level*(ref/Math.max(NEAR,distance))**rolloff*decibels(shade*back[0]+Math.max(0,-ahead)*BEHIND),
    cutoff:CLEAR*(back[1]/CLEAR)**shade,pan:ASIDE*right,pitch:moving?left.pitch:1
  };
}
/** The way of a source {gain, cutoff, pan; pitch outside}. ear: null inside; opening: see openness(); moving: see seenBySound(). */
export function wayTo(name,ear,opening=0,moving=null){
  const source=SOURCES[name];
  if(ear)return throughAir(source,ear,moving);
  return source.hull?hull(opening):{gain:1,cutoff:CLEAR,pan:source.pan||0};
}
