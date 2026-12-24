const {CONTROLS,controlById}=await import(process.argv[2]+"/src/controls.mjs");
const {clickFor}=await import(process.argv[2]+"/src/audio-samples.mjs");
const m={};
for(const c of (Array.isArray(CONTROLS)?CONTROLS:Object.values(CONTROLS)))(m[clickFor(c.id)]??=[]).push(c.id+"("+(c.name||c.label||"")+")");
console.log(JSON.stringify(m,null,1));
