const T=process.env.A320_WORK+"/tab/";
const {operate,operateTablet,requestService,initialState}=await import(T+"src/sim.mjs");
const {nextStep}=await import(T+"src/guide.mjs");
const {nextThing}=await import(T+"src/tablet-flight-logic.mjs");
const {CHECKLIST_PAGE}=await import(T+"src/tablet-checklist-logic.mjs");
const {flapsWaitFor}=await import(T+"src/flight-controls-logic.mjs");
const {pumpOff}=await import(T+"src/hydraulic-logic.mjs");
const k=await import(T+"tests/aircraft-kit.mjs");
let s=initialState();operateTablet(s,{wake:true});for(let n=0;n<4000;n++){const st=nextStep(s);if(!st)break;st.waiting?k.run(s,1):k.follow(s,st)}
k.run(s,60);operate(s,"Lcutoff");operate(s,"Rcutoff");k.run(s,60);
for(let i=0;i<10;i++){const g=nextThing(s).go;if(!g||g.id==="FlapsLever")break;operate(s,g.id)}
while(s.flapLever)operate(s,"FlapsLever",-1);k.run(s,60);
console.log(CHECKLIST_PAGE.rows(s,3).at(-1),flapsWaitFor?.(s));
console.log(operate(s,"ExtPwrBtn"));k.run(s,60);console.log("ext only",s.flaps,s.slats,JSON.stringify(nextThing(s)),flapsWaitFor(s));
console.log(operate(s,"YElecPumpBtn"),Object.keys(s.hydraulics));s.hydraulics.yellowElecPump=true;k.run(s,60);console.log(s.flaps,s.slats,s.hydraulics.psi,JSON.stringify(nextThing(s)));
// F3 press
s=k.withBothEngines();operateTablet(s,{wake:true});operate(s,"Lcutoff");operate(s,"Rcutoff");k.run(s,5);console.log(operate(s,nextThing(s).go.id));k.run(s,20);console.log(operate(s,nextThing(s).go.id),s.engineMasters);
// F1 second power-up on ext power, beacon/IGN
s=k.withBothEngines();operateTablet(s,{wake:true});operate(s,"Lcutoff");operate(s,"Rcutoff");k.run(s,90);operate(s,"BeaconLtSwtch");k.press(s,"ExtPwrBtn");console.log(s.tablet.phase);operate(s,"BeaconLtSwtch");operate(s,"eng_mode");console.log("beacon+IGN",s.beacon,s.engineMode,s.tablet.phase,JSON.stringify(nextThing(s)));
