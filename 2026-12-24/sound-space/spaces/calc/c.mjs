// how the loss grows with height of the ear on the far side: engine 1 (z 5.75, y -2.3), ear 20 m on the other side
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("./a.mjs",import.meta.url),"utf8"),a=src.indexOf("const G=-4"),b=src.indexOf("for(const [id,v] of Object.entries(outsideViews))");
const f=new Function("c","L","F",src.slice(a,b)+"return {G,C,R,around,blocked,maek};"),F=[125,250,500,1000,2000,4000],c=343,k=f(c,Math.log10,F);
for(const z of [-10,-20,-35])for(const y of [-2.4,-1,1,3,6,10,15]){const p=[-2.3,5.75],q=[y,z],r=Math.hypot(q[0]-p[0],q[1]-p[1]),im=[2*k.G-p[0],p[1]];const bl=k.blocked(p,q);if(!bl){console.log(z,y,"clear");continue;}
 const paths=[1,-1].map(s=>k.around(p,q,s)),bb=k.blocked(im,q),r2=Math.hypot(q[0]-im[0],q[1]-im[1]);
 const bs=bb?[1,-1].map(s=>k.around(im,q,s)):null;
 console.log("ear",-z,"m to the other side,",y+4,"m above ground: bounce",bb?"blocked":"clear","loss",F.map(h=>{let e=paths.reduce((s,l)=>s+10**(-k.maek(Math.max(1e-4,l-r),h)/10),0);if(bb)e+=bs.reduce((s,l)=>s+10**(-k.maek(Math.max(1e-4,l-r2),h)/10),0);else e+=1;return (10*Math.log10(2/e)).toFixed(1);}).join(" "));}
