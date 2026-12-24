// Turn round after the tractor has "gone", back towards stand 88: is the tractor that is drawn there solid?
import {kit,mk,hand,ground,ctl,dep,size,tow,line,view} from "./kit.mjs";
const {route}=kit;const p=tow.poseAt(route,388,{});console.log("at 388",p.u.toFixed(0),p.v.toFixed(0),(p.heading*57.3).toFixed(0));
// waypoints for the nose wheel [u,v]
const goal=(process.argv[2]||"1240,235 1243,250 1256,262").split(" ").map(x=>x.split(",").map(Number));
const f=kit.byHand(route.pushEnd),{s}=f;let i=-1;
f.user=x=>{
  if(!ctl.mayChoose(x)||x.motion.driver!=="hand")return;const m=x.motion;
  if(i<0){if(m.way<+(process.argv[3]||375)){kit.driver(x,{top:4});return;}i=0;}
  if(i>=goal.length){ctl.askByHand(x,{steer:0,power:0,brake:1});return;}
  const n=size.noseWheelOf(m),t=goal[i];if(Math.hypot(t[0]-n[0],t[1]-n[1])<4){i++;return;}
  const a=line.between(m.heading,Math.atan2(t[1]-n[1],t[0]-n[0]));ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:m.groundSpeed<2.2?.8:0,brake:m.groundSpeed>3?.3:0});
};
// drawn tractor: box 5.07 x 2.26 heading south at 1398,236, bar to 1398,227.6
const box=[[1396.87,233.5],[1399.13,233.5],[1399.13,238.5],[1396.87,238.5]];
const inside=(pt,poly)=>{let is=false;for(let a=0,b=poly.length-1;a<poly.length;b=a++){const [x1,y1]=poly[a],[x2,y2]=poly[b];if((y1>pt[1])!==(y2>pt[1])&&pt[0]<x1+(x2-x1)*(pt[1]-y1)/(y2-y1))is=!is;}return is;};
let hit=null,far=0,t=0;
mk.wait(f,400,x=>{t+=.02;const m=x.motion;if(hit||m.furthest<390)return;const o=ground.outlineAt(m);if(box.some(q=>inside(q,o))||o.some(q=>inside(q,box)))hit={t:t.toFixed(0),u:m.u.toFixed(1),v:m.v.toFixed(1),h:(m.heading*57.3).toFixed(0),sp:m.groundSpeed.toFixed(1),furthest:m.furthest.toFixed(0),trouble:m.trouble};});
const m=s.motion;console.log("waypoint",i,"stands",m.u.toFixed(1),m.v.toFixed(1),(m.heading*57.3%360).toFixed(0),"speed",m.groundSpeed.toFixed(2),"trouble",m.trouble,"furthest",m.furthest.toFixed(0),"HIT",hit);
console.log(view.departureView(s).title,"|",view.departureView(s).moving);
