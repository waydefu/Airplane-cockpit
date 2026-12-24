// Standing, wheel anywhere, near something solid; hand-over accepted. How close does the demonstration really come? (its own trial asks for 2.5 m)
import {kit,mk,hand,ground,ctl,dep,size,tow,line} from "./kit.mjs";
const {route,HOLD}=kit;const [,,sd="1",secs="50",wheel="1.2"]=process.argv;
let seed=+sd*104729;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},R=(a,b)=>a+(b-a)*rnd();
const t0=performance.now();let n=0,acc=0,l2=0,l1=0,l0=0,off=0;const ex=[];
while(performance.now()-t0<+secs*1000){
  let p;do{p={u:R(1000,1541),v:R(170,440),heading:R(-Math.PI,Math.PI)};}while(!hand.couldStand(p,600,false)||ground.clearance(p,ground.solidsNow(600),12).metres>10);
  const f=kit.byHand(600,{...p,speed:0,noseWheel:R(-wheel,+wheel)}),{s}=f;f.user=null;s.motion.furthest=600;n++;
  const nw=s.motion.noseWheel,c0=ground.clearance(s.motion,ground.solidsNow(600),12).metres;if(c0<2.6)continue;
  ctl.chooseProgram(s);if(s.motion.driver!=="join")continue;acc++;
  let min=9,what="",legs=3,k=0,at;mk.wait(f,60,x=>{if(++k%5)return;const m=x.motion,c=ground.clearance(m,ground.solidsNow(600),4);legs=Math.min(legs,ground.legsOnPavement(m));if(c.metres<min){min=c.metres;what=c.what;at=[m.u.toFixed(0),m.v.toFixed(0)];}});
  if(legs<3){off++;ex.push([-9,"off pavement",p,nw]);}
  if(min<2)l2++;if(min<1)l1++;if(min<=0)l0++;if(min<1.5)ex.push([+min.toFixed(2),what,at,"start room "+c0.toFixed(1),p,"wheel "+(nw*57.3).toFixed(0)]);
}
ex.sort((a,b)=>a[0]-b[0]);console.log("tried",n,"accepted",acc,"below 2 m",l2,"below 1 m",l1,"touched (0 m)",l0,"off pavement",off);for(const e of ex.slice(0,5))console.log(JSON.stringify(e));
