import fs from "node:fs";
const [,,root,wf,brk]=process.argv,R=root+"/src/";
const samples=await import(R+"audio-samples.mjs"),mix=await import(R+"mix-logic.mjs"),loud=await import(R+"loudness-logic.mjs"),{writeOutsidePose}=await import(R+"views-outside.mjs"),{DEFAULTS}=await import(R+"ui.mjs").catch(()=>({DEFAULTS:{volume:{master:.8,cockpit:.9,ambient:.6,atc:.9}}}));
const {withBothEngines}=await import(root+"/tests/aircraft-kit.mjs");
const W=JSON.parse(fs.readFileSync(wf)),V=DEFAULTS.volume,db=v=>20*Math.log10(v);
const places=["inside","outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"];
const ear=id=>{const e=[];writeOutsidePose(e,id,16/9);return e.slice(0,6);};
function at(s,id,each){const pl=id==="inside"?0:1,open=mix.openness(s),we=samples.ambientLevels("clear",17.5,pl),parts=[];
 for(const [n,l] of Object.entries(samples.LOOPS)){const g=l.gain*(l.hear?l.hear(s).level*(l.place[pl]+(l.leak&&!pl?l.leak*open:0)):we[n]||0);const q={weight:W[l.sample].weight,gain:g*V[l.bus||"cockpit"],way:l.from&&mix.wayTo(l.from,pl?ear(id):null,open)};if(g>0){parts.push(q);each?.(n,loud.loudness([q])+db(V.master));}}
 return loud.loudness(parts)+db(V.master);}
const mk=(n1,m={})=>{const s=withBothEngines();s.externalConnected=false;for(const e of s.engines)Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.5723,running:true});Object.assign(s.motion,m);return s;};
const roll={phase:"roll",groundSpeed:73,airspeed:75,height:0};
console.log("N1".padEnd(9),places.map(p=>p.replace("out","").padStart(10)).join(""));let idle;
for(const [n,m,l] of [[20.1,,"idle"],[24],[28],[35],[45],[55],[65],[70],[73],[76],[84],[76,roll,"76 roll"],[84,roll,"84 roll"],[84,{phase:"climb",groundSpeed:80,airspeed:82,height:600},"84 climb"]]){const row=places.map(p=>at(mk(n,m),p));idle??=row;console.log(String(l||n).padEnd(9),row.map((v,i)=>(v.toFixed(1)+(l==="idle"?"":"/"+(v-idle[i]).toFixed(1))).padStart(10)).join(""));}
if(brk)for(const [n,m] of [[20.1,{}],[76,roll],[84,roll]])for(const p of brk.split(",")){const l=[];at(mk(n,m),p,(a,v)=>{if(!a.startsWith("engine2")&&v>-45)l.push(a.replace("engine1","")+" "+v.toFixed(1));});console.log(n,p,l.join(", "));}
