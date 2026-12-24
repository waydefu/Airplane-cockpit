const root=process.argv[2];const sim=await import(root+"/src/sim.mjs");
function log(name,s,T,acts={}){let last=false,on=0,longest=0,cur=0,st=[];for(let t=0;t<T;t+=.25){for(const f of [acts[t]].flat())if(f)typeof f==="string"?sim.operate(s,f):f(s);sim.advance(s,.25);const r=s.hydraulics.ptuRunning;if(r){on+=.25;cur+=.25;longest=Math.max(longest,cur);if(!last)st.push(t);}else cur=0;last=r;}
 console.log(name,"on",on,"longest",longest,"bursts",st.length,st.slice(0,12).join(" "),"psi",JSON.stringify(s.hydraulics.psi),"needsTick",sim.needsTick(s));return s;}
const op=(s,...i)=>{for(const x of i)sim.operate(s,x);return s;},adv=(s,t)=>{for(let i=0;i<t;i+=.25)sim.advance(s,.25);return s;};
const ext=()=>adv(op(sim.initialState(),"BatteryBtn1","BatteryBtn2","ExtPwrBtn"),3);
log("yellow pump",ext(),150,{0:"YellowElecPump",100:"YellowElecPump"});
log("yellow pump, flaps 2 at 20 s",ext(),100,{0:"YellowElecPump",20:s=>{s.flapLever=2;}});
const s=adv(op(ext(),"APUMasterBtn","APUStartBtn"),72);op(s,"APUBleedBtn","LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn");s.engineMode=1;s.ground.services={};s.ground.startClearance=true;adv(s,5);
log("engine 2, then 1",s,170,{0:"Rcutoff",70:"Lcutoff"});
log("green eng pump off",s,60,{0:"GreenEngPump2"});
