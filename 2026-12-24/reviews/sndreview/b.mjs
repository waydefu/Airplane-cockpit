for(const R of [process.env.A320_WORK+"/sndreview/main/",process.env.A320_WORK+"/snd/"]){
const kit=await import(R+"tests/aircraft-kit.mjs"),sim=await import(R+"src/sim.mjs"),ewd=await import(R+"src/displays-ewd-logic.mjs");
const go=(s,n)=>{let on=0;for(let t=0;t<n;t+=.25){sim.advance(s,.25);if(s.hydraulics.ptuRunning)on+=.25;}return "ptu "+on+"/"+n+" s, "+JSON.stringify(s.hydraulics.psi)+" memo "+ewd.ewdModel(s).memo.includes("HYD PTU");};
let s=kit.withBothEngines();kit.press(s,"GreenEngPump2");console.log(R.slice(-6),"ENG1 pump off:",go(s,60));kit.press(s,"PTU2");console.log("  then PTU off:",go(s,30));
s=kit.onGroundPower();kit.press(s,"YellowElecPump");go(s,30);for(let i=0;i<2;i++){sim.selectPosition(s,"SpdBrk",2);console.log("  spd brk full",go(s,5));sim.selectPosition(s,"SpdBrk",0);console.log("  ret",go(s,5));}
}
