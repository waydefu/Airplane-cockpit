const T=process.env.A320_WORK+"/tab/";
const {operate,operateTablet,requestService,initialState,readouts}=await import(T+"src/sim.mjs");
const {nextStep}=await import(T+"src/guide.mjs");
const {nextThing}=await import(T+"src/tablet-flight-logic.mjs");
const {operateDoor}=await import(T+"src/sim.mjs");
const k=await import(T+"tests/aircraft-kit.mjs");
const {PUMP_BUTTONS}=await import(T+"src/controls-fuel.mjs");
const nt=s=>JSON.stringify(nextThing(s));
const say=(s,t)=>console.log(t,"|",s.tablet.phase,s.tablet.page,s.tablet.part,"|",nt(s),"| guide:",nextStep(s)?.waiting?"(wait)":"",nextStep(s)?.text);
console.log("### F1");
let s=k.withBothEngines();operateTablet(s,{wake:true});operate(s,"Lcutoff");operate(s,"Rcutoff");k.run(s,120);
for(let i=0;i<12&&nextThing(s).go;i++){operate(s,nextThing(s).go.id);k.run(s,3)}
say(s,"list done");
console.log(s.apuMaster,s.apuBleed,s.externalPower,s.externalConnected,s.batteries,s.ir);
if(s.apuBleed)operate(s,"APUBleedBtn");if(s.apuMaster)operate(s,"APUMasterBtn");if(s.externalPower)operate(s,"ExtPwrBtn");k.run(s,400);
for(const [i,b] of s.batteries.entries())if(b)operate(s,"BatteryBtn"+(i+1));
while(s.engineMode!==0)operate(s,"eng_mode",s.engineMode>0?-1:1);
say(s,"all off "+readouts(s).power);
let l="";for(let i=0;i<900;i++){const st=nextStep(s);if(!st||s.engineMasters[1])break;const t=s.tablet.phase+nextThing(s).value+st.text.replace(/\d+%/,"");if(t!==l)say(s,"");l=t;st.waiting?k.run(s,2):k.follow(s,st)}
console.log("### F2");
s=initialState();operateTablet(s,{wake:true});let n=0;
for(;n<4000;n++){const st=nextStep(s);if(!st)break;st.waiting?k.run(s,1):k.follow(s,st)}
k.run(s,60);say(s,"guide end");console.log("lever",s.flapLever,s.flaps,s.slats,"apu",s.apuMaster,"ext",s.externalPower,s.externalConnected);
operate(s,"Lcutoff");operate(s,"Rcutoff");
for(let t=0;t<=60;t+=5){console.log(t,nt(s),s.engines.map(e=>e.phase+e.n2.toFixed(0)).join());k.run(s,5)}
for(let i=0;i<10;i++){const g=nextThing(s).go;if(!g||g.id==="FlapsLever")break;operate(s,g.id)}
say(s,"before flaps");for(let i=0;i<4&&s.flapLever;i++)console.log(operate(s,"FlapsLever",-1));
k.run(s,300);say(s,"300s");console.log(s.flapLever,s.flaps,s.slats,s.hydraulics.psi,readouts(s).power);
console.log(operate(s,"FlapsLever"));operate(s,"FlapsLever",-1);
// ordinary: retract flaps while engines run then
console.log("### F4");
s=k.withApuBleed();k.press(s,...k.IR_KNOBS,...PUMP_BUTTONS);operateTablet(s,{wake:true});requestService(s,"stairs");k.run(s,60);say(s,"stairs in");
requestService(s,"clearance");l="";for(let t=0;t<120;t++){const v=nt(s)+"|"+nextStep(s)?.text;if(v!==l)console.log(t,s.tablet.phase,v);l=v;k.run(s,.5)}
console.log("### F5");
s=k.withApuBleed();operateTablet(s,{wake:true});requestService(s,"stairs");k.run(s,60);operate(s,"eng_mode");console.log(s.engineMode,operate(s,"Rcutoff"));for(const t of [5,40,60]){k.run(s,t);say(s,s.engines[1].phase)}
console.log("5b",operate(s,"Lcutoff"));k.run(s,90);say(s,s.engines[0].phase);operate(s,"Lcutoff");say(s,"L off, stairs present");operate(s,"Rcutoff");k.run(s,60);say(s,"both off, stairs");
