// SPDX-License-Identifier: GPL-2.0-only
// Makes a long loop out of a short recording. A short loop is noticed because the same few seconds come again and again.
// Here pieces of it are taken in changing order, some of them backwards (a steady noise is the same either way), and joined
// where the waves fit best. No new sound is made: each piece still comes again, but not after a fixed time, and as late as the
// short recording allows. Plain arrays, no Web Audio, so node can test it.

/** Small repeatable random generator: the same seed gives the same sound. */
export function random(seed=1){
  let x=seed>>>0||1;
  return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>8)/16777216;};
}
/** Gains of a cross-fade at 0–1 for two signals of correlation r, so that the level stays the same whether they are alike or not. */
export function crossFade(position,r){
  const a=position*Math.PI/2,down=Math.cos(a),up=Math.sin(a),level=1/Math.sqrt(1+Math.max(-.5,r)*Math.sin(2*a));
  return [down*level,up*level];
}
/** Shift 0…range at which `candidate(shift+i)` fits `target(i)` best over `count` samples; returns [shift, correlation]. */
function bestFit(target,candidate,count,range){
  const step=3,n=Math.floor(count/step),t=new Float32Array(n),c=new Float32Array(count+range);
  let et=1e-9;for(let i=0;i<n;i++){t[i]=target(i*step);et+=t[i]*t[i];}
  for(let i=0;i<c.length;i++)c[i]=candidate(i);
  let best=-2,at=0;
  for(let d=0;d<range;d++){
    let xy=0,yy=1e-9;for(let i=0,j=d;i<n;i++,j+=step){const y=c[j];xy+=t[i]*y;yy+=y*y;}
    const r=xy/Math.sqrt(et*yy);if(r>best){best=r;at=d;}
  }
  return [at,best];
}
/**
 * data: samples; [start,end): its seamless loop; length: samples wanted, about. Returns a Float32Array that is a seamless loop
 * as a whole. steady: pieces may also run backwards. It pauses often, so that the caller can spread the work.
 */
export function* longLoopSteps(data,start,end,length,rate,{seed=1,steady=true,piece=[.6,1.5],fade=.09,search=.012}={}){
  const period=end-start,F=Math.round(fade*rate),R=Math.round(search*rate),rnd=random(seed),out=new Float32Array(length+F+R);
  const at=i=>data[start+((i%period)+period)%period];
  let position=Math.floor(rnd()*period),step=1,filled=0;
  // When each part of the recording (BIN samples) was heard last, and when for the first time.
  const BIN=Math.max(1,Math.round(.05*rate)),bins=Math.ceil(period/BIN),last=new Float64Array(bins).fill(-Infinity),first=new Float64Array(bins).fill(Infinity);
  const each=(p,s,count,visit)=>{for(let i=0;i<count;i+=BIN)visit(Math.floor((((p+s*i)%period+period)%period)/BIN),i);};
  const heard=(p,s,count,from)=>each(p,s,count,(b,i)=>{last[b]=from+i;first[b]=Math.min(first[b],from+i);});
  // The shortest time after which something in this piece would come again; also counts the round into the next loop.
  const distance=(p,s,count,from)=>{let d=Infinity;each(p,s,count,(b,i)=>{d=Math.min(d,from+i-last[b],length-from-i+first[b]);});return d;};
  const wave=(p,s)=>i=>at(p+s*i);
  const draw=()=>Math.round((piece[0]+(piece[1]-piece[0])*rnd())*rate);
  let size=draw();
  while(filled<out.length){
    yield;
    const now=wave(position,step);
    const count=Math.min(size+F,out.length-filled); // the last F samples are laid under the start of the next piece
    if(!filled)for(let i=0;i<count;i++)out[i]=now(i);
    const done=filled+size;if(done+F>=out.length)break;
    yield;
    heard(position,step,size,filled);
    // Of some random places the next piece starts at the one that was not heard for the longest time.
    let next=0,nextStep=1,rest=-Infinity;
    const nextSize=draw();
    for(let attempt=0;attempt<24;attempt++){
      const p=Math.floor(rnd()*period),s=steady&&rnd()<.5?-1:1,d=distance(p,s,nextSize+F,done);
      if(d>rest){rest=d;next=p;nextStep=s;}
    }
    yield;
    const tail=wave(position+step*size,step),head=wave(next,nextStep),[shift,r]=bestFit(tail,head,F,R),from=next+nextStep*shift,piece2=wave(from,nextStep);
    yield;
    for(let i=0;i<F&&done+i<out.length;i++){const [down,up]=crossFade((i+.5)/F,r);out[done+i]=tail(i)*down+piece2(i)*up;}
    for(let i=F,end=Math.min(nextSize+F,out.length-done);i<end;i++)out[done+i]=piece2(i);
    position=from;step=nextStep;size=nextSize;filled=done;
  }
  yield;
  // Close the loop: the sound after `cut` runs on into the beginning.
  const [shift,r]=bestFit(i=>out[i],i=>out[length+i],F,R),cut=length+shift;
  for(let i=0;i<F;i++){const [down,up]=crossFade((i+.5)/F,r);out[i]=out[cut+i]*down+out[i]*up;}
  return out.slice(0,cut);
}
/** Runs one of these generators in one go. */
export function allAtOnce(steps){let step;do step=steps.next();while(!step.done);return step.value;}
export const longLoop=(...what)=>allAtOnce(longLoopSteps(...what));
/**
 * The power transfer unit: its recorded start, then its recorded strokes in changing order, at changing distances and slightly
 * changing pitch. startUp: gain of the recorded start; at 1 it is about 5 dB louder than the strokes.
 * slots: [start, seconds] of each stroke in the file, the last one is the start-up. Returns the samples and the loop.
 * Pauses after each stroke.
 */
export function* strokeSteps(data,rate,slots,seconds,{seed=5,distance=[.29,.40],pitch=.03,level=1.5,startUp=.6}={}){
  const rnd=random(seed),intro=slots[slots.length-1],hits=slots.slice(0,-1),begin=Math.round((intro[1]-.1)*rate);
  const length=Math.round(seconds*rate),out=new Float32Array(begin+length);
  const lay=(slot,at,speed,gain,wrap)=>{
    const from=slot[0]*rate,n=Math.floor(slot[1]*rate/speed);
    for(let i=0;i<n;i++){
      const p=from+i*speed,k=Math.floor(p),f=p-k,v=((data[k]||0)*(1-f)+(data[k+1]||0)*f)*gain;
      let j=at+i;if(wrap&&j>=begin+length)j-=length; // the last stroke runs on into the start of the loop
      if(j<out.length)out[j]+=v;
    }
  };
  lay(intro,0,1,startUp,false);
  let last=-1,t=0;const starts=[];
  while(t<seconds-distance[0]*.6){starts.push(t);t+=distance[0]+(distance[1]-distance[0])*rnd();}
  const stretch=seconds/t; // a whole number of strokes in the loop
  for(const s of starts){
    yield;
    let pick;do pick=Math.floor(rnd()*hits.length);while(pick===last&&rnd()<.75);
    last=pick;
    lay(hits[pick],begin+Math.round(s*stretch*rate),1+pitch*(2*rnd()-1),10**((2*rnd()-1)*level/20),true);
  }
  return {data:out,loopStart:begin/rate,loopEnd:(begin+length)/rate};
}
export const strokes=(...what)=>allAtOnce(strokeSteps(...what));
