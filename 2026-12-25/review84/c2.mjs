// W: how far before the clearance
import {kit,mk,hand,ground,ctl,dep,size,tow,line,view} from "./kit.mjs";
const {route,HOLD}=kit;
const along=x=>{if(!ctl.mayChoose(x))return;const m=x.motion;const at=line.nearestOnLine(size.noseWheelOf(m),route.pushEnd,HOLD),aim=tow.poseAt(route,Math.min(HOLD,at.way+25),{}),t=size.noseWheelOf(aim),n=size.noseWheelOf(m);const a=line.between(m.heading,at.way>HOLD-30?aim.heading:Math.atan2(t[1]-n[1],t[0]-n[0]));ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:1,brake:0});};
for(const wet of [false,true])for(const from of [1040,700,400,130]){
  const f=kit.byHand(from),{s}=f;if(wet)dep.setWeather(s.departure,"rain");
  f.user=x=>{const m=x.motion;if(from<1040&&m.way<1040){kit.driver(x,{top:8});return;}along(x);};
  let cross=0,minNose=999,minMain=999,held=0;
  try{mk.until(f,x=>!["taxi","holding"].includes(x.departure.stage),900,x=>{const m=x.motion,[nu,nv]=size.pointOf(m,17.71);if(ground.beyondHolding(m)&&!cross)cross=m.groundSpeed;minNose=Math.min(minNose,nv);minMain=Math.min(minMain,m.v);});}catch(e){console.log(e.message.slice(0,80));}
  const v=view.departureView(s);console.log("from",from,wet?"wet":"dry","cross",(cross*1.944).toFixed(0),"kt; nose min v",minNose.toFixed(1),"main v",minMain.toFixed(1),s.departure.stage,s.motion.trouble,"overran",s.motion.overran,v.detail,Math.hypot(0,0));
}
