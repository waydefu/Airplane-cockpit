const T=process.env.A320_WORK+"/tab/";
const {operate,operateTablet,requestService,initialState}=await import(T+"src/sim.mjs");
const {nextStep}=await import(T+"src/guide.mjs");
const {tabletView}=await import(T+"src/tablet-logic.mjs");
const {nextThing}=await import(T+"src/tablet-flight-logic.mjs");
const k=await import(T+"tests/aircraft-kit.mjs");
const dot=s=>{const v=tabletView(s);return [s.tablet.phase,v.title,"chosen",s.tablet.chosen,"dot:",v.tabs.filter(t=>t.now&&!t.current).map(t=>t.title).join()||"none"].join(" ")};
let s=k.withBothEngines();operateTablet(s,{wake:true});console.log(dot(s));operateTablet(s,{part:1,title:""});console.log("flip",dot(s));
operate(s,"Lcutoff");operate(s,"Rcutoff");console.log("engines off",dot(s));
// chosen page becomes the phase page
s=k.onGroundPower();operateTablet(s,{wake:true});operateTablet(s,{page:"departure",title:""});k.clearToStart(s);console.log("departure chosen, start",dot(s));
// fault: air lost
s=k.withApuBleed();k.clearToStart(s);k.press(s,"BeaconLtSwtch","eng_mode","Rcutoff");k.run(s,8);operate(s,"APUBleedBtn");k.run(s,20);
console.log("fault",s.engines[1].fault,nextStep(s)?.text,"=>",JSON.stringify(nextThing(s)));operate(s,"APUBleedBtn");k.run(s,20);console.log("bleed on again",s.engines[1].fault,nextStep(s)?.text,"=>",JSON.stringify(nextThing(s)));
// second start after shutdown: beacon
s=k.align(k.withBothEngines());operateTablet(s,{wake:true});operate(s,"Lcutoff");operate(s,"Rcutoff");k.run(s,90);
const log=()=>console.log(dot(s),"|",nextThing(s).value,JSON.stringify(nextThing(s).go),"| guide",nextStep(s)?.text);log();
operate(s,"BatteryBtn1");operate(s,"BatteryBtn2");log();
let l="";for(let i=0;i<400;i++){const st=nextStep(s);if(!st||s.engineMasters[1])break;const t=nextThing(s).value+st.text.replace(/\d+%/,"");if(t!==l)log();l=t;st.waiting?k.run(s,2):k.follow(s,st)}
// catering only, cold and dark
s=initialState();operateTablet(s,{wake:true});requestService(s,"catering");console.log("catering",dot(s),nextThing(s).value);
