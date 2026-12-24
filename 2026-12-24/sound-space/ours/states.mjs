const {initialState,operate,advance,selectPosition,operateDoor,requestService}=await import(process.env.A320_WORK+"/step7/src/sim.mjs");
const run=(s,t)=>{for(let i=0;i<t;i+=.25)advance(s,.25);};
export function start(){const s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])operate(s,id);run(s,2);return s;}
const s=start();console.log(operate(s,"APUMasterBtn"),operate(s,"APUStartBtn"));run(s,70);console.log(s.apu.phase,s.apuN);
console.log(operate(s,"APUBleedBtn"));run(s,15);
console.log(operateDoor(s,"L1"),operateDoor(s,"cargoAft"));run(s,40);console.log(s.doors);
console.log(selectPosition(s,"eng_mode",2),operate(s,"Rcutoff"));run(s,1);console.log(s.engines[1].phase,s.ground);
for(let i=0;i<12;i++){run(s,8);console.log(i*8+9,s.engines[1].phase,s.engines[1].n2.toFixed(1),s.engines[1].n1.toFixed(1),s.doors.L1,s.packs,s.bleedPsi);}
console.log(operate(s,"Lcutoff"));run(s,100);console.log(s.engines.map(e=>e.phase),s.doors);
