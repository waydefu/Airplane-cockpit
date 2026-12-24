import {clampOutside} from "../../glass/src/outside-logic.mjs";
for(const c of [[4.2,1.6,-5.5],[3,1.2,9],[4.5,-2.2,11.5],[-3,.55,9],[-.5,.5,6],[-7.5,1.6,-1],[-4,.9,.6]]){const q=[...c];console.log(c,clampOutside(q),q);}
// normal jump of cushion for headrest
const half=[.09,.125,.185],r=half.map(x=>x*1.27);
const un=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};
// ray along +x (from the front) hitting face x=-.09; ellipsoid crosses the face plane where (y/ry)^2+(z/rz)^2=1-(.09/rx)^2
const k=Math.sqrt(1-(1/1.27)**2);console.log("oval half height",k*r[1],"of",half[1],"half width",k*r[2],"of",half[2]);
for(const [a,b,name] of [[1,0,"top"],[0,1,"side"],[-1,0,"bottom"]]){const e=un([-1/1.27/r[0]*1 ,k*a/r[1],k*b/r[2]]);const w=un([-half[0]/r[0]/r[0]*1,k*a/r[1],k*b/r[2]]);
// shader: normalize((q+w*from)/r) = pos/r^2
const m=un([-half[0]/r[0]**2,k*a/r[1],k*b/r[2]]);const bx=un([m[0]-.6,m[1],m[2]]);
const lit=(n,at)=>{const l=[.45-at[0],1.15-at[1],-at[2]],f=l.reduce((s,x)=>s+x*x,0);return (.25+.75*Math.max(0,(n[0]*l[0]+n[1]*l[1]+n[2]*l[2])/Math.sqrt(f)))/(.45+f)};
for(const s of [1,-1]){const at=[.585-half[0],.585+k*a*r[1],(.535+k*b*r[2]*1)*s];const M=[m[0],m[1],m[2]*s],B=[bx[0],bx[1],bx[2]*s];console.log(name,s,"ell n",M.map(x=>x.toFixed(2)),"box n",B.map(x=>x.toFixed(2)),"dome light ell",lit(M,at).toFixed(3),"box",lit(B,at).toFixed(3));}}
