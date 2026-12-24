import {kit,mk,hand,ground,join,line,ctl,dep,view,mot,time,size,tow,tv} from "./kit.mjs";
const {route}=kit;
console.log("pushEnd",route.pushEnd,"hold",route.hold,"end",route.end);
for(const d of [40,30,20,10,0]){const p=tow.poseAt(route,route.hold-d,{});const nw=size.noseWheelOf(p);const at=line.nearestOnLine(nw,route.hold,route.end);
 console.log("hold-",d,"u",p.u.toFixed(1),"v",p.v.toFixed(1),"head°",(p.heading*57.3).toFixed(1),"nw°",(p.noseWheel*57.3).toFixed(1),"nose",nw.map(x=>x.toFixed(1)),"on part from hold: way-hold",(at.way-route.hold).toFixed(1),"off",at.off.toFixed(1),"dir°",(at.direction*57.3).toFixed(1));}
console.log(line.noseLine().turns.map(t=>[t.from.toFixed(0),t.to.toFixed(0),t.side].join()).join(" | "));
// time per sim second
const f=kit.byHand();let t=performance.now();mk.wait(f,60);console.log("ms per 60 s",performance.now()-t);
t=performance.now();ctl.askByHand(f.s,{power:1});mk.wait(f,60);console.log("ms per 60 s moving",performance.now()-t,f.s.motion.groundSpeed,f.s.motion.trouble);
