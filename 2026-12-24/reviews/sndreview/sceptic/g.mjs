const R=process.env.A320_WORK+"/snd/src/";const m=await import(R+"mix-logic.mjs"),v=await import(R+"views-outside.mjs");
const all=[];for(const id of Object.keys(v.outsideViews))for(const a of [.46,1.6,2.16]){const e=[];v.writeOutsidePose(e,id,a);for(const n of Object.keys(m.SOURCES))all.push([m.wayTo(n,e.slice(0,6)).gain,n,id,a]);}
console.log(all.sort((a,b)=>b[0]-a[0]).slice(0,5));
