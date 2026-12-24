const P=process.env.A320_WORK+"/step7/src/";
const A=await import(P+"airport-logic.mjs"),E=await import(P+"environment-logic.mjs");
const c=343,L=Math.log10;
// distance from our flight deck to the terminal front
const uv=E.sceneToRunway([0,0]);let best=[1e9];
for(const t of A.TERMINAL){for(let k=0;k<=1;k+=.01){const p=[t.from[0]+k*(t.to[0]-t.from[0]),t.from[1]+k*(t.to[1]-t.from[1])],d=Math.hypot(p[0]-uv[0],p[1]-uv[1]);if(d<best[0])best=[d,t.id];}}
console.log("our deck u,v",uv.map(v=>v.toFixed(1)),"terminal nearest",best,"echo ms there and back",2000*best[0]/c,"spreading re 10 m source",20*L(10/(2*best[0])));
// convolver: flops per sample
const fft=N=>2.5*N*L(N)/L(2);
function conv(frames,min=128,max=8192,irCh=1){let ops=0,off=0,N=min,first=true,st=0;while(off<frames){const n=Math.min(N/2,frames-off);if(first)ops+=2*n;else ops+=(2*fft(N)+8*N/2+N)/(N/2);off+=N/2;st++;if(!first)N=Math.min(N*2,max);first=false;}return [ops*irCh,st];}
for(const ms of [40,60,100,150,200,300,500,1000,2000,4000]){const n=Math.round(48*ms),[o,s]=conv(n),[w]=conv(n,128,2048);console.log("IR",ms,"ms",n,"frames; one channel",Math.round(o),"flop/sample (max fft 8192)",Math.round(w),"(2048);",s,"stages; stereo",(2*o*48000/1e6).toFixed(0),"Mflop/s =",(2*o/9).toFixed(0),"biquads; buffer kB stereo float32",(n*8/1000).toFixed(0));}
const hr=2*(2*fft(512)+8*256+512)/256; // both ears, 256-sample impulse, 512 FFT
console.log("HRTF panner per mono source still",Math.round(hr),"flop/sample =",(hr/9).toFixed(0),"biquads; while moving",(2*hr/9).toFixed(0));
// make an impulse response: exponential noise in 3 bands, time it
function rng(s){return()=>{s=Math.imul(s^s>>>15,1|s);s^=s+Math.imul(s^s>>>7,61|s);return((s^s>>>14)>>>0)/4294967296;};}
function lp(x,f,r){const a=1-Math.exp(-2*Math.PI*f/r),y=new Float32Array(x.length);let v=0;for(let i=0;i<x.length;i++){v+=a*(x[i]-v);y[i]=v;}return y;}
function ir(rt,r=48000,seed=1,early=[]){const n=Math.ceil(r*rt[0]),g=rng(seed),w=new Float32Array(n).map(()=>g()*2-1);const lo=lp(lp(w,500,r),500,r),ml=lp(lp(w,3000,r),3000,r),o=new Float32Array(n);
 for(let i=0;i<n;i++){const t=i/r;o[i]=lo[i]*10**(-3*t/rt[0])+(ml[i]-lo[i])*10**(-3*t/rt[1])+(w[i]-ml[i])*10**(-3*t/rt[2]);}
 for(const [ms,a] of early)o[Math.round(ms*r/1000)]+=a;return o;}
for(let i=0;i<20;i++)ir([.2,.1,.08]);
for(const [n,rt] of Object.entries({cockpit:[.2,.1,.08],cabin:[.4,.25,.2],hold:[.5,.8,.8],bridge:[.6,.6,.5],hangar:[4,4,2.5]})){const t=performance.now();ir(rt);ir(rt,48000,2);console.log("generate",n,"stereo",(performance.now()-t).toFixed(1),"ms here,",Math.round(48000*rt[0]*8/1000),"kB");}
// steady noise through a room = only a colour: level of the envelope before/after. click = stretched
const g=rng(9),R=48000,h=ir([.2,.1,.08]),x=new Float32Array(R).map(()=>g()*2-1),y=new Float32Array(R+h.length);
for(let i=0;i<R;i+=1)for(let k=0;k<h.length;k+=1){if(i+k<24000)y[i+k]+=x[i]*h[k];else break;}
const rms=(a,s,e)=>{let q=0;for(let i=s;i<e;i++)q+=a[i]**2;return Math.sqrt(q/(e-s));};
const env=(a)=>{const v=[];for(let s=12000;s<23000;s+=960)v.push(20*L(rms(a,s,s+960)));const m=v.reduce((p,q)=>p+q)/v.length;return Math.sqrt(v.reduce((p,q)=>p+(q-m)**2,0)/v.length);};
console.log("fluctuation of 20 ms levels: dry noise",env(x).toFixed(2),"dB, through cockpit",env(y).toFixed(2),"dB");
// mono sum: Haas delay between ears and pan law
console.log("pan p -> mono sum change dB",[0,.3,.5,.8,1].map(p=>{const a=(p+1)/2*Math.PI/2;return p+":"+(20*L((Math.cos(a)+Math.sin(a))/Math.SQRT2)).toFixed(1);}).join(" "));
for(const us of [130,260,400,650])console.log("ear delay",us,"us summed to mono: first dip",Math.round(1e6/2/us),"Hz");
// fades
console.log("same signal, linear fade middle",(20*L(1)).toFixed(1),"dB; equal power",(20*L(2*Math.SQRT1_2)).toFixed(1),"dB; unrelated, linear",(20*L(Math.SQRT1_2)).toFixed(1),"dB; equal power 0");
