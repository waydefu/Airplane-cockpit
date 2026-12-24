import {pathToFileURL} from "node:url";
const S=process.argv[2]+"/src/";
const {outsideViews}=await import(pathToFileURL(S+"views-outside.mjs"));
const {wayTo,openness,hull}=await import(pathToFileURL(S+"mix-logic.mjs"));
const {ITEMS}=await import(pathToFileURL(S+"audio-items.mjs"));
const db=x=>20*Math.log10(x),sum=l=>10*Math.log10(l.reduce((s,x)=>s+10**(x/10),0));
const LW=130,APU30=81; // neo taxi max; APU at 30 m
const place={engine:[8.81,-2.3],jet:[13.28,-2.3]};
const dist=(a,p)=>Math.hypot(...a.map((x,i)=>x-p[i]));
const real={},prog={};
for(const [id,v] of Object.entries(outsideViews))for(const [k,q] of [["",v],[" tall",v.tall]]){
  if(!q)continue;const p=q.p,t=q.t,ear=[...p,...t];
  const e=[5.75,-5.75].map(z=>dist([9,-2.3,z],p));
  // Lw is per aircraft: half per engine
  const eng=sum(e.map(d=>LW-3-20*Math.log10(Math.max(5,d))-8));
  const da=dist([34.9,1.9,0],p),apu=APU30-20*Math.log10(da/30);
  // program: energy of the three outside loops of both engines, by gain only
  const l=ITEMS["idle-outside"].now.loops;
  const pr=10*Math.log10(["engine1","engine2"].reduce((s,_,i)=>s+(l.engine1CoreOutside.gain*wayTo("jet"+(i+1),ear).gain)**2+(l.engine1FanOutside.gain*wayTo("engine"+(i+1),ear).gain)**2+(l.engine1ShaftOutside.gain*wayTo("engine"+(i+1),ear).gain)**2,0));
  real[id+k]=eng;prog[id+k]=pr;
  console.log((id+k).padEnd(20),'nearest engine',Math.min(...e).toFixed(1)+' m','real <=',eng.toFixed(1),'dBA; APU',da.toFixed(1)+' m',apu.toFixed(1),'dBA | program engines',pr.toFixed(1),'dB, apu gain',db(wayTo("apu",ear).gain).toFixed(1));
}
const r=Object.values(real),p=Object.values(prog);console.log('spread real',(Math.max(...r)-Math.min(...r)).toFixed(1),'program',(Math.max(...p)-Math.min(...p)).toFixed(1));
const i=ITEMS["idle-inside"].now.loops,insideE=10*Math.log10(2*(i.engine1Core.gain**2+i.engine1Shaft.gain**2+i.engine1Fan.gain**2));
const o=ITEMS["idle-outside"].now.loops.engine1CoreOutside.gain;
console.log('program inside own loops',insideE.toFixed(1),'dB; leak open door full',db(o*hull(1).gain).toFixed(1),'hull closed',db(hull(0).gain).toFixed(0),'open',db(hull(1).gain).toFixed(0));
for(const d of [5,10,20,50,100,300,1000])console.log(d+' m','true fall re 5 m',(-20*Math.log10(d/5)).toFixed(1),'rolloff .7',(-14*Math.log10(d/5)).toFixed(1));
// cockpit
const eye=[.24,.62,.52];console.log('captain eye to left inlet',dist([8.81,-2.3,5.75],eye).toFixed(1),'to right',dist([8.81,-2.3,-5.75],eye).toFixed(1),'angle from inlet axis',(Math.atan2(5.23,8.57)*180/Math.PI).toFixed(0));
