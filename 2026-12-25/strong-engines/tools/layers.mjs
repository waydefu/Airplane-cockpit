// node measure.mjs url out.json
import {createRequire} from "node:module";const {chromium}=createRequire("/")("playwright");import fs from "node:fs";
const [url,out]=process.argv.slice(2),b=await chromium.launch(),p=await b.newPage();p.on("console",m=>console.log(m.text()));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
const r=await p.evaluate(async()=>{
 const from=f=>import(new URL(f,document.baseURI).href);
 const [bench,{createAudio},samples,sim,loud,views]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/sim.mjs","src/loudness-logic.mjs","src/views-outside.mjs"].map(from));
 const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v);
 const vol={master:.8,cockpit:.9,ambient:.6,atc:.9};
 const G0={fan:/^engine\d(Fan|FanOutside|Buzz|Whine|Blades|WhineOutside)/,core:/^engine\d(Core|Deep|Shaft|Growl|Crank|Burner|StartAir)/,jet:/^engine\d(Thrust|Hum|Wash)/};
 const eng=(o)=>{const s=sim.initialState();s.externalConnected=false;for(const e of s.engines)Object.assign(e,o);return s;};
 const states={start:()=>eng({phase:"lit",n1:9,n2:42,running:false,starterTurning:true,startValve:true}),idle:()=>eng({phase:"idle",n1:20.1,n2:70.2,running:true}),
  taxi:()=>{const s=eng({phase:"idle",n1:35,n2:78.7,running:true});Object.assign(s.motion,{phase:"taxi",groundSpeed:6,airspeed:6});return s;},
  takeoff:()=>{const s=eng({phase:"idle",n1:84,n2:106.8,running:true});Object.assign(s.motion,{phase:"roll",groundSpeed:40,airspeed:42});return s;}};
 const ear=id=>{const e=[];views.writeOutsidePose(e,id,2);return e.slice(0,6);};
 const places={inside:null,nose:ear("outFront"),beside:ear("outEngine"),tail:ear("outTail"),behind:[32,-1.5,11,13.5,-2.2,5.9]};
 const BEDS=(await from('src/audio-beds.mjs')).BEDS;const own=Object.fromEntries(Object.entries(samples.LOOPS).map(([n,l])=>[n,l.gain]));
 // bands through an fft
 const fft=(re,im)=>{const n=re.length;for(let i=1,j=0;i<n;i++){let k=n>>1;for(;j&k;k>>=1)j^=k;j^=k;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<n;i+=len)for(let k=0;k<len/2;k++){const c=Math.cos(a*k),s=Math.sin(a*k),x=re[i+k+len/2]*c-im[i+k+len/2]*s,y=re[i+k+len/2]*s+im[i+k+len/2]*c;re[i+k+len/2]=re[i+k]-x;im[i+k+len/2]=im[i+k]-y;re[i+k]+=x;im[i+k]+=y;}}};
 const EDGES=[30,150,800,8000],N=16384;
 const bands=chs=>{const sum=EDGES.slice(1).map(()=>0);let count=0;for(const c of chs)for(let o=5*48000;o+N<=c.length;o+=N){const re=new Float64Array(N),im=new Float64Array(N);let w2=0;for(let i=0;i<N;i++){const w=.5-.5*Math.cos(2*Math.PI*i/N);re[i]=c[o+i]*w;w2+=w*w;}fft(re,im);for(let k=1;k<N/2;k++){const f=k*48000/N,b=EDGES.findIndex((e,i)=>f>=e&&f<EDGES[i+1]);if(b>=0)sum[b]+=2*(re[k]**2+im[k]**2)/N/w2;}count++;}return sum.map(v=>+(10*Math.log10(v/count*2+1e-12)).toFixed(1));}; // both ears together
 const lufs=chs=>+loud.loudness([{weight:loud.weigh(chs.map(c=>c.subarray(5*48000,5*48000+131072)),48000),gain:1}]).toFixed(1);

 const res={},isNew=!!BEDS.wash,all=/^engine\d/;const P=(n,a,b)=>()=>{const w=BEDS[n].partials;BEDS[n].partials=w.slice(a,b);return()=>BEDS[n].partials=w;},L=(a,b)=>()=>{const w=BEDS.roar.lows;BEDS.roar.lows=w.map(([f,v],i)=>[f,i>=a&&i<b?v:0]);return()=>BEDS.roar.lows=w;};
 const G=isNew?{core:[/^engine\dCore/],deepA:[/^engine\dDeep/,P("deep",0,2)],deepB:[/^engine\dDeep/,P("deep",2,9)],shaft:[/^engine\dShaft/],fan:[/^engine\dFan/],wash:[/^engine\dWash/],roarA:[/^engine\dThrust/,L(0,2)],roarB:[/^engine\dThrust/,L(2,9)],bodyA:[/^engine\dHum/,P("body",0,2)],bodyB:[/^engine\dHum/,P("body",2,9)],buzz:[/^engine\dBuzz/],rest:[/^(?!engine\d)/],all:[/./]}:{all:[/./]};
 for(const st of ["idle","takeoff"])for(const [pl,e] of Object.entries(places)){if(pl==="behind")continue;const row=res[st+" "+pl]={};
  for(const [g,[re,set]] of Object.entries(G)){if(st==="idle"&&/roar|body|buzz/.test(g))continue;for(const n in own)samples.LOOPS[n].gain=re.test(n)?own[n]:0;const back=set?.();
   const {channels}=await bench.record({createAudio,baseUrl,seconds:9,direct:true,begin:a=>{for(const k in vol)a.setVolume(k,vol[k]);a.setWeather("clear");if(e)a.setPlace("outside",e);a.sync(states[st]());}});back?.();
   row[g]=[lufs(channels),...bands(channels)];}
  console.log(st,pl,JSON.stringify(row));}
 return res;});
fs.writeFileSync(out,JSON.stringify(r,null,1));await b.close();
