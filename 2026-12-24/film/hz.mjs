import {shots} from "./shots101.mjs";const sim=await import("../filmsrc/src/sim.mjs");
const {createJets}=await import("../filmsrc/src/haze-logic.mjs");
for(const n of ["apuout","hot"]){const s=shots[n].from(),j=createJets();
 for(let t=0;t<=40;t+=4){j.setState(JSON.parse(JSON.stringify(s)));j.update(1,{flap:1});const x=j.jets[n==="hot"?2:0],e=s.engines[1];console.log(n,t,"apu",s.apuN.toFixed(0),"n1",e.n1.toFixed(0),"egt",e.egt.toFixed(0),"len",x.length.toFixed(1),"angle",x.angle.toFixed(4),"half",x.half.toFixed(1));for(let i=0;i<16;i++)sim.advance(s,.25);}}
