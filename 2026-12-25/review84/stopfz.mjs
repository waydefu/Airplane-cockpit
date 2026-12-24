// Natural driving on the aprons with random hands: the largest speed that vanishes in one step (the "last word" of handStep), and how close it gets
import {kit,mk,hand,ground,ctl,dep,size,tow,line} from "./kit.mjs";
const {route,HOLD}=kit;const [,,sd="1",secs="45"]=process.argv;
let seed=+sd*15485863;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},R=(a,b)=>a+(b-a)*rnd();
const t0=performance.now();let n=0,big=0,most=[0],stops=0;const ex=[];
while(performance.now()-t0<+secs*1000){
  let p;do{p={u:R(1000,1541),v:R(170,440),heading:R(-Math.PI,Math.PI)};}while(!hand.couldStand(p,600,false)||ground.clearance(p,ground.solidsNow(600),6).metres<5);
  const f=kit.byHand(600,{...p,speed:0}),{s}=f;f.user=null;s.motion.furthest=600;n++;let last=0,t=0;
  for(let k=0;k<30&&!(s.motion.trouble==="grass"&&s.motion.groundSpeed===0);k++){const a={steer:rnd()<.3?0:R(-1,1),power:rnd()<.75?1:0,brake:0};ctl.askByHand(s,a);
    mk.wait(f,R(.5,5),x=>{t+=.02;const v=x.motion.groundSpeed;if(last-v>.25){big++;if(last>most[0])most=[+last.toFixed(1),x.motion.trouble,x.motion.u.toFixed(0),x.motion.v.toFixed(0)];}last=v;});
    if(s.motion.trouble&&s.motion.groundSpeed===0)stops++;}
}
console.log("drives",n,"sudden stops (>0.25 m/s in one step of 0.02 s)",big,"largest speed lost at once m/s",most);
