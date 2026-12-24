// The sounds of the site itself, laid on the film: rendered in the page from the site's own recordings and rules.
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");
const b=await chromium.launch(),p=await b.newPage();p.on("console",m=>console.log(m.text().slice(0,300)));p.on("pageerror",e=>console.log("ERR",e.message));
await p.route("**/film-empty",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>x</title>"}));await p.goto("http://127.0.0.1:8126/film-empty");
const data=await p.evaluate(async()=>{
  const at=n=>import("/src/"+n);const [{createPreparer},{CLICKS}]=await Promise.all([at("audio-prepare.mjs"),at("audio-samples.mjs")]);
  const END=98,SR=48000,ctx=new OfflineAudioContext(2,END*SR,SR);
  const prep=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch("/public/audio/a320/"+f)).arrayBuffer())});
  const have=new Map(),get=async n=>{if(!have.has(n))have.set(n,await prep.prepare(n));return have.get(n);};
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  // a small room for the flight deck and the wide apron
  const hall=(s,k,low)=>{const c=ctx.createConvolver(),ir=ctx.createBuffer(2,s*SR,SR);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);let y=0;for(let i=0;i<d.length;i++){y+=low*((rnd()*2-1)-y);d[i]=y*Math.exp(-k*i/SR);}}c.buffer=ir;return c;};
  const dry=ctx.createGain(),room=hall(1.4,5,.5),big=hall(3.2,1.8,.16),roomG=ctx.createGain(),bigG=ctx.createGain();dry.connect(ctx.destination);roomG.gain.value=.5;bigG.gain.value=.9;room.connect(roomG).connect(ctx.destination);big.connect(bigG).connect(ctx.destination);
  const shot=async(name,when,gain,rate=1,wide=false)=>{const s=await get(name),n=ctx.createBufferSource(),g=ctx.createGain();n.buffer=s.buffer;n.playbackRate.value=rate;g.gain.value=gain;n.connect(g);g.connect(dry);g.connect(wide?big:room);n.start(when);};
  const click=async(kind,when,gain=1)=>{for(const [name,g,r,d] of CLICKS[kind](rnd,1))await shot(name,when+d,g*gain,r);};
  const curve=(param,points)=>{param.setValueAtTime(points[0][1],0);for(const [t,v] of points)param.linearRampToValueAtTime(v,Math.max(t,1e-4));};
  const loop=async(name,points,{rate=1,rates=null,low=0,wide=0}={})=>{const s=await get(name),n=ctx.createBufferSource(),g=ctx.createGain();n.buffer=s.buffer;n.loop=true;n.loopStart=s.loopStart||0;n.loopEnd=s.loopEnd||s.buffer.duration;if(rates)curve(n.playbackRate,rates);else n.playbackRate.value=rate;curve(g.gain,points);let o=n;if(low){const f=ctx.createBiquadFilter();f.type="lowpass";f.frequency.value=low;o=o.connect(f);}o.connect(g).connect(dry);if(wide){const w=ctx.createGain();w.gain.value=wide;g.connect(w).connect(big);}n.start(Math.max(0,points[0][0]-.01),s.loopStart||0);};
  const heart=when=>{for(const [d,g] of [[0,1],[.19,.55]]){const o=ctx.createOscillator(),e=ctx.createGain();o.frequency.setValueAtTime(78,when+d);o.frequency.exponentialRampToValueAtTime(41,when+d+.12);e.gain.setValueAtTime(0,when+d);e.gain.linearRampToValueAtTime(.55*g,when+d+.008);e.gain.exponentialRampToValueAtTime(.001,when+d+.42);o.connect(e);e.connect(dry);e.connect(big);o.start(when+d);o.stop(when+d+.5);}};
  // where the camera is: true = inside. A sound changes place at the cut, within two pictures.
  const CUTS=[[0,0],[9.5,1],[31.1,0],[32.45,3],[33.8,1],[35.6,4],[38.3,1],[40.1,0],[41.9,1],[42.8,0],[44.15,3],[45.5,1],[50.9,0],[54.5,5],[58.1,1],[64.0,0],[67.1,2]]; // 3 a title, 4 right behind the APU, 5 right behind engine 2
  // level(t) is what the source gives; inside and outside are how much of it is heard there; after 65.3 nothing
  const heard=(level,inside,outside,apu=outside,engine=outside)=>{const at=t=>{if(t<=level[0][0])return level[0][1];let i=0;while(i<level.length-1&&level[i+1][0]<=t)i++;const [t0,v0]=level[i],n=level[i+1];return n?v0+(n[1]-v0)*(t-t0)/(n[0]-t0):v0;},pts=[];
    CUTS.forEach(([t,w],i)=>{const g=[outside,inside,0,inside*.35,apu,engine][w],end=CUTS[i+1]?.[0]??98;pts.push([t+(i?.04:0),at(t)*g]);for(const [x] of level)if(x>t+.05&&x<end-.05)pts.push([x,at(x)*g]);if(w!==2)pts.push([end-.01,at(end)*g]);});return pts;};
  await loop("wind",[...heard([[0,0],[.6,1],[9.4,.8],[67.1,.7]],.2,.5),[67.2,.2],[70,0]]);
  await loop("gust",heard([[0,0],[2,1],[5,.35],[31,.6],[34,.3],[65,.4]],.04,.32));
  await loop("aircond",heard([[16.75,0],[19.5,1],[65,.8]],.38,0),{rates:[[16.75,.5],[19.8,1.12]]});
  await loop("airflow",heard([[16.75,0],[19.5,1],[65,.8]],.09,0));
  // the APU: motor from START, then its own turbine; behind the tail, so soft on the flight deck
  await loop("apuMotor",heard([[35.15,0],[35.7,.8],[37.6,.7],[38.8,0]],.07,.12,.34),{rates:[[35.15,.5],[37.4,1.1]],wide:.15});
  await loop("shaft",heard([[35.5,0],[36.6,.35],[38.2,.9],[40.1,1],[60,1]],.035,.13,.42),{rates:[[35.5,.3],[36.8,.8],[38.3,1.5],[40.2,1.9]],wide:.25});
  await loop("burner",heard([[36.0,0],[36.35,.55],[38.2,1],[60,.8]],.03,.11,.62),{low:2200,rates:[[36,.75],[38.3,1.05]],wide:.3});
  // engine 2: start air, light-up, then the core and the fan
  await loop("startAir",heard([[48.2,0],[49.6,.6],[52.6,1],[55.2,.5],[56.6,0]],.17,.22,.22,.3),{rates:[[48.2,.7],[53,1]],wide:.2});
  await loop("shaft",heard([[49.3,0],[52.6,.6],[58,1],[65,1]],.05,.10,.1,.2),{rates:[[49.3,.3],[52.7,.62],[58,1]]});
  await loop("burner",heard([[50.2,0],[50.8,.6],[53.6,.45],[55.4,.7],[57.6,1],[58,.9],[65,1]],.15,.27,.27,.82),{rates:[[50.2,.62],[54.5,.7],[58,1]],wide:.4});
  await loop("fan",heard([[50.4,0],[54.5,.5],[58,1],[65,1]],.02,.12,.12,.3),{rates:[[50.4,.3],[58,1]],wide:.2});
  // engine 1
  await loop("startAir",heard([[59.0,0],[59.6,.8],[61.2,1],[62.4,0]],.13,.2),{rates:[[59,.7],[61.5,1]]});
  await loop("shaft",heard([[59.4,0],[62.5,1],[65,1]],.035,.08),{rates:[[59.4,.3],[62.5,1.02]]});
  await loop("burner",[[67.1,0],[67.6,.09],[72,.07],[79,.04],[86,.02],[91,0]],{low:1500,wide:.3});await loop("wind",[[72.5,0],[79,.14],[90,.18],[92,.1],[96,0]]);
  const out=await ctx.startRendering(),i16=new Int16Array(out.length*2);let peak=0;for(let c=0;c<2;c++){const d=out.getChannelData(c);for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));i16[i*2+c]=Math.max(-1,Math.min(1,d[i]*.7))*32767;}}console.log("peak",peak);
  const u=new Uint8Array(i16.buffer);let s="";for(let i=0;i<u.length;i+=32766)s+=btoa(String.fromCharCode(...u.subarray(i,i+32766)));return s;
});
fs.writeFileSync("sfx101.raw",Buffer.from(data,"base64"));await b.close();
