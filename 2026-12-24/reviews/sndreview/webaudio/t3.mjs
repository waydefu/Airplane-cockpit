const S=process.env.A320_WORK+"/snd/";
const {onGroundPower}=await import(S+"tests/aircraft-kit.mjs");const {operate,advance}=await import(S+"src/sim.mjs");
for(const f of [1,4,16]){const s=onGroundPower();operate(s,"YellowPumpBtn");console.log(s.last,Object.keys(s.hydraulics).join());let on=0,seen=0;s.hydraulics.yellowElecPump=true;for(let t=0;t<60*4/f;t++){for(let k=0;k<f;k++){advance(s,.25);on+=s.hydraulics.ptuRunning*.25;}seen+=s.hydraulics.ptuRunning?1:0;}console.log("x"+f,"PTU sim seconds",on,"heard for real seconds about",on/f,"ticks",seen);}
