const R=process.env.A320_WORK+"/tab/";
const {initialState,operate,operateTablet,requestService,selectPosition,advance,settle}=await import(R+"src/sim.mjs");
const {tabletView}=await import(R+"src/tablet-logic.mjs");const {nextStep}=await import(R+"src/guide.mjs");
const K=await import(R+"tests/aircraft-kit.mjs");
const {packSave,openSave,restoreState}=await import(R+"src/state-save-logic.mjs");
const {nextThing}=await import(R+"src/tablet-flight-logic.mjs");
const {plannedTakeoff}=await import(R+"src/departure-logic.mjs");
const rep=(s,l)=>{const t=structuredClone(s.tablet);console.log(l.padEnd(44),t.phase,t.page,t.part,"| next:",JSON.stringify(nextThing(s)),"| guide:",nextStep(s)?.text,nextStep(s)?.waiting);};
// 1 normal end of guide -> shutdown
let s=K.withBothEngines();operateTablet(s,{wake:true});
for(let i=0;i<200;i++){const st=nextStep(s);if(!st)break;if(st.waiting)K.run(s,1);else K.follow(s,st);}
K.run(s,60);rep(s,"guide complete");console.log("ext",s.externalPower,s.apuMaster,s.flapLever,s.flaps);
operate(s,"Lcutoff");operate(s,"Rcutoff");rep(s,"both cut");K.run(s,20);rep(s,"20 s spool down");K.run(s,60);rep(s,"80 s");
operate(s,"BeaconLtSwtch");rep(s,"beacon off");
for(let i=0;i<6;i++){const n=nextThing(s);if(!n.go?.id||/襟翼/.test(n.value))break;operate(s,n.go.id);}
rep(s,"pumps off");console.log(selectPosition(s,"FlapsLever",0));K.run(s,300);rep(s,"flap lever 0, +300 s");console.log("flaps",s.flaps,s.slats,"psi",s.hydraulics.psi, tabletView(s).rows.at(-1));
console.log(operate(s,"FlapsLever"));rep(s,"tapped where it leads");
// 2 second start without vehicles
s=K.withBothEngines();operateTablet(s,{wake:true});K.press(s,"Lcutoff","Rcutoff");K.run(s,120);K.press(s,"BeaconLtSwtch");rep(s,"\nshutdown");
for(let i=0;i<8;i++){const n=nextThing(s);if(!n.go?.id)break;operate(s,n.go.id);}K.run(s,60);rep(s,"checks done");
for(const b of ["ExtPwrBtn"])if(s.externalPower)operate(s,b);if(s.apuMaster){operate(s,"APUMasterBtn");K.run(s,300);}
operate(s,"BatteryBtn1");operate(s,"BatteryBtn2");K.run(s,30);rep(s,"everything off");
for(let i=0;i<400;i++){const st=nextStep(s);if(!st)break;if(st.waiting)K.run(s,1);else{rep(s,"before "+st.text.slice(0,16));if(st.service==="clearance")break;K.follow(s,st);}}
