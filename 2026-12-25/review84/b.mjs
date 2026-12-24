// Hand over to the program while waiting at the holding position, from odd headings
import {kit,mk,hand,ground,join,line,ctl,dep,view,mot,time,size,tow,tv} from "./kit.mjs";
const {route,HOLD}=kit;
let bad=0,n=0;
for(const back of [28,15,5])for(const side of [-6,0,6])for(const turned of [-3,-2.4,-1.6,-1.2,-.8,-.4,0,.4,.8,1.2,1.6,2.4,3]){
  const pose=tow.poseAt(route,HOLD-back,{}),nose=size.noseWheelOf(pose),h=pose.heading+turned;
  const nu=nose[0]-Math.sin(pose.heading)*side,nv=nose[1]+Math.cos(pose.heading)*side;
  const u=nu-Math.cos(h)*size.WHEELBASE,v=nv-Math.sin(h)*size.WHEELBASE;
  if(!hand.couldStand({u,v,heading:h},HOLD-back,false))continue;
  const f=kit.byHand(HOLD-back,{u,v,heading:h}),{s}=f;
  ctl.askByHand(s,{brake:1});mk.wait(f,1);ctl.askByHand(s,{brake:0});mk.wait(f,1);
  if(s.departure.stage!=="holding"&&s.departure.stage!=="askLineUp"){continue;}
  n++;
  const w=dep.stageOf(s).id,ans=ctl.chooseProgram(s);
  let min=3,clear=99,moved=0,jump=0,last=[s.motion.u,s.motion.v],end="";
  try{mk.until(f,x=>x.departure.stage==="lineUp"||x.motion.trouble==="astray",500,x=>{const m=x.motion;const l=ground.legsOnPavement(m);if(l<min)min=l;const c=ground.clearance(m,ground.solidsNow(m.furthest),5).metres;clear=Math.min(clear,c);jump=Math.max(jump,Math.hypot(m.u-last[0],m.v-last[1]));last=[m.u,m.v];});end=s.departure.stage+" "+s.motion.trouble;}catch(e){end="ERR "+e.message.slice(0,80);}
  if(min<3||clear<.5||s.motion.trouble)bad++,console.log({back,side,turned,w,ans,minLegs:min,clear:+clear.toFixed(2),end});
}
console.log("tried",n,"bad",bad);
