// SPDX-License-Identifier: GPL-2.0-only
// The rules of water on and in front of the windscreen. No GL, no DOM, no three: runs in node. Lengths of drops in mm, speeds in kt, places on
// a pane in metres (u, v) as in SHEETS. Everything moves in steps of 1/60 s whatever the number of pictures a second.
// 示意 = own choice, nobody measured it.
export const KT=.514444;
export const STEP=1/60;
export const FALL=7; // FALL: speed of rain in air, m/s
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t,RAD=Math.PI/180;

/** mm of rain an hour from the state's 0..1: 6 in "rain" (.4), 40 in "storm" (1). One number for glass, sight, words and sound. */
export const RAIN_RATE={rain:6,storm:40};
export const rateOf=rain=>rain<=0?0:40*rain**2.0704;
/** Metres one can see through rain: extinction between .11 R^.88 and .3 R^.63 per km (physics.md), the middle of both. */
export const sightIn=mm=>mm<=0?Infinity:3912/Math.sqrt(.11*mm**.88*.3*mm**.63);

/** Kinds of pane: a, b how much falling and approaching rain they catch; away: direction of the air, degrees outward from "up the pane". */
export const PANES_OF=Object.freeze({front:{a:.662,b:.662,away:39,coating:.8},side:{a:.528,b:.384,away:75,coating:.5},aft:{a:.523,b:.293,away:79,coating:.5}});
/** Water that hits a pane, g per m2 and second. v: air speed along the nose in kt. */
export const caught=(mm,v,pane=PANES_OF.front)=>mm/25.2*(FALL*pane.a+KT*Math.max(0,v)*pane.b);
/** Share of the glass that gets wet again in a second after it was wiped. */
export const refill=f=>f/50;
/** Widest drop the air lets lie, mm across. Never grows with speed. */
export const largest=v=>Math.min(7,v>0?6*(30/v)**1.55:7);
/** Share of the lying drops of a width d (mm) that is still there at v. The last quarter of the size fades, so nothing vanishes at once. */
export const lies=(d,v)=>{const m=largest(v);return v>=75?0:(1-ramp(m*.75,m,d))*(1-ramp(58,75,v));};
/** Dashes that stream over the glass: how much of the pane they cover, 0..1, and how fast they go, m/s (示意). */
export const dashes=(f,v)=>clamp(f/40)*ramp(60,80,v);
export const dashSpeed=v=>mix(3,8,clamp((v-75)/65));
/** How strongly lamps melt: 0 points, 1 four times as wide along the flow. coating: 1 new, 0 bare glass. */
export const smear=(f,coating)=>(1-coating)*ramp(8,30,f)+coating*.5*ramp(60,140,f);
/** Lying drops need a shader of their own; it is not switched to and fro near the limit. */
export const lying=(v,was)=>was?v<=75:v<70;
/** Share of the far curtain of rain that still hangs straight: gone when the aircraft rolls. */
export const curtain=v=>1-ramp(20,40,v);
/** Where rain comes from as seen from the seat, m/s: wind less own speed less fall. */
export const rainVector=(wind,own=[0,0,0],fall=FALL)=>[wind[0]-own[0],(wind[1]||0)-own[1]-fall,wind[2]-own[2]];

/**
 * The knob: 0 off, 1 slow, 2 fast. Seconds there and back 1.4 and .85 (示意, as in the program). phase 0..1 is one stroke there and back.
 * Off finishes the stroke; without power it stays where it is.
 */
export const WIPER={hub:[.345,-.335],park:-15*RAD,sweep:-56*RAD,blade:[.17,.655],period:[0,1.4,.85]};
export const wiperAt=phase=>WIPER.park+WIPER.sweep*(.5-.5*Math.cos(phase*2*Math.PI));
export function wiperStep(w,knob,power,d){
  if(!power)return w;if(knob)w.last=knob;if(!knob&&!(w.phase>0))return w;
  w.phase+=d/WIPER.period[knob||w.last||1];if(w.phase>=1)w.phase=knob?w.phase%1:0;return w;
}

/** Numbers that belong to a place and never change: small, fast, the same everywhere. */
const hash=n=>{let a=Math.imul(n^0x9e3779b9,0x85ebca6b);a=Math.imul(a^a>>>13,0xc2b2ae35);return ((a^a>>>16)>>>0)/4294967296;};

/**
 * What pushes a drop of width d along its pane: {u, v, let}. let above 1: it goes. out: -1 or 1, which way along u leads outside.
 * Weight pulls down the glass, the air up and outward; wind at the stand and the slope of the glass make it lean outward (示意).
 */
export function push(d,v,pane,out,gust=0){
  const air=v>0?d/(6*(30/v)**1.55):0,weight=(d/7)**2,a=pane.away*RAD,lean=weight*((pane===PANES_OF.front?.62:.80)+.45*gust)*(1-ramp(20,40,v));
  return {u:out*(air*Math.sin(a)+lean),v:air*Math.cos(a)-weight,let:Math.max(air,weight)};
}

/**
 * The drops that gather, let go and run. sheets: [{pane, out, box:[u0,v0,u1,v1], share, wiper}], wiper 1 or -1: the blade of that side sweeps it.
 * s: per drop u, v, d (0: none), sheet, speed (m/s), direction, and the same one step before. Same result at 30, 60 or 144 pictures a second.
 */
