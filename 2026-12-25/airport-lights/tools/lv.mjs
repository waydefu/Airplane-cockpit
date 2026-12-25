import * as L from "REPO/src/environment-logic.mjs";
const RAD=Math.PI/180,smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);},lerp=(a,b,t)=>a+(b-a)*t;
for(const h of [4.3,4.6,4.8,4.95,5,5.05,5.1,5.2,5.25,5.4,5.6,18.3,18.5,18.6,18.67,18.7,18.8,19,21]){const w=L.weatherAt("clear",[0,0]),d=L.computeSky(h,new Float32Array(L.SKY_W*L.SKY_H*4)),el=d.sun.elevation,e=L.exposureFor(h,w),night=1-smooth(-9,-1,el),rise=Math.sin(Math.max(el,0)*RAD);
const g=[.042,.043,.047];const amb=d.ambient.map((x,c)=>x*1.45*w.ambient*e/Math.PI+d.sunColor[c]*w.sun*(.05+.1*rise)*e/Math.PI+g[c]*night);
console.log(h,"el",el.toFixed(1),"amb",L.luma(amb).toFixed(3),"mine",L.lampsOnGround(h,L.luma(amb)).toFixed(3),"factor",L.lampFactor(h).toFixed(2),"main",(L.lampFactor(h)*lerp(.10,1,1-smooth(-12,-3,el))).toFixed(3));}
