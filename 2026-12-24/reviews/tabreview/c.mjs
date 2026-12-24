const T=process.env.A320_WORK+"/tab/";
const {operate,operateTablet,requestService}=await import(T+"src/sim.mjs");
const {nextStep}=await import(T+"src/guide.mjs");
const {nextThing}=await import(T+"src/tablet-flight-logic.mjs");
const {tabPlaces}=await import(T+"src/tablet-kit-logic.mjs");const {PAGES}=await import(T+"src/tablet-logic.mjs");
const k=await import(T+"tests/aircraft-kit.mjs");
console.log(tabPlaces(PAGES).map(p=>Math.round(p.w)));
let s=k.withApuBleed();k.press(s,...k.IR_KNOBS);const {PUMP_BUTTONS}=await import(T+"src/controls-fuel.mjs");k.press(s,...PUMP_BUTTONS);k.clearToStart(s);k.press(s,"BeaconLtSwtch","eng_mode","Rcutoff");k.run(s,8);operate(s,"APUBleedBtn");
const p=t=>console.log(t,s.engines[1].fault,"| guide:",nextStep(s)?.text,"|",JSON.stringify(nextThing(s)));
k.run(s,20);p("lost");operate(s,"APUBleedBtn");k.run(s,20);p("bleed back");operate(s,"Rcutoff");p("off");k.run(s,20);p("later");
// starter refusal etc
s=k.withApuBleed();k.press(s,...k.IR_KNOBS,...PUMP_BUTTONS);operate(s,"XbleedKnb");k.clearToStart(s);