export function createRunners({count,sheets,seed=7}){
  const N=count,sum=sheets.reduce((a,s)=>a+s.share,0),f64=()=>new Float64Array(N),s={
    count:N,u:f64(),v:f64(),d:f64(),pu:f64(),pv:f64(),pd:f64(),du:f64(),dv:f64(),speed:f64(),limit:f64(),pace:f64(),turn:f64(),aim:f64(),next:f64(),
    sheet:new Uint8Array(N),born:new Uint32Array(N),runs:new Uint8Array(N),ticks:0,phase:[{phase:0},{phase:0}],before:[0,0]};
  let calls=seed*7919;const rnd=()=>hash(++calls);
  function birth(i,any){
    let q=(i+.5)/N*sum,k=0;while(k<sheets.length-1&&q>sheets[k].share)q-=sheets[k++].share;const b=sheets[k].box;
    s.sheet[i]=k;s.u[i]=s.pu[i]=mix(b[0],b[2],rnd());s.v[i]=s.pv[i]=mix(b[1],b[3],any?rnd():rnd()**.7);s.d[i]=s.pd[i]=any?1+4.6*rnd():.9+.8*rnd();
    s.speed[i]=0;s.limit[i]=.66+.34*rnd();s.pace[i]=1;s.turn[i]=s.aim[i]=0;s.next[i]=0;s.runs[i]=0;s.born[i]++;
  }
  const rnd_=(i,b)=>.2+1.6*hash(i*131+b*7);for(let i=0;i<N;i++)birth(i,true);
  /** One step. o: {mm, v, gust, knob:[left,right], power}. */
  function step(o){
    s.ticks++;const d=STEP,gone=o.v>=75;
    for(let k=0;k<2;k++){s.before[k]=s.phase[k].phase;wiperStep(s.phase[k],o.knob[k],o.power!==false,d);}
    for(let i=0;i<N;i++){
      const S=sheets[s.sheet[i]],f=caught(o.mm,o.v,S.pane);s.pu[i]=s.u[i];s.pv[i]=s.v[i];s.pd[i]=s.d[i];let w=s.d[i];
      if(gone){if(w<=0)continue;w-=d*8;} // blown off; dashes have taken over
      else if(w<=0){if(f>0)birth(i,false);continue;}
      else w+=f>0?d*(.28+.13*f)*(.4+rnd_(i,s.born[i])):-d*.02; // grows by what falls on it and by the small ones it touches; without rain it dries
      const p=push(w,o.v,S.pane,S.out,o.gust),limit=s.limit[i];
      if(!s.runs[i]&&p.let>limit){s.runs[i]=1;s.next[i]=0;}
      if(s.runs[i]){
        s.next[i]-=d;
        if(s.next[i]<=0){ // a new jerk: how fast, and a little aside, for a while
          const fast=clamp((o.v-20)/35);s.next[i]=mix(.06+.34*rnd(),.10+.22*rnd(),fast);s.pace[i]=rnd()<.24*(1-fast)?0:.35+1.5*rnd()**1.5;s.turn[i]=(rnd()-.5)*mix(1.15,.75,fast);
        }
        s.aim[i]+=(s.turn[i]-s.aim[i])*(1-Math.exp(-d/.16));
        const l=Math.hypot(p.u,p.v)||1,c=Math.cos(s.aim[i]),n=Math.sin(s.aim[i]),x=(p.u*c-p.v*n)/l,y=(p.u*n+p.v*c)/l,want=Math.min(4,(.15+.40*Math.max(0,p.let-limit)+1.1*ramp(28,60,o.v))*s.pace[i]);
        s.speed[i]+=(want-s.speed[i])*(1-Math.exp(-d/.045));s.du[i]=x;s.dv[i]=y;const m=s.speed[i]*d;s.u[i]+=x*m;s.v[i]+=y*m;w-=m*mix(3.0,2.0,clamp(o.v/40)); // what it leaves behind
        if(!gone&&push(Math.max(w,.1),o.v,S.pane,S.out,o.gust).let<limit*.42){s.runs[i]=0;s.speed[i]=0;s.limit[i]=.66+.34*rnd();}
      }
      s.d[i]=Math.max(0,w);const b=S.box;
      if(s.u[i]<b[0]-.01||s.u[i]>b[2]+.01||s.v[i]<b[1]-.01||s.v[i]>b[3]+.01||w<=.4){if(gone||f<=0)s.d[i]=s.pd[i]=0;else birth(i,false);continue;}
      const k=S.wiper>0?0:1;if(S.wiper&&swept(s.u[i],s.v[i],S.wiper,s.before[k],s.phase[k].phase)){if(gone||f<=0)s.d[i]=s.pd[i]=0;else birth(i,false);}
    }
  }
  return {s,step};
}
/** Did the blade pass over a place between two phases? side: 1 captain, -1 first officer. */
export function swept(u,v,side,was,now){
  if(was===now)return false;const x=u*side-WIPER.hub[0],y=v-WIPER.hub[1],q=Math.hypot(x,y);if(q<WIPER.blade[0]||q>WIPER.blade[1])return false;
  const f=Math.atan2(x,y),turn=now<was?1+now:now,a=wiperAt(was),b=wiperAt(now);let lo=Math.min(a,b),hi=Math.max(a,b);
  if(was<.5&&turn>.5)lo=Math.min(lo,wiperAt(.5));if(turn>1)hi=Math.max(hi,wiperAt(0));return f>=lo-.012&&f<=hi+.012;
}
/** How long the thread behind a running drop holds together, s: long when parked, torn off at once by the wind of the roll (示意). */
export const threadLife=v=>12/(1+(Math.max(0,v)/22)**4);
/** Whole steps for a time that passed, however it is cut into pictures. part: how far into the next one. */
export function createClock(step=STEP){let t=0,done=0;return {pass(d){t+=d;const all=Math.floor(t/step+1e-6),n=all-done;done=all;return n;},get part(){return clamp(t/step-done);}};}
