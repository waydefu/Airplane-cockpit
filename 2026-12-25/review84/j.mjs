// Accepted hand-overs from random places, then disturbed: halt/resume, save/load, rain. Does the demonstration leave the pavement or come close?
import {kit,mk,hand,ground,ctl,dep,size,tow,line,save} from "./kit.mjs";
const {route,HOLD}=kit;const [,,sd="1",runs="200",dist="halt",where="any"]=process.argv;
let seed=+sd*104729;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},R=(a,b)=>a+(b-a)*rnd();
let acc=0,ref={},off=0,close=0,fail=0,ms=0;const ex=[];
for(let i=0;i<+runs;){
  let p,w=0;const lu=where==="line";
  do{if(where==="any")p={u:R(0,1541),v:R(95,430),heading:R(-Math.PI,Math.PI)};else{w=lu?R(HOLD,route.end-30):R(route.pushEnd,HOLD-5);const q=tow.poseAt(route,w,{});p={u:q.u+R(-10,10),v:q.v+R(-10,10),heading:q.heading+R(-1.5,1.5)};}}while(!hand.couldStand(p,600,lu));
  const f=kit.byHand(lu?w:600,{...p,speed:rnd()<.4?0:R(0,8),noseWheel:R(-1.2,1.2),stage:lu?"liningUp":"taxi"}),{s}=f;f.user=null;s.motion.furthest=Math.max(600,w);if(rnd()<.3&&dist!=="rain")dep.setWeather(s.departure,"rain");
  line.nearestOnLine(size.noseWheelOf(s.motion),lu?HOLD:route.pushEnd,s.motion.goal);
  const m0={...p,sp:s.motion.groundSpeed,nw:s.motion.noseWheel};i++;
  const t0=performance.now(),ans=ctl.chooseProgram(s);ms=Math.max(ms,performance.now()-t0);
  if(s.motion.driver!=="join"){const k=ans.slice(8,26);ref[k]=(ref[k]||0)+1;continue;}
  acc++;const c0=ground.clearance(s.motion,ground.solidsNow(700),3).metres;let min=9,legs=3,what="",at=null,k=0;
  const chk=x=>{if(++k%4)return;const m=x.motion,l=ground.legsOnPavement(m),c=ground.clearance(m,ground.solidsNow(m.furthest),3);if(l<legs){legs=l;at??={u:m.u.toFixed(1),v:m.v.toFixed(1)};}if(c.metres<min){min=c.metres;what=c.what;}};
  try{
    for(let j=0;j<3&&dist!=="none";j++){mk.wait(f,R(.5,12),chk);
      if(dist==="halt"){dep.haltTaxi(s);mk.wait(f,R(1,12),chk);dep.resumeTaxi(s);}
      if(dist==="load"){const raw=JSON.parse(JSON.stringify(s));save.restoreDeparture(s,raw,[]);dep.setWeather(s.departure,raw.departure.conditions.id);dep.resumeTaxi(s);}
      if(dist==="rain")dep.setWeather(s.departure,rnd()<.5?"rain":"clear");
      if(!ctl.mayChoose(s))break;}
    mk.until(f,x=>x.departure.stage===(lu?"lineUp":"holding")||x.departure.stage==="lineUp"||x.motion.trouble==="astray"||x.departure.stage==="askLineUp",700,chk);
    if(s.motion.trouble==="astray"){fail++;ex.push(["astray",m0]);}
  }catch(e){fail++;ex.push([e.message.slice(0,60),m0,{u:s.motion.u,v:s.motion.v,sp:s.motion.groundSpeed}]);}
  if(legs<3){off++;ex.push(["off pavement",legs,at,m0]);}
  if(min<Math.min(c0,1.5)-.05){close++;ex.push(["close",min.toFixed(2),what,"before",c0.toFixed(2),m0]);}
}
console.log(dist,where,"runs",runs,"accepted",acc,"off pavement",off,"closer than 1.5 m",close,"not arrived/astray",fail,"slowest answer ms",ms.toFixed(0),ref);
for(const e of ex.slice(0,6))console.log(JSON.stringify(e));
