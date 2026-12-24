const R=process.env.A320_WORK+"/snd/";
const {wayTo,SOURCES,shade,FIRST_EAR}=await import(R+"src/mix-logic.mjs");
const {outsideViews,writeOutsidePose}=await import(R+"src/views-outside.mjs");
const db=v=>(20*Math.log10(v)).toFixed(1);
for(const a of [.46,1.6,2.16])for(const id of Object.keys(outsideViews)){const e=[];writeOutsidePose(e,id,a);const ear=e.slice(0,6);
 console.log(a,id,ear.map(v=>v.toFixed(1)).join(),Object.keys(SOURCES).map(n=>n+" "+wayTo(n,ear).gain.toFixed(2)+"/"+db(wayTo(n,ear).gain)).join(" "),"shade2",shade(SOURCES.engine2.at,ear).toFixed(1));}
const kit=await import(R+"tests/aircraft-kit.mjs");const sim=await import(R+"src/sim.mjs");
function trace(name,s,f,secs){let on=0,seg=[];f(s);let was=s.hydraulics.ptuRunning,t0=0;for(let t=.25;t<=secs;t+=.25){sim.advance(s,.25);const r=s.hydraulics.ptuRunning;if(r)on+=.25;if(r!==was){seg.push((r?"on ":"off ")+t);was=r;}}
 console.log(name,"ptu on",on,seg.length>14?seg.length+" changes "+seg.slice(0,8).join():seg.join(),JSON.stringify(s.hydraulics.psi),"flaps",s.flaps,s.slats,"tick",sim.needsTick(s));}
let s=kit.withBothEngines();trace("green eng pump off",s,s=>kit.press(s,"GreenEngPump2"),60);trace(" flaps",s,s=>s.flapLever=2,40);trace(" green pump off & spoiler",s,s=>s.speedBrakeLever=1,20);
s=kit.withBothEngines();trace("both pumps y off",s,s=>kit.press(s,"YellowEngPump"),60);
s=kit.withBothEngines();trace("shut eng1, park brake on",s,s=>{s.engineMasters[0]=false;},120);
s=kit.onGroundPower();trace("yellow+PTU",s,s=>kit.press(s,"YellowElecPump"),30);trace(" cargo",s,s=>sim.operateDoor(s,"cargoFwd"),150);trace(" flaps full",s,s=>s.flapLever=4,60);trace(" ptu off",s,s=>kit.press(s,"PTU2"),30);trace(" ptu on",s,s=>kit.press(s,"PTU2"),30);
trace(" speed brake",s,s=>s.speedBrakeLever=1,30);trace(" pump off",s,s=>kit.press(s,"YellowElecPump"),30);
s=kit.withEngine2();trace("eng2 then master1",s,s=>{},1);kit.press(s,"ParkBrk");trace("park off",s,s=>{},20);kit.press(s,"ParkBrk");trace("park on",s,s=>{},30);
