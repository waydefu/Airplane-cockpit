import {outsideViews,writeOutsidePose} from "../../step7/src/views-outside.mjs";
import {SOURCES,wayTo} from "../../step7/src/mix-logic.mjs";
for(const a of [16/9,.46])for(const id of Object.keys(outsideViews)){const e=[];writeOutsidePose(e,id,a);const d=n=>Math.hypot(...SOURCES[n].at.map((v,i)=>v-e[i]));
 const real=(L,r,n)=>(L-20*Math.log10(d(n)/r)).toFixed(0);
 console.log(id,a.toFixed(2),"e1",d("engine1").toFixed(1),"e2",d("engine2").toFixed(1),"apu",d("apu").toFixed(0),"m",real(81,30,"apu"),"gpu",d("gpu").toFixed(0),"m",real(72,10,"gpu"),"apu gain now",wayTo("apu",e).gain.toFixed(2));}
