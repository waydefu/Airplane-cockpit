const root=new URL("../../../step7/src/",import.meta.url);
const sim=await import(new URL("sim.mjs",root)),{engineLayers}=await import(new URL("audio-items.mjs",root)),al=await import(new URL("alerts-logic.mjs",root));
const {packFlowing}=await import(new URL("bleed-logic.mjs",root));
const s=sim.initialState();const seen=new Set();const log=(t,w)=>console.log(t.toFixed(0),w);
for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","APUMasterBtn"])sim.operate(s,id);let t=0;const go=n=>{for(let i=0;i<n*4;i++){sim.advance(s,.25);t+=.25;for(const a of al.alertsOf(s))if(!seen.has(a)){seen.add(a);log(t,"ALERT "+a);}const p=s.hydraulics.ptuRunning;if(p!==go.p){log(t,"PTU "+p);go.p=p;}}};
sim.operate(s,"APUStartBtn");go(100);log(t,"apu "+s.apu.phase);sim.operate(s,"APUBleedBtn");go(10);log(t,"packs "+packFlowing(s,0)+packFlowing(s,1));
for(let p=0;p<6;p++)for(const i of [1,2])if(!s.fuel.pumps[p])try{sim.operate(s,["LTankPump1","LTankPump2","CTankPump1","CTankPump2","RTankPump1","RTankPump2"][p]);}catch{}
console.log("pumps",s.fuel.pumps,"mode",s.engineMode);s.engineMode=1;
for(const [i,id] of [[1,"Rcutoff"],[0,"Lcutoff"]]){console.log(sim.operate(s,id));for(let k=0;k<14;k++){go(5);const e=s.engines[i];log(t,"eng"+(i+1)+" "+e.phase+" n2 "+e.n2.toFixed(0)+" n1 "+e.n1.toFixed(0)+" packs "+(packFlowing(s,0)+packFlowing(s,1)));if(e.phase==="idle")break;}}
go(60);
