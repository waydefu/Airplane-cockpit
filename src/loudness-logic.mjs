// SPDX-License-Identifier: GPL-2.0-only
// How loud the background is, as a person hears it: every sound is weighed once when it is ready, and the sum of what plays
// is calculated from that. So the mix knows how loud a view will be before anybody hears it, without listening to itself.
// Pure numbers. LUFS are those of ITU-R BS.1770: 0 is a full-scale tone, 1 less is just heard, 10 less is about half as loud.

import {AT_CUTOFF,CLEAR,HULL} from "./mix-logic.mjs";

const PIECES=8,PIECE=4096,SETTLE=512; // samples: long loops are weighed in pieces; what the filters need to settle
const CUTOFFS=Object.freeze([HULL.closed.cutoff,HULL.open.cutoff,CLEAR]); // Hz: the airframe when all is shut, an open door, no filter

/** The two filters of BS.1770 for any rate: treble a little louder, the deepest bass left out. [b0, b1, b2, a1, a2] */
function weighting(rate){
  let K=Math.tan(Math.PI*1681.974450955533/rate),q=.7071752369554196,a=1+K/q+K*K;const high=10**(3.999843853973347/20),half=high**.4996667741545416;
  const shelf=[(high+half*K/q+K*K)/a,2*(K*K-high)/a,(high-half*K/q+K*K)/a,2*(K*K-1)/a,(1-K/q+K*K)/a];
  K=Math.tan(Math.PI*38.13547087602444/rate);q=.5003270373238773;a=1+K/q+K*K;
  return [shelf,[1,-2,1,2*(K*K-1)/a,(1-K/q+K*K)/a]];
}
/** The filters of TONE as the Web Audio specification has them. */
function toned(rate,[kind,hz,Q,db]){
  const A=10**(db/40),w=2*Math.PI*hz/rate,c=Math.cos(w),s=Math.sin(w);
  if(kind==="peaking"){const p=s/(2*Q),a=1+p/A;return [(1+p*A)/a,-2*c/a,(1-p*A)/a,-2*c/a,(1-p/A)/a];}
  const p=2*Math.sqrt(A)*s*Math.SQRT1_2,a=A+1+(A-1)*c+p; // lowshelf
  return [A*(A+1-(A-1)*c+p)/a,2*A*(A-1-(A+1)*c)/a,A*(A+1-(A-1)*c-p)/a,-2*(A-1+(A+1)*c)/a,(A+1+(A-1)*c-p)/a];
}
/** The lowpass that audio-mixer.mjs lays in the way of a machine. */
function lowpass(rate,cutoff){
  const w=2*Math.PI*cutoff/rate,c=Math.cos(w),alpha=Math.sin(w)/2*10**(-AT_CUTOFF/20),a=1+alpha;
  return [(1-c)/2/a,(1-c)/a,(1-c)/2/a,-2*c/a,(1-alpha)/a];
}
function filter(data,[b0,b1,b2,a1,a2]){
  let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<data.length;i++){const x=data[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;data[i]=y;}
  return data;
}
const power=data=>{let sum=0;for(let i=SETTLE;i<data.length;i++)sum+=data[i]*data[i];return sum/(data.length-SETTLE);};
/**
 * What a sound weighs at gain 1: {powers, wide}, its mean power in both ears together behind each of CUTOFFS. channels: the samples;
 * one channel is laid on both ears, two are `wide`. tone: filters it goes through on its way, see TONE. Takes a millisecond or two.
 */
export function weigh(channels,rate,tone=[]){
  const powers=CUTOFFS.map(()=>0),wide=channels.length>1,curves=[...tone.map(one=>toned(rate,one)),...weighting(rate)];
  for(const all of channels){
    const size=Math.min(PIECE,all.length),count=Math.min(PIECES,Math.ceil(all.length/size));
    for(let k=0;k<count;k++){
      const from=count>1?Math.round(k*(all.length-size)/(count-1)):0,piece=curves.reduce(filter,Float32Array.from(all.subarray(from,from+size)));
      CUTOFFS.forEach((cutoff,i)=>{powers[i]+=power(cutoff<.45*rate&&cutoff<CLEAR?filter(piece.slice(),lowpass(rate,cutoff)):piece)/count*(wide?1:2);});
    }
  }
  return {powers,wide};
}
/** What is left of that weight behind a lowpass. */
export function behind({powers},cutoff=CLEAR){
  const at=Math.min(CUTOFFS[2],Math.max(CUTOFFS[0],cutoff)),i=at<CUTOFFS[1]?0:1,share=Math.log(at/CUTOFFS[i])/Math.log(CUTOFFS[i+1]/CUTOFFS[i]);
  return Math.max(1e-20,powers[i])**(1-share)*Math.max(1e-20,powers[i+1])**share;
}
/**
 * LUFS of everything that plays: a list of {weight, gain, way}. way: {gain, cutoff} of wayTo(), whose panner gives each ear 3 dB
 * less of a sound in the middle; left out for what goes straight to both ears. Silence is -Infinity.
 */
export function loudness(parts){
  let sum=0;
  for(const {weight,gain,way} of parts)if(weight&&gain>0)sum+=way?behind(weight,way.cutoff)*(gain*way.gain)**2/(weight.wide?1:2):weight.powers[2]*gain*gain;
  return sum>1e-15?10*Math.log10(sum)-.691:-Infinity;
}
