import {readFileSync,writeFileSync} from "node:fs";
const root=new URL("../sim/src/",import.meta.url);
const sim=await import(new URL("sim.mjs",root));
const run=()=>{const s=sim.initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","YellowElecPump"])console.log(id,sim.operate(s,id));
 let last=false,t=0,starts=[],on=0;for(;t<120;t+=.25){sim.advance(s,.25);const r=s.hydraulics.ptuRunning;if(r){on+=.25;}if(r&&!last)starts.push(+t.toFixed(2));last=r;}
 console.log("PTU on",on,"s of 120; starts",starts.slice(0,8).join(" "),"count",starts.length,"psi",JSON.stringify(s.hydraulics.psi));};
run();
