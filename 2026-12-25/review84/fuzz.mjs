// Random user. node fuzz.mjs seed runs mode
import {kit,mk,hand,ground,join,line,ctl,dep,view,mot,time,size,tow,tv,save} from "./kit.mjs";
const {route,HOLD}=kit;const [,,seed0="1",runs="100",mode="mixed"]=process.argv;
let seed=+seed0*7919+17;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
const stats={runs:0,nan:0,contact:0,minClear:99,joinOff:0,joinClose:0,runway:0,maxBeyondW:0,maxBeyondCC:0,jump:0,notArrived:0,refused:{},joined:0,trouble:{},maxSpeed:0,stages:{}};
const worst={};const note=(k,v,info)=>{if(!(k in worst)||v>worst[k].v)worst[k]={v,info};};
for(let r=0;r<+runs;r++){
  const stage=rnd()<.8?"taxi":"liningUp",lo=stage==="taxi"?route.pushEnd:HOLD,hi=stage==="taxi"?HOLD-5:route.end-5;
  const f=kit.byHand(R(lo,hi),{stage,speed:rnd()<.5?0:R(0,8)}),{s}=f;f.user=null;
  if(rnd()<.3)dep.setWeather(s.departure,"rain");
  let last={...s.motion},skipJump=false,lastDriver="",log=[],t=0;
  const check=x=>{const m=x.motion;t+=.02;
    for(const k of ["u","v","heading","noseWheel","groundSpeed","way","airspeed","accel"])if(!Number.isFinite(m[k])){stats.nan++;throw Error("NaN "+k);}
    const j=Math.hypot(m.u-last.u,m.v-last.v);if(j>Math.max(m.groundSpeed,last.groundSpeed)*.0205+.002&&!skipJump){stats.jump++;note("jump",j,{r,t,driver:m.driver,way:m.way});}skipJump=false;
    last={u:m.u,v:m.v,groundSpeed:m.groundSpeed};stats.maxSpeed=Math.max(stats.maxSpeed,m.groundSpeed);
    if(m.trouble)stats.trouble[m.trouble]=(stats.trouble[m.trouble]||0)+1;
    if(m.driver==="join"&&m.trouble==="astray"){stats.astray=(stats.astray||0)+1;}
    if(Math.round(t*50)%5===0){
      const l=ground.legsOnPavement(m),c=ground.clearance(m,ground.solidsNow(m.furthest),4);
      if(c.metres<=0){stats.contact++;note("contact",m.groundSpeed,{r,t:+t.toFixed(1),what:c.what,u:m.u,v:m.v,driver:m.driver,legs:l,trouble:m.trouble});}
      if(c.metres<stats.minClear){stats.minClear=c.metres;stats.minAt={r,what:c.what,driver:m.driver,legs:l,u:m.u,v:m.v,sp:m.groundSpeed};}
      if(m.driver==="join"){if(l<3){stats.joinOff++;note("joinOff",stats.joinOff,{r,t,u:m.u,v:m.v,way:m.way,log:log.slice(-6)});}if(c.metres<1.5){stats.joinClose++;note("joinClose",4-c.metres,{r,t,what:c.what,u:m.u,v:m.v,log:log.slice(-6)});}}
      if(m.goal<=HOLD+1e-6){const [nu,nv]=size.pointOf(m,17.71);const b=ground.beyondHolding(m);
        if(b==="W"){const d=-tow.leftToHolding(nu,nv);stats.maxBeyondW=Math.max(stats.maxBeyondW,d);note("W",d,{r,t,u:m.u,v:m.v});}
        if(b==="CC")note("CC",89.2-nv,{r,t,u:m.u,v:m.v});
        if(Math.min(nv,m.v)<30){stats.runway++;note("runway",30-Math.min(nv,m.v),{r,t,u:m.u,v:m.v,sp:m.groundSpeed,start:log[0]});}}
    }
  };
  try{
    let joinedOk=false;
    for(let k=0;k<Math.floor(R(3,40));k++){
      const what=rnd();
      if(what<.55){const a={steer:rnd()<.3?0:R(-1,1),power:rnd()<.6?R(.2,1):0,brake:rnd()<.12?R(0,1):0,begins:true};log.push(["ask",JSON.stringify(a)]);
        if(!s.departure.byHand&&rnd()<.5){ctl.chooseHand(s);log.push(["hand"]);}
        ctl.askByHand(s,a);mk.wait(f,R(.3,mode==="fast"?25:8),check);}
      else if(what<.75){const d=R(3,30);log.push(["follow",d]);if(!s.departure.byHand)ctl.chooseHand(s);const top=R(3,9);f.user=x=>{if(ctl.mayChoose(x)&&x.departure.byHand)kit.driver(x,{top});};mk.wait(f,d,check);f.user=null;}
      else if(what<.88){if(ctl.steersByHand(s)){const m0={...s.motion},w=ctl.chooseProgram(s);log.push(["program",w.slice(0,20),s.departure.stage]);if(s.motion.driver==="join")stats.joined++;else stats.refused[w.slice(9,24)]=(stats.refused[w.slice(9,24)]||0)+1;mk.wait(f,R(.1,60),check);}}
      else if(what<.92){dep.haltTaxi(s);log.push(["halt"]);mk.wait(f,R(.5,8),check);dep.resumeTaxi(s);}
      else if(what<.96){if(s.motion.groundSpeed===0&&ctl.steersByHand(s)){log.push(["tow"]);skipJump=true;ctl.towBack(s);mk.wait(f,1,check);}}
      else{ // save and load
        log.push(["load"]);const raw=JSON.parse(JSON.stringify(s)),dropped=[];save.restoreDeparture(s,raw,dropped);dep.setWeather(s.departure,raw.departure.conditions.id);if(dropped.length)log.push(dropped),stats.dropped=(stats.dropped||0)+1;skipJump=true;dep.resumeTaxi(s);mk.wait(f,1,check);}
      view.departureView(s);time.timeLimits(s);time.needsFrames(s);
      if(!ctl.mayChoose(s))break;
    }
    // at the end back to the program
    f.user=mk.follower();
    if(ctl.mayChoose(s)){
      if(s.departure.stoppedByUser)dep.resumeTaxi(s);
      if(ctl.steersByHand(s)){ctl.askByHand(s,{steer:0,power:0,brake:1});mk.wait(f,30,check);log.push(["END program",s.departure.stage]);let w=ctl.chooseProgram(s);if(s.motion.driver==="hand"){stats.refusedEnd=(stats.refusedEnd||0)+1;log.push(["refused",w]);skipJump=true;ctl.towBack(s);w=ctl.chooseProgram(s);if(s.motion.driver==="hand"){stats.afterTow=(stats.afterTow||0)+1;note("afterTow",1,{r,w,way:s.motion.way});}}}
      else ctl.chooseProgram(s);
      try{mk.until(f,x=>x.departure.stage==="lineUp"||x.motion.trouble==="astray",900,check);}catch(e){if(/NaN/.test(e.message))throw e;stats.notArrived++;note("notArrived",stats.notArrived,{r,e:e.message,way:s.motion.way,sp:s.motion.groundSpeed,driver:s.motion.driver,trouble:s.motion.trouble,halted:s.motion.halted,log:log.slice(-6)});}
      if(s.motion.trouble==="astray")note("astrayEnd",1,{r,log:log.slice(-6)});
    }
  }catch(e){stats.err=(stats.err||0)+1;note("err",1,{r,e:e.stack.slice(0,400),log:log.slice(-5)});}
  stats.runs++;stats.stages[s.departure.stage]=(stats.stages[s.departure.stage]||0)+1;
}
console.log(JSON.stringify(stats,null,1));console.log(JSON.stringify(worst,null,1));
