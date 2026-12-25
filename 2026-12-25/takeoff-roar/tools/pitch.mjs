import {rolling,stepsOf,until} from "./motion-kit.mjs";
import {balance,flightPath,highestIncidence} from "../src/flight-logic.mjs";
import {KNOT,FOOT} from "../src/air-logic.mjs";
const D=Math.PI/180;
for(const [mass,fl] of [[64000,1],[72000,1],[77000,1],[79000,1],[64000,2],[77000,3]]){
 const f=rolling(mass,fl);let t=0,rot=null,off=null,t15=null,rows=[],load=0,max=0,maxG=0,n=0,drop=0,top=0,loadT=0,after=[];
 until(f,s=>s.motion.phase==="ended",240,({motion:m})=>{t+=.02;if(m.phase!=="roll"&&rot==null)rot=t;if(rot==null)return;
  if(m.height>0&&off==null)off=[t-rot,m.pitch/D,m.airspeed/KNOT];if(m.height===0)maxG=Math.max(maxG,m.pitch/D);
  if(m.pitch/D>=15&&t15==null)t15=t-rot;if(m.load>load){load=m.load;loadT=t-rot;}max=Math.max(max,m.pitch/D);top=Math.max(top,m.airspeed);drop=Math.max(drop,(top-m.airspeed)/KNOT);
  if(n++%50===0&&t-rot<=20.01)rows.push([(t-rot).toFixed(0),(m.pitch/D).toFixed(1),(m.airspeed/KNOT).toFixed(0),m.load.toFixed(2),(m.height/FOOT).toFixed(0)].join(" "));});
 console.log(mass,fl,"off",off.map(v=>v.toFixed(2)).join("/"),"t15",t15?.toFixed(2),"load",load.toFixed(3),"@",loadT.toFixed(1),"max",max.toFixed(2),"ground",maxG.toFixed(2),"drop",drop.toFixed(2),"end",t.toFixed(1));if(process.argv[2])console.log(rows.join(" | "));
}
