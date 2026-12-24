// which loop is how loud at each moment: gain on its way to the ear, playback rate, lowpass
const R=process.argv[2]+"/src/",[A,M,sim,V]=await Promise.all(["audio-samples","mix-logic","sim","views-outside"].map(f=>import(R+f+".mjs")));
const op=(s,...ids)=>{for(const i of ids)sim.operate(s,i);return s;};
const ext=()=>op(sim.initialState(),"BatteryBtn1","BatteryBtn2","ExtPwrBtn"),apu=()=>{const s=op(ext(),"APUMasterBtn","APUStartBtn");sim.advance(s,70);return s;},packs=()=>{const s=op(apu(),"APUBleedBtn");sim.advance(s,10);return s;};
const eng=()=>{const s=packs();op(s,"LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn","ExtPwrBtn");s.externalConnected=false;s.engineMode=1;s.ground.services={};s.ground.startClearance=true;return s;};
const start=(t)=>{const s=eng();op(s,"Rcutoff");sim.advance(s,t);return s;},second=t=>{const s=start(70);op(s,"Lcutoff");sim.advance(s,t);return s;},idle=()=>{const s=second(70);op(s,"APUBleedBtn","APUMasterBtn");sim.advance(s,110);sim.advance(s,100);return s;};
const M1={"cold":sim.initialState(),"external power":ext(),"yellow pump+PTU":(()=>{const s=op(ext(),"YellowElecPump");sim.advance(s,8);return s;})(),"APU start 10 s":(()=>{const s=op(ext(),"APUMasterBtn","APUStartBtn");sim.advance(s,30);return s;})(),"APU start 30 s":(()=>{const s=op(ext(),"APUMasterBtn","APUStartBtn");sim.advance(s,50);return s;})(),"APU runs":apu(),"packs on":packs(),"start 2, 8 s":start(8),"start 2, 16 s":start(16),"start 2, 22 s (lit)":start(22),"start 2, 40 s":start(40),"start 1, 10 s (2 idle)":second(10),"both idle":idle(),
 "both idle, L1 open":(()=>{const s=idle();s.doors.L1=1;return s;})()};
const out=[];
const add=(name,s,ear,weather)=>{
  const place=ear?1:0,open=M.openness(s),l=[],st=A.readAudioState(s);
  for(const [n,r] of Object.entries(A.LOOPS)){
    let level,rate=1;
    if(r.hear){const h=r.hear(s);level=h.level*(r.leak&&!place?open:r.place[place]);rate=h.rate;}else level=A.ambientLevels(weather||"clear",12,place)[n];
    if(!(level>0))continue;const w=r.from?M.wayTo(r.from,ear,open):{gain:1,cutoff:20000,pan:0};
    l.push({loop:n,sample:r.sample,gain:level*r.gain*w.gain*(ear&&r.from?Math.SQRT1_2:1),rate,cutoff:w.cutoff});
  }
  if(st.apu!=="off"){const w=M.wayTo("apu",ear,open);l.push({loop:"APU",sample:"apu",gain:A.apuLevel(st.apuN)*w.gain*(ear?Math.SQRT1_2:1),rate:A.apuRate(st.apuN),cutoff:w.cutoff});}
  out.push({name,loops:l});
};
for(const [n,s] of Object.entries(M1))add(n,s,null);
const e=id=>{const p=[];V.writeOutsidePose(p,id,.46);return p.slice(0,6);};
add("cold, rain",M1.cold,null,"rain");add("both idle, rain",M1["both idle"],null,"rain");
add("outside front left: external power",M1["external power"],e("outFrontLeft"));add("outside front left: APU",(()=>{const s=apu();s.externalConnected=false;return s;})(),e("outFrontLeft"));
for(const id of ["outFrontLeft","outEngine","outTail"])add("outside "+id+": both idle",M1["both idle"],e(id));
add("outside front left: start 2, 16 s",M1["start 2, 16 s"],e("outFrontLeft"));
console.log(JSON.stringify(out));
