// true bearing of each source seen from the eye and look direction of the 13 inside views; + = right. pan the site uses.
import {readFileSync} from "node:fs";const g=JSON.parse(readFileSync("gains.json"));
const src={engine1:[8.81,-2.3,5.75],engine2:[8.81,-2.3,-5.75],apu:[34.9,1.9,0],gpu:[-5.6,-3,-4.7],doorL1:[2.9,-.3,1.95],doorR1:[2.9,-.3,-1.95]};
const site={engine1:-.3,engine2:.3,apu:0,gpu:0,doorL1:0,doorR1:0};
for(const [v,p] of Object.entries(g.views)){const yaw=Math.atan2(p[5]-p[2],p[3]-p[0]),pitch=Math.atan2(p[4]-p[1],Math.hypot(p[3]-p[0],p[5]-p[2]));
 const out=[];for(const [n,s] of Object.entries(src)){let b=Math.atan2(s[2]-p[2],s[0]-p[0])-yaw;b=Math.atan2(Math.sin(b),Math.cos(b));
  // right = z*lookX - x*lookZ = sin(b)
  out.push(n+" "+(b*180/Math.PI).toFixed(0)+(site[n]&&Math.sign(Math.sin(b))!==Math.sign(site[n])?" WRONG SIDE":""));}
 console.log(v.padEnd(13),"yaw from nose",(Math.atan2(-Math.sin(yaw)*-1,-Math.cos(yaw))*180/Math.PI).toFixed(0),"pitch",(pitch*180/Math.PI).toFixed(0),"|",out.join(", "));}
