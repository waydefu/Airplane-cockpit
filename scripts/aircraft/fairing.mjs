// SPDX-License-Identifier: GPL-2.0-only
// The joint of the belly fairing: a line of dark sealant where it meets the fuselage, above the wing root and around its
// ends, and the joints between its panels. The line was measured on the skin of the upstream model, where it leaves the
// round fuselage; that real ones are sealed with a dark line there shows on photographs. Width and joints: 示意.
const RAD=Math.PI/180,MIDDLE=-.13; // height of the middle of the fuselage
/** Going back along the left side: metres aft, degrees from the top. The same on the right. */
const JOINT=[[9.76,180],[9.62,172],[9.30,163],[8.92,152],[8.50,141],[8.21,130],[8.17,121],[8.42,112],[8.82,105],[9.35,100.8],[10.0,97.8],[10.8,96],[11.8,95.8],[12.7,97.2],[13.6,100],[14.5,102.6],[15.4,105.2],[16.3,107.8],[17.1,110.6],[17.8,114.6],
  [18.4,119.6],[18.9,126.5],[19.25,136],[19.42,148],[19.5,163],[19.52,180]];
const PANELS=[10.42,12.72,16.12,17.55],SEALANT=[58,60,62],GAP=[84,87,90],RADIUS=2.05;
const flat=(x,degrees)=>[x,degrees*RAD*RADIUS]; // the skin unrolled, metres
/** Smooth line through the places above, as short segments. */
const LINE=(()=>{
  const p=JOINT.map(q=>flat(...q)),out=[];
  for(let i=1;i<p.length;i++){
    const [a,b,c,d]=[p[Math.max(0,i-2)],p[i-1],p[i],p[Math.min(p.length-1,i+1)]];
    for(let k=0;k<8;k++){const t=k/8;out.push([0,1].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3)));}
  }
  return [...out,p.at(-1)];
})();
const clamp=x=>x<0?0:x>1?1:x,line=(d,wide,aa)=>1-clamp((Math.abs(d)-wide+aa)/(2*aa));
/** Distance of a point of the skin from the joint, metres; negative inside the fairing. */
export function fairingDistance(p){
  const [x,y]=flat(p[0],Math.abs(Math.atan2(p[2],p[1]-MIDDLE))/RAD);let best=1e9,odd=false;
  for(let i=1;i<LINE.length;i++){
    const ax=LINE[i-1][0],ay=LINE[i-1][1],dx=LINE[i][0]-ax,dy=LINE[i][1]-ay,u=x-ax,v=y-ay,t=clamp((u*dx+v*dy)/(dx*dx+dy*dy)),e=u-dx*t,f=v-dy*t;
    best=Math.min(best,e*e+f*f);
    if((u<0)!==(u<dx)&&v>u/dx*dy)odd=!odd;
  }
  return odd?-Math.sqrt(best):Math.sqrt(best);
}
export function fairingLines(p,out,texel){
  if(p[0]<7.9||p[0]>19.8||p[1]>.4)return;
  const d=fairingDistance(p),aa=texel*.7,k=line(d,.007,aa)*.82;let gap=0;
  if(d<0)for(const x of PANELS)gap=Math.max(gap,line(p[0]-x,.002,aa)*.6);
  for(let i=0;i<3;i++){out[i]+=(GAP[i]-out[i])*gap;out[i]+=(SEALANT[i]-out[i])*k;}
}
