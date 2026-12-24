// Placed anywhere on the pavement at speeds that can be reached, hands random: is anything touched? node g.mjs seed runs maxspeed
import {kit,mk,hand,ground,ctl,dep,size,tow,line} from "./kit.mjs";
const {route,HOLD}=kit;const [,,sd="1",runs="300",top="15"]=process.argv;
let seed=+sd*104729;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},R=(a,b)=>a+(b-a)*rnd();
const base=kit.byHand(300);let n=0,hits=0,worst=[];const by={};
for(let i=0;i<+runs;i++){
  let p;do{const w=R(route.pushEnd,HOLD-20),q=tow.poseAt(route,w,{});p={u:q.u+R(-6,6),v:q.v+R(-6,6),heading:q.heading+R(-1.2,1.2)};}while(!hand.couldStand(p,600,false)||ground.clearance(p,ground.solidsNow(600),3).metres<3);
  const f=kit.byHand(600,{...p,speed:R(0,+top)}),{s}=f;f.user=null;s.motion.furthest=600;const start={...p,sp:s.motion.groundSpeed};if(rnd()<.3)dep.setWeather(s.departure,"rain");
  n++;let min=9,info=null;
  for(let k=0;k<12&&!(s.motion.trouble&&s.motion.groundSpeed===0);k++){
    ctl.askByHand(s,{steer:rnd()<.4?0:R(-1,1),power:rnd()<.7?1:0,brake:0});
    mk.wait(f,R(.5,6),x=>{const m=x.motion;if(m.groundSpeed===0)return;const c=ground.clearance(m,ground.solidsNow(m.furthest),3);if(c.metres<min){min=c.metres;info={what:c.what,u:+m.u.toFixed(1),v:+m.v.toFixed(1),h:+m.heading.toFixed(2),sp:+m.groundSpeed.toFixed(2),legs:ground.legsOnPavement(m),trouble:m.trouble,wet:s.departure.conditions.wet};}});
  }
  if(min<+(process.env.LIM||.49)){hits++;by[info.what+(min<=0?" touched":" <0.5")]=(by[info.what+(min<=0?" touched":" <0.5")]||0)+1;worst.push({min:+min.toFixed(2),...info,start});}
}
if(process.env.ALL){}
worst.sort((a,b)=>a.min-b.min||b.sp-a.sp);console.log("runs",n,"under 0.5 m",hits,by);console.log(worst.slice(0,8).map(x=>JSON.stringify(x)).join("\n"));
