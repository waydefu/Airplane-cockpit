// Only pad input from the end of the push-back: which drawn things at stand 88 are driven through?
import {kit,mk,ground,ctl,dep,size,tow,line,view} from "./kit.mjs";import {objects} from "./objs.mjs";
const {route}=kit;const goal=process.argv[2].split(" ").map(x=>x.split(",").map(Number));const from=+process.argv[3]||0;
const f=kit.byHand(route.pushEnd),{s}=f;let i=from?-1:0,t=0;console.log("start u",s.motion.u.toFixed(0),"v",s.motion.v.toFixed(0),"stage",s.departure.stage);
f.user=x=>{if(!ctl.mayChoose(x)||x.motion.driver!=="hand")return;const m=x.motion;if(i<0){if(m.way<from){kit.driver(x,{top:4});return;}i=0;}
  if(i>=goal.length){ctl.askByHand(x,{steer:0,power:0,brake:1});return;}const n=size.noseWheelOf(m),q=goal[i];if(Math.hypot(q[0]-n[0],q[1]-n[1])<4){i++;return;}
  const a=line.between(m.heading,Math.atan2(q[1]-n[1],q[0]-n[0]));ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:m.groundSpeed<2.2?.8:0,brake:m.groundSpeed>3?.3:0});};
const inside=(pt,poly)=>{let is=false;for(let a=0,b=poly.length-1;a<poly.length;b=a++){const [x1,y1]=poly[a],[x2,y2]=poly[b];if((y1>pt[1])!==(y2>pt[1])&&pt[0]<x1+(x2-x1)*(pt[1]-y1)/(y2-y1))is=!is;}return is;};
const hit={};mk.wait(f,+process.argv[4]||300,x=>{t+=.02;const m=x.motion,o=ground.outlineAt(m);for(const b of objects){if(/tractor$|bar$/.test(b.id)&&m.furthest<390)continue;if(!hit[b.id]&&inside([b.u,b.v],o))hit[b.id]=`t=${t.toFixed(0)}s a/c at ${m.u.toFixed(0)},${m.v.toFixed(0)} hdg ${(m.heading*57.3%360).toFixed(0)} ${m.groundSpeed.toFixed(1)} m/s trouble="${m.trouble}"`;}});
const m=s.motion;console.log("ends at",m.u.toFixed(1),m.v.toFixed(1),"waypoint",i,"trouble",m.trouble,"furthest",m.furthest.toFixed(0));console.log(hit);
