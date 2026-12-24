process.chdir("..");
const fs=await import("node:fs");const {P,hit,inGlass}=await import("../port.mjs");const L=await import("../../glass/src/environment-logic.mjs");
const a=fs.readFileSync("mirror.rgba"),u=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
for(const c of [[-3,.55,9],[-1,.5,20],[-4,.5,20],[-10,.5,15],[-6,.4,-12]]){let as=[],az=[],el=[],tot=0,lamp=0;for(const s of [1,-1])for(let i=0;i<3;i++){const N=[P[i].normal[0],P[i].normal[1],P[i].normal[2]*s];if(dot(N,c)<=P[i].distance)continue;
for(let x=0;x<40000;x++){const w=[Math.random()*1.6-.8,Math.random()*1.6-.8];const e1=u([-N[2],0,N[0]]),e2=[N[1]*e1[2]-N[2]*e1[1],N[2]*e1[0]-N[0]*e1[2],N[0]*e1[1]-N[1]*e1[0]],m=[P[i].middle[0],P[i].middle[1],P[i].middle[2]*s],p=m.map((q,k)=>q+e1[k]*w[0]+e2[k]*w[1]);
if(Math.min(...P[i].edges.map(e=>e[0]*p[0]+e[1]*p[1]+e[2]*Math.abs(p[2])+e[3]))<.014)continue;tot++;const d=u(p.map((q,k)=>q-c[k])),h=hit(p,d);if(h.w!=="side"||inGlass(h.at)[0]<.01||d[1]<0)continue;const E=Math.asin(d[1])*57.3,A=Math.atan2(-d[2],-d[0])*180/Math.PI,X=Math.floor(L.panoU(A)*2047),Y=Math.min(127,Math.floor(E/16*128)),k=(Y*2048+X)*4;if(a[k+3]>128){as.push(1);az.push(A);el.push(E);lamp+=a[k]>20;}}}
console.log(c,"skyline",(as.length/tot*100).toFixed(1)+"%","azimuth",Math.min(...az),Math.max(...az),"elev",Math.min(...el),Math.max(...el),"lamps",lamp);}
