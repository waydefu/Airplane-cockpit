import {buildWand,B,REST} from "REPO/scripts/ground/people.mjs";
import {POSE_SHAPES,poseMatrices} from "REPO/scripts/ground/poses.mjs";
const used=["stand","shift","circle0","circle1","circle2","circle3","across0","across1","across2","across3","thumb"];
for(const n of used){const M=poseMatrices(POSE_SHAPES[n]);const row=["L","R"].map(k=>{
  const p={position:[],normal:[],uv:[],color:[],surface:[],joint:[],index:[]};buildWand(p,k);
  const mid=i=>[0,1,2].map(c=>{let lo=9,hi=-9;for(let j=0;j<5;j++){const v=p.position[(i*5+j)*3+c];lo=Math.min(lo,v);hi=Math.max(hi,v);}return (lo+hi)/2;});
  const m=M[B["hand"+k]];return [2,4].map(i=>{const q=mid(i);return [0,1,2].map(r=>Math.round((m[r*4]*q[0]+m[r*4+1]*q[1]+m[r*4+2]*q[2]+m[r*4+3])*100)/100);});});
  console.log("  "+n+": "+JSON.stringify(row).replace(/,(?=[-\d\[])/g,", ")+",");}
