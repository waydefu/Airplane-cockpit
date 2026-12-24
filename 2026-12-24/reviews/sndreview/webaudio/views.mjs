import {readFileSync} from "node:fs";
const S=process.env.A320_WORK+"/snd/src/";
const {weigh,loudness}=await import(S+"loudness-logic.mjs");
const {wayTo,calmly,riseOf,levelAt}=await import(S+"mix-logic.mjs");
const {writeOutsidePose,outsideViews}=await import(S+"views-outside.mjs");
const {apuLevel}=await import(S+"audio-samples.mjs");
const raw=f=>{const b=readFileSync(f+".raw");return weigh([new Float32Array(b.buffer,b.byteOffset,b.length/4)],22050)};
const A=raw("apu"),J=raw("engine-outside");
const cases={apu:e=>[["apu",A,apuLevel(1)]],eng2:e=>[["jet2",J,.42]],both:e=>[["jet1",J,.42],["jet2",J,.42]],apu_eng2:e=>[["apu",A,apuLevel(1)],["jet2",J,.42]]};
const ears={};
for(const asp of [2.1,.46])for(const id of Object.keys(outsideViews)){const e=[];writeOutsidePose(e,id,asp);ears[id+"@"+asp]=e.slice(0,6);}
for(const [c,mk] of Object.entries(cases)){
 const L=Object.fromEntries(Object.entries(ears).map(([k,e])=>[k,loudness(mk().map(([n,weight,gain])=>({weight,gain,way:wayTo(n,e)})))]));
 console.log(c,Object.entries(L).map(([k,v])=>k+" "+v.toFixed(1)).join("  "));
}
