// Fast towards the runway without a clearance
import {kit,mk,hand,ground,ctl,dep,size,tow,line,view} from "./kit.mjs";
const {route,HOLD}=kit;
function drive(name,f,wet,steerer){
  const {s}=f;f.user=null;if(wet)dep.setWeather(s.departure,"rain");
  let cross=0,minNose=999,txt="";
  f.user=steerer;let clear=99,what="";
  mk.wait(f,240,x=>{const m=x.motion,[nu,nv]=size.pointOf(m,17.71);if(ground.beyondHolding(m)&&!cross)cross=m.groundSpeed;minNose=Math.min(minNose,nv);const c=ground.clearance(m,ground.solidsNow(m.furthest),4);if(c.metres<clear){clear=c.metres;what=c.what;}});
  const m=s.motion,[nu,nv]=size.pointOf(m,17.71),v=view.departureView(s);
  console.log(name,wet?"wet":"dry","crossed at m/s",cross.toFixed(1),"nose min v",minNose.toFixed(1),"stands u",m.u.toFixed(0),"v",m.v.toFixed(0),"nose",nu.toFixed(0),nv.toFixed(0),"trouble",m.trouble,"stage",s.departure.stage,"overran",m.overran,"clear",clear.toFixed(2),what,"|",v.title,"|",v.detail,"|",v.main?.label);
}
const along=x=>{if(!ctl.mayChoose(x))return;const m=x.motion;const at=line.nearestOnLine(size.noseWheelOf(m),route.pushEnd,HOLD),aim=tow.poseAt(route,Math.min(HOLD,at.way+25),{}),t=size.noseWheelOf(aim),n=size.noseWheelOf(m);const a=line.between(m.heading,at.way>HOLD-30?aim.heading:Math.atan2(t[1]-n[1],t[0]-n[0]));ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:1,brake:0});};
for(const wet of [false,true])drive("W straight from 1040",kit.byHand(1040),wet,along);
const north=x=>{const m=x.motion,a=line.between(m.heading,-Math.PI/2+ (m.u>1234?-.05:m.u<1232?.05:0));if(ctl.mayChoose(x))ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:1});};
for(const wet of [false,true])for(const v of [400,300,200])drive("CC north from v "+v,kit.byHand(300,{u:v>300?1250:1236,v,heading:-Math.PI/2}),wet,north);
