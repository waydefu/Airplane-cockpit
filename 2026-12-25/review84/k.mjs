import {kit,mk,ground,ctl,dep,size,tow,line,join} from "./kit.mjs";
const {route,HOLD}=kit;const p={u:1386.5365474850405,v:367.14519732864574,heading:-1.6482150253315848};
for(const wet of [false,true])for(const swap of [0,1]){
const f=kit.byHand(600,{...p,speed:0,noseWheel:1.0118123771622776}),{s}=f;f.user=null;s.motion.furthest=600;if(wet)dep.setWeather(s.departure,"rain");
console.log("wet",wet,"swap",swap,ctl.chooseProgram(s),s.motion.driver);if(s.motion.driver!=="join")continue;
let min=9,info,t=0;const chk=x=>{t+=.02;const m=x.motion,c=ground.clearance(m,ground.solidsNow(600),4);if(c.metres<min){min=c.metres;info={t:t.toFixed(1),what:c.what,u:m.u.toFixed(1),v:m.v.toFixed(1),h:(m.heading*57.3).toFixed(0),sp:m.groundSpeed.toFixed(2),nw:(m.noseWheel*57.3).toFixed(0)};}};
if(swap){mk.wait(f,5,chk);dep.setWeather(s.departure,"rain");}
mk.wait(f,120,chk);console.log(min.toFixed(2),info);
}
