import {kit,mk,ground,ctl,dep,size,tow,line,join,hand} from "./kit.mjs";const {route,HOLD}=kit;
// 1. the trial's own path (copied loop of whyNotJoin) beside the real one, same start
const p={u:1424.9778790532146,v:331.8763911980204,heading:1.8851281041351209};
const mkf=()=>{const f=kit.byHand(600,{...p,speed:0,noseWheel:0});f.user=null;f.s.motion.furthest=600;return f;};
{const t={...mkf().s.motion},{limits}=tow.ourRoute(),T=tow.TAXI_SPEEDS;let out=[];
 for(let k=0;k<700;k++){const at=line.nearestOnLine(size.noseWheelOf(t),route.pushEnd,t.goal),a=join.angleTo(t,at),left=t.goal-at.way;
  const top=Math.min(tow.speedLimitAt(route,limits,at.way),Math.sqrt(2*T.brake*left),Math.sqrt(T.sideways*size.WHEELBASE/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.sin(t.noseWheel)),1e-6)),Math.abs(at.off)>.5?3:99);
  hand.turnNoseWheel(t,a,.1);const sl=Math.max(t.groundSpeed-top>.5?1.2:T.brake,Math.min(2,t.groundSpeed**2/2/Math.max(left,.1)));t.groundSpeed=Math.max(.3,t.groundSpeed-sl*.1,Math.min(top,t.groundSpeed+T.accelerate*.1));hand.roll(t,t.groundSpeed*.1,t.groundSpeed,false);if(k%100===99)out.push([t.u.toFixed(0),t.v.toFixed(0),"way "+at.way.toFixed(0)].join());}
 console.log("trial each 10 s:",out.join(" | "));
 const f=mkf();ctl.chooseProgram(f.s);out=[];for(let i=0;i<7;i++){mk.wait(f,10);const m=f.s.motion;out.push([m.u.toFixed(0),m.v.toFixed(0),"way "+m.way.toFixed(0)].join());}console.log("real  each 10 s:",out.join(" | "));}
// 2. reached with the pad alone from the end of the push-back, handed over at random places on apron 3
let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;let acc=0,bad=0,tries=0;const t0=performance.now();
while(performance.now()-t0<60000){const f=kit.byHand(route.pushEnd),{s}=f;let i=-1;const goal=[[1256,318],[1285,336],[1330+rnd()*30,336+rnd()*8],[1380+rnd()*60,325+rnd()*25],[1400+rnd()*40,325+rnd()*30]];tries++;
 f.user=x=>{const m=x.motion;if(!ctl.mayChoose(x)||m.driver!=="hand")return;if(i<0){if(m.way<425){kit.driver(x,{top:5});return;}i=0;}if(i>=goal.length){ctl.askByHand(x,{steer:rnd()<.5?0:rnd()*2-1,power:0,brake:1});return;}
  const n=size.noseWheelOf(m),q=goal[i];if(Math.hypot(q[0]-n[0],q[1]-n[1])<5){i++;return;}const a=line.between(m.heading,Math.atan2(q[1]-n[1],q[0]-n[0]));ctl.askByHand(x,{steer:Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power:m.groundSpeed<2.4?.8:0,brake:m.groundSpeed>3?.3:0});};
 mk.wait(f,150+rnd()*60);if(s.motion.trouble||s.motion.groundSpeed>0)f.user=x=>ctl.askByHand(x,{steer:0,power:0,brake:1}),mk.wait(f,8);
 f.user=null;const st={u:s.motion.u.toFixed(1),v:s.motion.v.toFixed(1),h:s.motion.heading.toFixed(3),nw:s.motion.noseWheel.toFixed(2)};if(ground.legsOnPavement(s.motion)<3||s.motion.v<300)continue;const c0=ground.clearance(s.motion,ground.solidsNow(600),9).metres;ctl.chooseProgram(s);if(s.motion.driver!=="join")continue;acc++;
 let min=9,w="",legs=3,k=0;mk.wait(f,70,x=>{if(++k%5)return;const c=ground.clearance(x.motion,ground.solidsNow(600),4);legs=Math.min(legs,ground.legsOnPavement(x.motion));if(c.metres<min){min=c.metres;w=c.what;}});if(min<1||legs<3){bad++;console.log("pad only:",JSON.stringify(st),"room at hand-over",c0.toFixed(1),"-> least",min.toFixed(2),w,"legs",legs);}}
console.log("pad only: tries",tries,"accepted",acc,"bad",bad);
