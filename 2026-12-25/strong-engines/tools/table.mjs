// quick: calculated LUFS per place, target distance, groups; phone = same behind a steep highpass at 250 Hz. node table.mjs url
import {createRequire} from "node:module";const {chromium}=createRequire("/")("playwright");
const url=process.argv[2],b=await chromium.launch(),p=await b.newPage();p.on("console",m=>console.log(m.text()));p.on("pageerror",e=>console.log(e));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
await p.evaluate(async()=>{
 const from=f=>import(new URL(f,document.baseURI).href);
 const [samples,mix,sim,loud,views,{createPreparer},real]=await Promise.all(["src/audio-samples.mjs","src/mix-logic.mjs","src/sim.mjs","src/loudness-logic.mjs","src/views-outside.mjs","src/audio-prepare.mjs","tests/real-levels.mjs"].map(from));
 const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v),volume={master:.8,cockpit:.9,ambient:.6,atc:.9};
 const ctx=new OfflineAudioContext(1,1,48000),prep=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch(baseUrl+"a320/"+f)).arrayBuffer())}),W={},buf={};
 for(const n of new Set(["apu",...Object.values(samples.LOOPS).map(l=>l.sample)])){const r=await prep.prepare(n);W[n]=r.weight;buf[n]=r.buffer;}
 const cache={};const phone=(n,rate)=>{const key=n+rate.toFixed(2);if(cache[key])return cache[key];const B=buf[n],sr=B.sampleRate*rate,chs=[];for(let c=0;c<B.numberOfChannels;c++){let d=Float32Array.from(B.getChannelData(c).subarray(0,120000));for(let k=0;k<2;k++){const w=2*Math.PI*250/sr,co=Math.cos(w),al=Math.sin(w)/1.414,a=1+al,b0=(1+co)/2/a,b1=-(1+co)/a,a1=-2*co/a,a2=(1-al)/a;let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<d.length;i++){const x=d[i],y=b0*x+b1*x1+b0*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;d[i]=y;}}chs.push(d);}return cache[key]=loud.weigh(chs,sr);};
 const eng=o=>{const s=sim.initialState();s.externalConnected=false;for(const e of s.engines)Object.assign(e,o);return s;};
 const S={start:eng({phase:"lit",n1:9,n2:42,starterTurning:true,startValve:true}),engines:eng({phase:"idle",n1:20.1,n2:70.2,running:true}),taxi:eng({phase:"idle",n1:35,n2:78.7,running:true}),half:eng({phase:"idle",n1:60,n2:93,running:true}),roll:eng({phase:"idle",n1:84,n2:106.8,running:true})};
 Object.assign(S.roll.motion,{phase:"roll",groundSpeed:73,airspeed:75});
 const G={fan:/^engine\d(Fan|FanOutside|Buzz|Blades)/,core:/^engine\d(Core|Deep|Shaft|Growl|Crank|Burner|StartAir)/,jet:/^engine\d(Thrust|Hum|Wash)/};
 const ears={inside:null};for(const id of real.PLACES.slice(1)){const e=[];views.writeOutsidePose(e,id,16/9);ears[id]=e.slice(0,6);}ears.behind=[32,-1.5,11,13.5,-2.2,5.9];
 for(const [st,s] of Object.entries(S)){for(const [id,ear] of Object.entries(ears)){
  const at=(re,ph)=>{const place=ear?1:0,w=samples.ambientLevels("clear",17.5,place),parts=[];for(const [n,l] of Object.entries(samples.LOOPS)){if(re&&!re.test(n))continue;const h=l.hear?{...l.hear(s)}:{level:w[n]||0,rate:1};if(l.hear)h.level*=l.place[place];if(h.level)parts.push({weight:ph?phone(l.sample,h.rate):W[l.sample],gain:h.level*l.gain*volume[l.bus||"cockpit"],way:l.from&&mix.wayTo(l.from,ear,0)});}return loud.loudness(parts)+db(.8);};
  const i=real.PLACES.indexOf(id),T=real.REAL[st]&&i>=0?real.target(real.REAL[st][i],st==="roll",id==="inside"):null,a=at();
  console.log(st.padEnd(8)+id.padEnd(13)+a.toFixed(1)+(T===null?"      ":" ("+(a-T).toFixed(1)+")")+"  phone "+at(null,true).toFixed(1)+" | "+Object.entries(G).map(([g,re])=>g+" "+at(re).toFixed(1)+"/"+at(re,true).toFixed(1)).join("  "));}}
});await b.close();
