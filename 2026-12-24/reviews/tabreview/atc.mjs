const a=await import("./base/src/atc.mjs"),b=await import(process.env.A320_WORK+"/tab/src/atc.mjs"),m=await import("./main/src/atc.mjs");
console.log("cues same as base",JSON.stringify(a.SCENARIOS)===JSON.stringify(b.SCENARIOS),"as main",JSON.stringify(m.SCENARIOS)===JSON.stringify(b.SCENARIOS));
// live save made by live code
const L=await import("./main/src/sim.mjs"),LS=await import("./main/src/state-save-logic.mjs"),LT=await import("./main/src/tablet-logic.mjs");
const N=await import(process.env.A320_WORK+"/tab/src/state-save-logic.mjs"),NT=await import(process.env.A320_WORK+"/tab/src/tablet-logic.mjs"),NS=await import(process.env.A320_WORK+"/tab/src/sim.mjs");
for(const power of [false,true]){
 const s=L.initialState();if(power)for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])L.operate(s,id);
 const tap=(x,y)=>L.operateTablet(s,LT.touchTabletView(LT.tabletView(s),x/1024,y/768));
 tap(500,400);tap(980,160);tap(980,160);
 console.log("live shows",LT.tabletView(s).title,JSON.stringify(s.tablet),"live isCold",LS.isCold(s));
 const back=N.openSave(JSON.parse(JSON.stringify(LS.packSave({state:s,guideDone:false,seat:"tablet",outside:null},Date.now()))),{inside:["tablet"],outside:[]});
 console.log("new shows",NT.tabletView(back.state).title,JSON.stringify(back.state.tablet),back.dropped);
 for(let i=0;i<2;i++){const t=NT.touchTabletView(NT.tabletView(back.state),980/1024,160/768);console.log("  arrow ->",t&&NS.operateTablet(back.state,t),"| shown:",NT.tabletView(back.state).title);}
 for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])if(!power)NS.operate(back.state,id);
 console.log("  after power:",JSON.stringify(back.state.tablet),NT.tabletView(back.state).title);
}
// cost
const s=NS.initialState();s.scene={localText:"14:30"};NS.operateTablet(s,{wake:true});
for(const p of NT.PAGES){NS.operateTablet(s,{page:p.id,title:""});for(let i=0;i<3000;i++)NT.tabletView(s);const t=performance.now();for(let i=0;i<5000;i++)JSON.stringify(NT.tabletView(s));console.log(p.id,((performance.now()-t)/5).toFixed(1)+" us");}
const P=await import(process.env.A320_WORK+"/tab/src/tablet-phase-logic.mjs");{const t=performance.now();for(let i=0;i<1e5;i++)P.phaseOf(s,"cold");console.log("phaseOf",((performance.now()-t)/100).toFixed(2)+" us");}
