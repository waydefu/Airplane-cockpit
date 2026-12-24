const T=process.env.A320_WORK+"/tab/";
const {views,writePose}=await import(T+"src/views.mjs");const {TABLETS}=await import(T+"src/tablet-logic.mjs");
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nz=a=>a.map(v=>v/Math.hypot(...a));
for(const [w,h] of [[360,640],[412,915],[640,360],[915,412],[1204,800]]){const pose=new Float64Array(9);writePose(pose,"tablet",w/h);
const p=[...pose.slice(0,3)],t=[...pose.slice(3,6)],f=pose[6],F=nz(sub(t,p)),R=nz(cr(F,[0,1,0])),U=cr(R,F),k=h/2/Math.tan(f*Math.PI/360);
const [a,b,c,d]=TABLETS[0].corners;const at=(u,v)=>{const q=a.map((_,i)=>(a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v);const D=sub(q,p),z=dot(D,F);return [dot(D,R)/z*k,-dot(D,U)/z*k]};
const len=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]).toFixed(0);
console.log(w,h,"fov",f.toFixed(1),"glass",len(at(0,.5),at(1,.5)),"tabs new",len(at(0,.07),at(.119,.07)),"last",len(at(.637,.07),at(.756,.07)),"old",len(at(0,.07),at(186/1024,.07)),"bar h",len(at(.5,0),at(.5,110/768)))}
