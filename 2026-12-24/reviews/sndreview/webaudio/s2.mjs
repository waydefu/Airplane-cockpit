import {make,wait,nodes,pose,initialState} from "./h.mjs";
const S=process.env.A320_WORK+"/snd/";
const kit=await import(S+"tests/aircraft-kit.mjs");const s=kit.withBothEngines();
const {LOOPS,SAMPLES}=await import(S+"src/audio-samples.mjs");const {BEDS}=await import(S+"src/audio-beds.mjs");
const {createPreparer}=await import(S+"src/audio-prepare.mjs");
console.log("on outside with both engines:");
for(const [n,l] of Object.entries(LOOPS))if(l.hear){const {level}=l.hear(s);if(level*l.place[1]>0)console.log(n,l.sample,(level*l.gain*l.place[1]).toFixed(3),l.from||"-");}
