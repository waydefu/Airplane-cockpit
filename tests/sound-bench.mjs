// SPDX-License-Identifier: GPL-2.0-only
// Runs in the browser, for browser-sound.mjs: plays the sound of the program into a recording instead of a loudspeaker.
// The clock of the recording stands still at every step, so slow machines record the same as fast ones.
const wait=ms=>new Promise(next=>setTimeout(next,ms));

/** A context that says it is running, although it only renders. */
function recorder(seconds,rate){
  const ctx=new OfflineAudioContext(2,Math.ceil(seconds*rate),rate),proto=OfflineAudioContext.prototype;
  Object.defineProperty(ctx,"state",{get:()=>"running"});
  ctx.resume=async()=>{};ctx.close=async()=>{};
  return {ctx,stopAt:t=>proto.suspend.call(ctx,t),goOn:()=>proto.resume.call(ctx)};
}
/**
 * audio.mjs is `createAudio`; `baseUrl` the folder of its files. begin(audio, ctx) before anything is loaded, step(t, audio, ctx) every `every`
 * seconds. random: stands in for Math.random. direct: leaves the limiter out. Resolves to the two channels, the peak and the costs.
 */
export async function record({createAudio,baseUrl,seconds,rate=48000,every=.25,begin,ready,step=()=>{},random=()=>.37,direct=false}){
  const {ctx,stopAt,goOn}=recorder(seconds,rate),chance=Math.random;let busy=0,last=performance.now();
  const audio=createAudio({baseUrl,env:{AudioContext:function(){return ctx;},OfflineAudioContext,document:{baseURI:location.href,addEventListener(){},removeEventListener(){}}},
    fetchBytes:async(url,{cache}={})=>{busy++;last=performance.now();try{const r=await fetch(url,{cache});if(!r.ok)throw new Error("HTTP "+r.status);return new Uint8Array(await r.arrayBuffer());}finally{busy--;last=performance.now();}}});
  const quiet=async ms=>{while(busy||audio.pending?.length||performance.now()-last<ms)await wait(20);};
  Math.random=random;
  try{
    await begin?.(audio,ctx);await audio.unlock();
    if(direct){audio.bus("master").disconnect();audio.bus("master").connect(ctx.destination);}
    await quiet(600);await ready?.(audio,ctx);
    for(let t=every;t<seconds;t+=every)stopAt(t).then(async()=>{
      try{const before=last;await step(ctx.currentTime,audio,ctx);if(busy||audio.pending?.length||last!==before)await quiet(1200);} // something was fetched: hear it from here on
      finally{goOn();}
    });
    await step(0,audio,ctx);
    const buffer=await ctx.startRendering(),channels=[0,1].map(i=>buffer.getChannelData(i));
    let peak=0;for(const data of channels)for(const v of data)peak=Math.max(peak,Math.abs(v));
    return {audio,channels,peak,rate,costs:audio.costs&&Object.fromEntries([...audio.costs].map(([k,v])=>[k,{...v}])),failures:[...audio.failures].map(([k,v])=>k+": "+v.message)};
  }finally{Math.random=chance;audio.dispose();}
}
/** Resolves when every sound of `names` is ready. */
export async function allReady(audio,names){while(!names.every(n=>audio.costs.get(n)?.bytes))await wait(50);}
/**
 * How two recordings differ, one of which comes later by up to `most` samples: gain of the later one over all and in the
 * quietest and the loudest tenth of a second, and the largest difference of two samples. from: where half a second is not silent.
 */
export function difference(a,b,{most=1200,from=Math.floor(a.length/2)}={}){
  const n=24000;let best=0,lag=0;
  for(let d=0;d<=most;d++){let sum=0;for(let i=from;i<from+n;i+=3)sum+=a[i]*b[i+d];if(sum>best){best=sum;lag=d;}}
  const gain=(i0,i1)=>{let ab=0,aa=0;for(let i=i0;i<i1;i++){ab+=a[i]*b[i+lag];aa+=a[i]*a[i];}return [ab/aa,aa];};
  const end=b.length-lag,pieces=[];for(let i=48000;i+4800<=end;i+=4800)pieces.push(gain(i,i+4800)); // the first second fades in
  pieces.sort((x,y)=>x[1]-y[1]);
  let worst=0;for(let i=0;i<end;i++)worst=Math.max(worst,Math.abs(a[i]-b[i+lag]));
  return {lag,worst,gain:gain(0,end)[0],quietest:pieces[0][0],loudest:pieces.at(-1)[0]};
}
