#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
/*
 * Offline builder for public/assets/rcss: the view from a parked A320 at Taipei Songshan (RCSS).
 *
 *   node scripts/build-terrain.mjs --tools <dir with node_modules: sharp, ktx2-encoder, meshoptimizer>
 *                                  --cache <scratch dir> [--draft] [--only pano,ground,...]
 *
 * Real data: elevation only (Tilezen/Mapzen Terrain Tiles on AWS Open Data; here SRTM, GMTED2010 and
 * ETOPO1, i.e. USGS/NASA/NOAA public domain data). Parked aircraft geometry and base texture: FlightGear
 * A320-family (GPL-2.0), read from public/assets/a320/flightgear-source.tar.gz, with the airline livery
 * painted out. Stands, taxiway centre lines, service roads, the outline of the terminal and its bridges come from
 * src/airport-logic.mjs, other buildings, the fence and the land side from scripts/airport-plan.mjs. Both name their sources.
 * Everything else (heights and looks of buildings, vehicles, trees, clouds, textures, the city) is generated below and is
 * illustrative: it is not a survey of the airport or of the city.
 *
 * The city around the field (--only city) is drawn in front of the real ground of scripts/build-land.mjs. The pictures with
 * hills (pano) are only shown when that ground cannot be loaded.
 *
 * Method: a small CPU ray tracer (BVH over triangles, boxes and foliage ellipsoids, plus a height field)
 * bakes everything that is expensive at run time. Each surface stores how much direct sun it receives at
 * three sun positions (R,G,B) and its sky visibility (A), so one shader relights it at any hour.
 */
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {gzipSync} from "node:zlib";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import * as L from "../src/environment-logic.mjs";
import * as RCSS from "../src/airport-logic.mjs";
import * as PLAN from "./airport-plan.mjs";
import * as AROUND from "./surroundings.mjs";
import {buildSurroundings,motorwayLamps} from "./surroundings-mesh.mjs";
import {noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {buildRoute,poseAt} from "../src/tow-route-logic.mjs";

const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,"..");
const OUT=path.join(repo,"public/assets/rcss");
const {RAD,clamp,smooth}=L,EYE=L.STAND.eyeHeight;
/** Degrees from the runway to the nose of the scene. */
const TURN=L.STAND.trueHeadingDeg-L.STAND.runwayBearing,COS=Math.cos(TURN*RAD),SIN=Math.sin(TURN*RAD);
// Baker frame: a = metres along the runway bearing, b = to its right (south), z = up from the apron; origin under the eye.
const toWorld=(a,b,z)=>[-(COS*a+SIN*b),z+L.STAND.groundY,-(-SIN*a+COS*b)];
const dirToWorld=(a,b,z)=>[-(COS*a+SIN*b),z,-(-SIN*a+COS*b)];
const relOf=(a,b)=>Math.atan2(b,a)/RAD-TURN;
const lerp=(a,b,t)=>a+(b-a)*t;
const mix3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];

// ------------------------------------------------------------------ noise
const hash=(x,y,s=0)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s|0,1274126177)|0;h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return (h>>>0)/4294967296;};
const vnoise=(x,y,s=0)=>{const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
  return lerp(lerp(hash(i,j,s),hash(i+1,j,s),u),lerp(hash(i,j+1,s),hash(i+1,j+1,s),u),v);};
const fbm=(x,y,o=4,s=0)=>{let f=0,w=.5,t=0;for(let i=0;i<o;i++){f+=w*vnoise(x,y,s+i*17);t+=w;x=x*2.03+13.7;y=y*2.03-7.1;w*=.5;}return f/t;};
function rng(seed){let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
/** Distance to the nearest jittered cell centre and that cell's hash. */
const cell={d:0,h:0,dx:0,dy:0};
function cells(x,y,s){const i=Math.floor(x),j=Math.floor(y);let best=9;for(let q=-1;q<2;q++)for(let p=-1;p<2;p++){
  const cx=i+p+hash(i+p,j+q,s),cy=j+q+hash(i+p,j+q,s+1),d=(x-cx)**2+(y-cy)**2;if(d<best){best=d;cell.h=hash(i+p,j+q,s+2);cell.dx=x-cx;cell.dy=y-cy;}}cell.d=Math.sqrt(best);return cell;}

// ------------------------------------------------------------------ sun keys
const keysFrom=bearing=>L.KEY_HOURS.map(h=>{const s=L.sunPosition(h),r=(s.bearing-bearing)*RAD,c=Math.cos(s.elevation*RAD);return [Math.cos(r)*c,Math.sin(r)*c,Math.sin(s.elevation*RAD)];});
const KEYS=keysFrom(L.STAND.runwayBearing);

// ------------------------------------------------------------------ scene container and BVH
const TRI=0,BOX=1,BLOB=2;
class Scene{
  constructor(){this.p=[];this.type=[];this.mat=[];this.uv=[];this.seed=[];this.nrm=[];}
  tri(v0,v1,v2,mat,uv=null,seed=0){this.p.push(...v0,v1[0]-v0[0],v1[1]-v0[1],v1[2]-v0[2],v2[0]-v0[0],v2[1]-v0[1],v2[2]-v0[2]);this.type.push(TRI);this.mat.push(mat);this.seed.push(seed);this.uv.push(...(uv||[0,0,0,0,0,0]));}
  box(cx,cy,hx,hy,z0,z1,rot,mat,seed=0,k=0){this.p.push(cx,cy,hx,hy,z0,z1,Math.cos(rot),Math.sin(rot),k);this.type.push(BOX);this.mat.push(mat);this.seed.push(seed);this.uv.push(0,0,0,0,0,0);}
  blob(cx,cy,cz,rx,rz,mat,seed=0){this.p.push(cx,cy,cz,rx,rz,0,0,0,0);this.type.push(BLOB);this.mat.push(mat);this.seed.push(seed);this.uv.push(0,0,0,0,0,0);}
  build(){
    const n=this.type.length,share=(C,a)=>{const t=new C(new SharedArrayBuffer(Math.max(1,a.length)*C.BYTES_PER_ELEMENT));t.set(a);return t;};
    const p=share(Float32Array,this.p),type=share(Uint8Array,this.type),bb=new Float32Array(n*6);
    for(let i=0;i<n;i++){const q=i*9,o=i*6;let x0,y0,z0,x1,y1,z1;
      if(type[i]===TRI){x0=Math.min(p[q],p[q]+p[q+3],p[q]+p[q+6]);x1=Math.max(p[q],p[q]+p[q+3],p[q]+p[q+6]);y0=Math.min(p[q+1],p[q+1]+p[q+4],p[q+1]+p[q+7]);y1=Math.max(p[q+1],p[q+1]+p[q+4],p[q+1]+p[q+7]);z0=Math.min(p[q+2],p[q+2]+p[q+5],p[q+2]+p[q+8]);z1=Math.max(p[q+2],p[q+2]+p[q+5],p[q+2]+p[q+8]);}
      else if(type[i]===BOX){const c=Math.abs(p[q+6]),s=Math.abs(p[q+7]),ex=c*p[q+2]+s*p[q+3],ey=s*p[q+2]+c*p[q+3];x0=p[q]-ex;x1=p[q]+ex;y0=p[q+1]-ey;y1=p[q+1]+ey;z0=p[q+4];z1=p[q+5];}
      else{x0=p[q]-p[q+3];x1=p[q]+p[q+3];y0=p[q+1]-p[q+3];y1=p[q+1]+p[q+3];z0=p[q+2]-p[q+4];z1=p[q+2]+p[q+4];}
      bb[o]=x0-1e-3;bb[o+1]=y0-1e-3;bb[o+2]=z0-1e-3;bb[o+3]=x1+1e-3;bb[o+4]=y1+1e-3;bb[o+5]=z1+1e-3;}
    const idx=new Uint32Array(n);for(let i=0;i<n;i++)idx[i]=i;
    const nb=new Float32Array(Math.max(1,2*n)*6),nl=new Int32Array(Math.max(1,2*n)),nc=new Int32Array(Math.max(1,2*n));let nodes=1;
    const B=12,stack=[[0,0,n]];
    while(stack.length&&n){const [node,s,e]=stack.pop(),o=node*6;let m=[1e30,1e30,1e30,-1e30,-1e30,-1e30],c=[1e30,1e30,1e30,-1e30,-1e30,-1e30];
      for(let i=s;i<e;i++){const q=idx[i]*6;for(let k=0;k<3;k++){const a=bb[q+k],b=bb[q+3+k],h=a+b;if(a<m[k])m[k]=a;if(b>m[k+3])m[k+3]=b;if(h<c[k])c[k]=h;if(h>c[k+3])c[k+3]=h;}}
      nb.set(m,o);const count=e-s;let best=1e30,ax=-1,cut=0;
      if(count>4)for(let k=0;k<3;k++){const w=c[k+3]-c[k];if(w<1e-6)continue;const bc=new Int32Array(B),bx=Array.from({length:B},()=>[1e30,1e30,1e30,-1e30,-1e30,-1e30]);
        for(let i=s;i<e;i++){const q=idx[i]*6,b=Math.min(B-1,((bb[q+k]+bb[q+3+k]-c[k])/w*B)|0),x=bx[b];bc[b]++;for(let j=0;j<3;j++){if(bb[q+j]<x[j])x[j]=bb[q+j];if(bb[q+3+j]>x[j+3])x[j+3]=bb[q+3+j];}}
        const area=x=>{const a=x[3]-x[0],b=x[4]-x[1],d=x[5]-x[2];return a<0?0:a*b+b*d+d*a;},join=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3]),Math.max(a[4],b[4]),Math.max(a[5],b[5])];
        const r=[];let acc=bx[B-1],n2=0;for(let b=B-1;b>0;b--){acc=join(acc,bx[b]);n2+=bc[b];r[b]=[area(acc),n2];}
        acc=bx[0];n2=0;for(let b=1;b<B;b++){acc=join(acc,bx[b-1]);n2+=bc[b-1];const cost=area(acc)*n2+r[b][0]*r[b][1];if(n2&&r[b][1]&&cost<best){best=cost;ax=k;cut=c[k]+w*b/B;}}}
      if(ax<0){if(count<=8){nl[node]=s;nc[node]=count;continue;}ax=0;cut=null;}
      let mid=s;if(cut===null)mid=(s+e)>>1;else{let j=e-1;mid=s;while(mid<=j){const q=idx[mid]*6;if(bb[q+ax]+bb[q+3+ax]<cut)mid++;else{const t=idx[mid];idx[mid]=idx[j];idx[j]=t;j--;}}if(mid===s||mid===e)mid=(s+e)>>1;}
      const l=nodes;nodes+=2;nl[node]=l;nc[node]=0;stack.push([l,s,mid],[l+1,mid,e]);}
    return {n,p,type,mat:share(Uint16Array,this.mat),seed:share(Float32Array,this.seed),uv:share(Float32Array,this.uv),idx:share(Uint32Array,idx),nb:share(Float32Array,nb.subarray(0,nodes*6)),nl:share(Int32Array,nl.subarray(0,nodes)),nc:share(Int32Array,nc.subarray(0,nodes))};
  }
}
const hit={t:0,i:-1,u:0,v:0,nx:0,ny:0,nz:0,s:null},stk=new Int32Array(128);
/** Nearest hit below tmax (fills hit) or, with any=true, whether anything blocks the ray. */
function trace(s,ox,oy,oz,dx,dy,dz,tmax,any){
  if(!s.n)return false;const ix=1/dx,iy=1/dy,iz=1/dz,{p,type,nb,nl,nc,idx}=s;let sp=0,found=false;stk[sp++]=0;
  while(sp){const node=stk[--sp],o=node*6;
    let t1=(nb[o]-ox)*ix,t2=(nb[o+3]-ox)*ix,lo=t1<t2?t1:t2,hi=t1<t2?t2:t1;
    t1=(nb[o+1]-oy)*iy;t2=(nb[o+4]-oy)*iy;if(t1<t2){if(t1>lo)lo=t1;if(t2<hi)hi=t2;}else{if(t2>lo)lo=t2;if(t1<hi)hi=t1;}
    t1=(nb[o+2]-oz)*iz;t2=(nb[o+5]-oz)*iz;if(t1<t2){if(t1>lo)lo=t1;if(t2<hi)hi=t2;}else{if(t2>lo)lo=t2;if(t1<hi)hi=t1;}
    if(!(hi>=lo&&hi>0&&lo<tmax))continue;
    const c=nc[node];
    if(!c){const l=nl[node],a=l*6,b=a+6; // visit the nearer child first
      const da=(nb[a]+nb[a+3])*dx+(nb[a+1]+nb[a+4])*dy+(nb[a+2]+nb[a+5])*dz,db=(nb[b]+nb[b+3])*dx+(nb[b+1]+nb[b+4])*dy+(nb[b+2]+nb[b+5])*dz;
      if(da<db){stk[sp++]=l+1;stk[sp++]=l;}else{stk[sp++]=l;stk[sp++]=l+1;}continue;}
    for(let k=nl[node],e=k+c;k<e;k++){const i=idx[k],q=i*9,ty=type[i];
      if(ty===TRI){
        const e1x=p[q+3],e1y=p[q+4],e1z=p[q+5],e2x=p[q+6],e2y=p[q+7],e2z=p[q+8];
        const hx=dy*e2z-dz*e2y,hy=dz*e2x-dx*e2z,hz=dx*e2y-dy*e2x,det=e1x*hx+e1y*hy+e1z*hz;if(det>-1e-12&&det<1e-12)continue;
        const f=1/det,sx=ox-p[q],sy=oy-p[q+1],sz=oz-p[q+2],u=f*(sx*hx+sy*hy+sz*hz);if(u<0||u>1)continue;
        const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=f*(dx*qx+dy*qy+dz*qz);if(v<0||u+v>1)continue;
        const t=f*(e2x*qx+e2y*qy+e2z*qz);if(t<=1e-4||t>=tmax)continue;if(any)return true;
        tmax=t;found=true;hit.i=i;hit.u=u;hit.v=v;let nx=e1y*e2z-e1z*e2y,ny=e1z*e2x-e1x*e2z,nz=e1x*e2y-e1y*e2x;const l=1/Math.hypot(nx,ny,nz),sg=nx*dx+ny*dy+nz*dz>0?-l:l;hit.nx=nx*sg;hit.ny=ny*sg;hit.nz=nz*sg;
      }else if(ty===BOX){
        const co=p[q+6],si=p[q+7],rx=ox-p[q],ry=oy-p[q+1],lx=rx*co+ry*si,ly=-rx*si+ry*co,ddx=dx*co+dy*si,ddy=-dx*si+dy*co;
        let a1=(-p[q+2]-lx)/ddx,a2=(p[q+2]-lx)/ddx,ax=0;if(a1>a2){const t=a1;a1=a2;a2=t;}
        let b1=(-p[q+3]-ly)/ddy,b2=(p[q+3]-ly)/ddy;if(b1>b2){const t=b1;b1=b2;b2=t;}
        let c1=(p[q+4]-oz)*iz,c2=(p[q+5]-oz)*iz;if(c1>c2){const t=c1;c1=c2;c2=t;}
        let t=a1;if(b1>t){t=b1;ax=1;}if(c1>t){t=c1;ax=2;}const out=Math.min(a2,b2,c2);if(out<t||out<=1e-4||t>=tmax)continue;if(t<=1e-4)continue;if(any)return true;
        tmax=t;found=true;hit.i=i;if(ax===0){const g=ddx>0?-1:1;hit.nx=co*g;hit.ny=si*g;hit.nz=0;}else if(ax===1){const g=ddy>0?-1:1;hit.nx=-si*g;hit.ny=co*g;hit.nz=0;}else{hit.nx=hit.ny=0;hit.nz=dz>0?-1:1;}
        hit.u=lx+ddx*t;hit.v=ly+ddy*t;
      }else{
        const ir=1/p[q+3],iz2=1/p[q+4],sx=(ox-p[q])*ir,sy=(oy-p[q+1])*ir,sz=(oz-p[q+2])*iz2,ex=dx*ir,ey=dy*ir,ez=dz*iz2;
        const A=ex*ex+ey*ey+ez*ez,Bq=sx*ex+sy*ey+sz*ez,C=sx*sx+sy*sy+sz*sz-1;let D=Bq*Bq-A*C;if(D<=0)continue;D=Math.sqrt(D);
        const t=(-Bq-D)/A;if(t<=1e-4||t>=tmax)continue;
        const hx=sx+ex*t,hy=sy+ey*t,hz=sz+ez*t,edge=D/Math.sqrt(A); // 0 at the silhouette
        const px=ox+dx*t,py=oy+dy*t,pz=oz+dz*t,sc=2.6/Math.min(1.2,p[q+3]*.5);
        const leaf=vnoise((px+py*.7)*sc,(pz+py*.4)*sc,7);if(leaf>.30+edge*1.15)continue;
        if(any)return true;tmax=t;found=true;hit.i=i;hit.u=edge;hit.v=leaf;
        // Leaf clumps: strongly perturbed normals read as foliage instead of balls.
        let nx=hx*ir+ (vnoise(px*2.1,pz*2.1,3)-.5)*1.9*ir,ny=hy*ir+(vnoise(py*2.1,pz*2.1,5)-.5)*1.9*ir,nz=hz*iz2+(vnoise(px*2.1,py*2.1,9)-.25)*1.5*iz2;
        const l=1/Math.hypot(nx,ny,nz);hit.nx=nx*l;hit.ny=ny*l;hit.nz=nz*l;
      }}
  }
  if(found){hit.t=tmax;hit.s=s;}return found;
}

// ------------------------------------------------------------------ terrain
const EARTH=1/(2*6371000*1.17); // curvature with standard refraction
const G1={n:1161,step:25},G2={n:1121,step:120};
async function loadTerrain(sharp,cache){
  const dir=path.join(cache,"tiles");fs.mkdirSync(dir,{recursive:true});const T=256,sources=new Set();
  const tx=(lon,z)=>(lon+180)/360*2**z,ty=(lat,z)=>(1-Math.asinh(Math.tan(lat*RAD))/Math.PI)/2*2**z;
  async function mosaic(z,r){
    const X=tx(L.STAND_LON,z),Y=ty(L.STAND_LAT,z),x0=Math.floor(X-r),x1=Math.floor(X+r),y0=Math.floor(Y-r),y1=Math.floor(Y+r),W=(x1-x0+1)*T,H=(y1-y0+1)*T,h=new Float32Array(W*H);
    for(let j=y0;j<=y1;j++)await Promise.all(Array.from({length:x1-x0+1},async(_,i)=>{
      const f=path.join(dir,`${z}_${x0+i}_${j}.png`),meta=f+".src";
      if(!fs.existsSync(f)||!fs.existsSync(meta)){const r=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x0+i}/${j}.png`);if(!r.ok)throw Error("tile HTTP "+r.status);fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()));fs.writeFileSync(meta,r.headers.get("x-amz-meta-x-imagery-sources")||"unknown");}
      for(const s of fs.readFileSync(meta,"utf8").split(","))sources.add(s.trim());
      const {data,info}=await sharp(f).raw().toBuffer({resolveWithObject:true}),c=info.channels;
      for(let y=0;y<T;y++)for(let x=0;x<T;x++){const p=(y*T+x)*c;h[((j-y0)*T+y)*W+i*T+x]=data[p]*256+data[p+1]+data[p+2]/256-32768;}}));
    return (lon,lat)=>{let x=(tx(lon,z)-x0)*T-.5,y=(ty(lat,z)-y0)*T-.5;x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);const i=x|0,j=y|0,a=x-i,b=y-j,k=j*W+i;return (h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+W]*(1-a)+h[k+W+1]*a)*b;};
  }
  const near=await mosaic(12,1.75),far=await mosaic(10,1.9);
  const fill=(G,fn)=>{const h=new Float32Array(G.n*G.n),c=(G.n-1)/2;for(let j=0;j<G.n;j++)for(let i=0;i<G.n;i++){const [e,n]=L.runwayToEnu((i-c)*G.step,(j-c)*G.step),[lo,la]=L.enuToLonLat(e,n);h[j*G.n+i]=fn(lo,la);}return h;};
  const h1=fill(G1,near),h2=fill(G2,far);
  const box=(src,n,r,op)=>{const run=(s,stride,step)=>{const d=new Float32Array(s.length);for(let l=0;l<n;l++)for(let i=0;i<n;i++){let v=op==="min"?1e9:0,c=0;for(let k=-r;k<=r;k++){const q=i+k;if(q<0||q>=n)continue;const x=s[l*step+q*stride];if(op==="min")v=Math.min(v,x);else v+=x;c++;}d[l*step+i*stride]=op==="min"?v:v/c;}return d;};return run(run(src,1,n),n,1);};
  // The radar surface includes roofs. In the basin keep only the ground: low-pass a local minimum.
  const low=box(box(h1,G1.n,8,"min"),G1.n,8,"mean"),c1=(G1.n-1)/2;
  for(let j=0;j<G1.n;j++)for(let i=0;i<G1.n;i++){const k=j*G1.n+i,m=low[k],raw=h1[k],basin=1-smooth(16,30,m),bump=1-smooth(16,34,raw-m);
    let h=lerp(raw,m,basin*bump);const a=(i-c1)*G1.step+L.STAND.along,b=(j-c1)*G1.step+L.STAND.right;
    const d=Math.hypot(Math.max(0,Math.abs(a)-1700),Math.max(0,Math.abs(b-80)-620));h=lerp(4.5,h,smooth(0,900,d));if(AROUND.toWater(a+1302.5,b)<0)h=Math.min(h,4.4);h1[k]=h-4.5;}
  const low2=box(h2,G2.n,2,"mean");for(let k=0;k<h2.length;k++)h2[k]=(h2[k]<1?Math.max(-1,h2[k]):h2[k]<28?Math.min(low2[k],h2[k]):h2[k])-4.5;
  return {h1,h2,sources:[...sources]};
}
let T1,T2,LT1,LT2; // heights and light (am,noon,pm,sky) grids
const bil=(g,G,a,b,ch=1,o=0)=>{const c=(G.n-1)/2;let x=clamp(a/G.step+c,0,G.n-1.001),y=clamp(b/G.step+c,0,G.n-1.001);const i=x|0,j=y|0,u=x-i,v=y-j,k=(j*G.n+i)*ch+o,r=G.n*ch;return (g[k]*(1-u)+g[k+ch]*u)*(1-v)+(g[k+r]*(1-u)+g[k+r+ch]*u)*v;};
const LIM=G1.step*(G1.n-1)/2;
function heightOfLand(a,b){return height(a,b);}
function height(a,b){const m=Math.max(Math.abs(a),Math.abs(b));if(m>=LIM)return bil(T2,G2,a,b);const h=bil(T1,G1,a,b);if(m<LIM*.86)return h;return lerp(h,bil(T2,G2,a,b),smooth(LIM*.86,LIM,m));}
function terrainLight(a,b,out){const m=Math.max(Math.abs(a),Math.abs(b));for(let c=0;c<4;c++)out[c]=m<LIM*.97?bil(LT1,G1,a,b,4,c):bil(LT2,G2,a,b,4,c);}
/** Sun visibility and sky view for every height sample (rows j0..j1). */
function bakeTerrainLight(h,G,out,j0,j1){
  const c=(G.n-1)/2;
  for(let j=j0;j<j1;j++)for(let i=0;i<G.n;i++){
    const a=(i-c)*G.step,b=(j-c)*G.step,z=h[j*G.n+i],k=(j*G.n+i)*4;
    const w=h[j*G.n+Math.max(0,i-1)],e=h[j*G.n+Math.min(G.n-1,i+1)],s=h[Math.min(G.n-1,j+1)*G.n+i],n=h[Math.max(0,j-1)*G.n+i];
    let nx=(w-e)/(2*G.step),ny=(n-s)/(2*G.step),nz=1;const l=1/Math.hypot(nx,ny,nz);nx*=l;ny*=l;nz*=l;
    for(let q=0;q<3;q++){const d=KEYS[q],f=nx*d[0]+ny*d[1]+nz*d[2];let vis=1;
      if(f>0){const hl=Math.hypot(d[0],d[1]),ta=d[2]/hl;for(let t=G.step*1.4;t<G.step*170;t*=1.16){const y=bil(h,G,a+d[0]/hl*t,b+d[1]/hl*t),need=z+ta*t;vis=Math.min(vis,clamp((need-y)/(t*.012+2)+.5));if(vis<=0||need>3500)break;}}
      out[k+q]=Math.max(0,f)*vis;}
    let sky=0;for(let q=0;q<10;q++){const th=q*Math.PI/5,ca=Math.cos(th),sa=Math.sin(th);let m=0;for(let t=G.step;t<G.step*34;t*=1.5){const y=(bil(h,G,a+ca*t,b+sa*t)-z)/t;if(y>m)m=y;}sky+=1-m/Math.hypot(1,m);}
    out[k+3]=sky/10;
  }
}

// ------------------------------------------------------------------ hand-placed city features (approximate, own work)
const ll=(lon,lat)=>{const [e,n]=L.lonLatToEnu(lon,lat);return L.enuToRunway(e,n);};
const segDist=(P,a,b)=>{let best=1e9;for(let i=0;i+1<P.length;i++){const [x,y]=P[i],[X,Y]=P[i+1],dx=X-x,dy=Y-y,t=clamp(((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy)),d=Math.hypot(a-x-dx*t,b-y-dy*t);if(d<best)best=d;}return best;};
const T101=ll(121.5649,25.0336),A0=L.STAND.along,B0=L.STAND.right; // stand offset from the runway centre
/** From the runway frame of src/airport-logic.mjs: the one conversion of src/environment-logic.mjs. */
const table=(u,v)=>L.runwayToScene([u,v]);
// Much below goes back with a plain shift, u = a + 1302.5 + A0: right only as long as the scene lies along the runway.
if(Math.abs(RCSS.RUNWAY.trueBearing-L.STAND.runwayBearing)>1e-9)throw Error("the scene has to be laid out along the runway");
const uOf=a=>a+1302.5+A0,vOf=b=>b+B0;
/** How far south the apron reaches at a: to the wall of the terminal, or beside it to a line of our own choice between the hangars. */
export const wallAt=a=>{const u=a+1302.5+A0;return table(0,RCSS.terminalFront(u)??(u<1010?553:u<1300?600:u<1680?690:560))[1];};
const inside=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [a,b]=P[i],[A,B]=P[j];if(b>y!==B>y&&x<a+(y-b)*(A-a)/(B-b))c=!c;}return c;};
/** An outline in the baker frame, with the box around it. */
const area=outline=>{const P=outline.map(p=>table(...p)),x=P.map(p=>p[0]),y=P.map(p=>p[1]),box=[Math.min(...x),Math.max(...x),Math.min(...y),Math.max(...y)];
  return {P,has:(a,b)=>a>=box[0]&&a<=box[1]&&b>=box[2]&&b<=box[3]&&inside(P,a,b)};};
const GROUNDS=area(PLAN.GROUNDS),GROUNDS_RING=[...GROUNDS.P,GROUNDS.P[0]],inAirport=GROUNDS.has;
/** Metres to the water, negative on it: exact near the bank, elsewhere for the middle of a square of 32 m. */
const WET=new Map(),river=(a,b)=>{const i=Math.floor(a/32),j=Math.floor(b/32),k=i+","+j;let d=WET.get(k);if(d===undefined)WET.set(k,d=AROUND.toWater(uOf(i*32+16),vOf(j*32+16)));return Math.abs(d)>30?d:AROUND.toWater(uOf(a),vOf(b));};
/** Whether something may be built here: outside the fence and clear of it, not in the river, its parks or a street, nor on the motorway. */
export const forCity=(a,b,pad=10)=>!inAirport(a,b)&&segDist(GROUNDS_RING,a,b)>pad&&AROUND.mayBuild(uOf(a),vOf(b));
/** Where houses stand in the mesh, so that they are there from everywhere: along the south-western fence, and between the northern fence and the motorway. */
const inMesh=(a,b)=>{const u=uOf(a),v=vOf(b);return v<0?u>-420&&u<2330&&v>-410:u<1100&&segDist(GROUNDS_RING,a,b)<BESIDE_W;},BESIDE_W=62;

// ------------------------------------------------------------------ ground surfaces
// Fills g: r,g,b albedo (linear), w wet gloss 0..1, e night glow.
export const g={r:0,g:0,b:0,w:0,e:0};
const set=(c,w=0)=>{g.r=c[0];g.g=c[1];g.b=c[2];g.w=w;g.e=0;};
const mul=k=>{g.r*=k;g.g*=k;g.b*=k;};
const paint=(c,k)=>{g.r=lerp(g.r,c[0],k);g.g=lerp(g.g,c[1],k);g.b=lerp(g.b,c[2],k);g.w*=1-k*.3;};
const YEL=[.52,.33,.035],WHT=[.60,.60,.57],RED=[.36,.035,.025];
const worn=(a,b,k=.8)=>k*(.62+.38*smooth(.25,.55,vnoise(a*5.1,b*5.1,31)))*(.8+.2*vnoise(a*.7,b*.7,33));
// Taxiway centre lines as the nose wheel follows them, in short pieces [a,b,a,b,half width], sorted into squares.
const WAYS=(()=>{
  const grid=new Map(),size=32,reach=20,line=(P,half)=>{for(let i=1;i<P.length;i++){const s=[...P[i-1],...P[i],half],lo=k=>Math.floor((Math.min(s[k],s[k+2])-reach)/size),hi=k=>Math.floor((Math.max(s[k],s[k+2])+reach)/size);
    for(let y=lo(1);y<=hi(1);y++)for(let x=lo(0);x<=hi(0);x++){const k=x+","+y;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);}}};
  const {POINTS:P,TAXIWAY_WIDTH:W}=RCSS,route=buildRoute(),o={},track=[];
  for(let s=route.pushEnd;s<=route.end;s+=2.5){poseAt(route,s,o);const [u,v]=noseWheelOf(o);if(v>30&&u<P["N1/CC"].u+60)track.push(table(u,v));}
  line(track,W.CC/2);line([P["N1/CC"],P.N1].map(p=>table(p.u,p.v)),W.N1/2);
  for(const lane of PLAN.LANES)if(lane.width)line(lane.line.map(p=>table(...p)),lane.width/2);
  return {grid,size};
})();
const way={d:0,edge:0};
/** Distance to the nearest taxiway centre line, and to the nearest edge of a taxiway: negative on its pavement. */
function taxiway(a,b){
  way.d=way.edge=1e9;
  for(const [x,y,X,Y,half] of WAYS.grid.get(Math.floor(a/WAYS.size)+","+Math.floor(b/WAYS.size))||[]){
    const dx=X-x,dy=Y-y,t=clamp(((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy)),d=Math.hypot(a-x-dx*t,b-y-dy*t);way.d=Math.min(way.d,d);way.edge=Math.min(way.edge,d-half);}
  return way;
}
// Taxilanes that are only a line on the concrete: N1 for stands 86 to 90, W for the gates and 21 to 28, E and N2 for the others.
const [LANE_A,LANE_B]=table(RCSS.POINTS["W/CC"].u,RCSS.POINTS["W/CC"].v),[BEND_A,BEND_B]=table(RCSS.POINTS["W bend"].u,RCSS.POINTS["W bend"].v),N1_B=table(0,RCSS.POINTS["N1/CC"].v)[1];
const LINES=PLAN.LANES.filter(l=>!l.width).map(({id,line})=>({id,P:line.map(p=>table(...p))})),[LINE_E,LINE_N2]=["E","N2"].map(id=>LINES.find(l=>l.id===id).P);
const along=(P,a)=>{for(let i=1;i<P.length;i++){const [x,y]=P[i-1],[X,Y]=P[i];if((a-x)*(a-X)<=0&&x!==X)return y+(Y-y)*(a-x)/(X-x);}return P.at(-1)[1];};
/** Where the taxilane W, or east of CC the taxilane E, runs at a. */
const laneAt=a=>a>LANE_A?along(LINE_E,a):LANE_B+(LANE_A-a)*(BEND_B-LANE_B)/(LANE_A-BEND_A);
const LEAD_TURN=26,EYE_AHEAD=15.34; // radius from the taxilane to a stand; the flight-deck origin is that far ahead of the main wheels
// Stands: where the flight-deck origin comes to rest, heading in the baker frame (radians), number, length of the straight lead-in.
const heading=deg=>(deg-L.STAND.runwayBearing)*RAD;
const placed=(s,lane)=>{const [a,b]=table(...pointOf(parkedAt(s),EYE_AHEAD));return {a,b,h:s.heading,no:s.id,lead:Math.abs(b-lane(a))-LEAD_TURN};};
export const GATES=Object.fromEntries(Object.values(RCSS.BRIDGE_STANDS).map(s=>[s.id,placed(s,laneAt)]));
export const REMOTE=Object.fromEntries(Object.values(RCSS.STANDS).map(s=>[s.id,placed(s,s.heading>0?()=>N1_B:laneAt)]));
export const OTHERS=Object.fromEntries(PLAN.OTHER_STANDS.map(s=>[s.id,placed(s,s.lane==="N2"?a=>along(LINE_N2,a):laneAt)]));
// Stands with an aircraft, 示意. 9 is free: from there our own aircraft is to be pushed back one day. 4, 7 and 11 are free for room.
export const PARKED={5:0,6:1,8:2,10:0,72:1,90:2}; // stand: colour of the fin
const STANDS=[...Object.values(GATES),...Object.values(REMOTE),...Object.values(OTHERS)];
for(const s of STANDS)s.tight=STANDS.some(q=>q!==s&&Math.hypot(q.a-s.a,q.b-s.b)<43); // no room for a hatched box between the wings
for(const s of STANDS)s.small=STANDS.some(q=>q!==s&&Math.abs(q.h-s.h)<.5&&Math.hypot(q.a-s.a,q.b-s.b)<37); // nor for the outline of an A320
/**
 * Our own parked aircraft. The pictures of ground, ground light and apron are laid out around it, or they would be blurred just
 * where it stands. Whoever draws them must place them there: "groundAround" in the manifest. The panorama keeps the origin.
 */
export const OWN=REMOTE[RCSS.OUR_STAND.id];
const ownAt=(F,R)=>[OWN.a+Math.cos(OWN.h)*F-Math.sin(OWN.h)*R,OWN.b+Math.sin(OWN.h)*F+Math.cos(OWN.h)*R];
// Concrete between CC, N1 and the terminal, and south of W. How far it reaches to the west and east is our own choice.
// It begins at the centre line of N1, which is not quite parallel to anything here: so no wedge of grass or shoulder is left.
const APRON={a0:table(962.5,0)[0],a1:table(1922.5,0)[0]},[N1_A,N1_END]=table(RCSS.POINTS.N1.u,RCSS.POINTS.N1.v);
const CC_A=table(RCSS.POINTS["N1/CC"].u,0)[0],n1At=a=>N1_B+(a-CC_A)*(N1_END-N1_B)/(N1_A-CC_A);
const APRON_2=area(PLAN.APRON_2),ISLANDS=PLAN.ISLANDS.map(i=>area(i.outline));
const onApron=(a,b)=>APRON_2.has(a,b)||a>APRON.a0&&a<APRON.a1&&b>=n1At(a)&&b<wallAt(a)+1&&(a>CC_A-11+(b-N1_B)*(LANE_A-CC_A)/(LANE_B-N1_B)||b>laneAt(a));
/** Finds the nearest of some roads: metres to its edge (negative on it), to its middle and along it. */
export function roadFinder(rows){
  const cells=new Map(),size=32,reach=16,found={edge:0,d:0,half:0,s:0};
  for(const {width,line} of rows){const P=line.map(p=>table(...p));for(let i=1,s=0;i<P.length;i++){const [[x,y],[X,Y]]=[P[i-1],P[i]],r=width/2+reach,l=Math.hypot(X-x,Y-y),row=[x,y,X,Y,width/2,s,l];s+=l;
    for(let q=Math.floor((Math.min(y,Y)-r)/size);q<=(Math.max(y,Y)+r)/size;q++)for(let p=Math.floor((Math.min(x,X)-r)/size);p<=(Math.max(x,X)+r)/size;p++){const k=p+","+q;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(row);}}}
  return (a,b)=>{
    found.edge=found.d=1e9;
    for(const [x,y,X,Y,half,s,l] of cells.get(Math.floor(a/size)+","+Math.floor(b/size))||[]){const dx=X-x,dy=Y-y,t=clamp(((a-x)*dx+(b-y)*dy)/(l*l)),d=Math.hypot(a-x-dx*t,b-y-dy*t);if(d-half<found.edge){found.edge=d-half;found.d=d;found.half=half;found.s=s+t*l;}}
    return found;
  };
}
const apronRoad=roadFinder(Object.values(RCSS.ROADS)),besideRoad=roadFinder(PLAN.ROADS_BESIDE);
// White boxes for ground equipment, to the right of the noses at stands 5, 6 and 7: [u from, to, metres before the wall from, to]. 示意
const EQUIPMENT=[[1402.5,1416.5,17.5,34],[1332.5,1348.5,17.5,34],[1268.5,1280.5,17.5,34]].map(([u0,u1,...wall])=>[table(u0,0)[0],table(u1,0)[0],...wall]);
const DIG={"0":"0x7b6f","1":"0x2492","2":"0x73e7","3":"0x73cf","4":"0x5bc9","5":"0x79cf","6":"0x79ef","7":"0x7249","8":"0x7bef","9":"0x7bcf"};
/** 3x5 block digits: is (x,y) inside digit d drawn in a unit box? */
const digit=(d,x,y)=>{if(x<0||x>=1||y<0||y>=1)return 0;const bit=((y*5)|0)*3+((x*3)|0);return Number(DIG[d])>>(14-bit)&1;};
const number=(s,x,y,w)=>{const k=Math.floor(x/(w*1.35));return k>=0&&k<s.length?digit(s[k],(x-k*w*1.35)/w,y):0;};
// Colours: linear, as the Sentinel-2 pictures of 2020 and 2021 have them (scripts/surroundings.mjs, CREDITS): aprons .226 .212 .181
// before the terminal and .194 .185 .163 beyond, taxiway W .205 .197 .170, runway .072 .072 .067, river .055 .072 .062. The grass is
// .077 .097 .064 there; the haze in its blue is taken out.
function concrete(a,b){
  const s=L.APRON_SLAB,i=Math.floor(a/s),j=Math.floor(b/s),x=a-i*s,y=b-j*s,h=hash(i,j,41),jt=Math.min(x,y,s-x,s-y);
  const n=fbm(a*.045,b*.045,4,42),f=vnoise(a*23,b*23,43),m=fbm(a*1.7,b*1.7,3,44);
  const v=.212*(.97+.06*h)*(.86+.28*n)*(.93+.14*f)*(.94+.12*m);
  set([v*1.04,v*.985,v*.855],.30+.45*smooth(.42,.68,fbm(a*.11+9,b*.11,3,45)));
  // Soft stains of water and dirt, joints with sealant, and in one slab of sixty a sealed crack. 示意
  mul(1-.13*smooth(.5,.8,fbm(a*.06,b*.17,4,46)));const r=smooth(.66,.92,fbm(a*.3+50,b*.3,3,47));paint([.15,.122,.092],r*.14);
  if(jt<.012)paint([.075,.070,.062],.62);else if(jt<.22)mul(.955+.045*(jt-.012)/.208);
  if(h>.984){const c=Math.abs(x-s*.5-(fbm(y*.7,i,3,48)-.5)*1.6);if(c<.011)paint([.075,.072,.066],.5);}
  if(h<.02)mul(1.06);
}
function asphalt(a,b,base=.082){
  const n=fbm(a*.03,b*.03,4,51),f=vnoise(a*27,b*27,52),m=fbm(a*1.3,b*1.3,3,53);
  const v=base*(.88+.24*n)*(.84+.32*f)*(.93+.14*m);set([v*1.01,v*1.005,v*.94],.42+.35*smooth(.45,.7,fbm(a*.09,b*.09,3,54)));
}
function grass(a,b){
  const n=fbm(a*.011,b*.011,4,61),m=fbm(a*.23,b*.23,3,62),f=vnoise(a*9,b*9,63),mow=1+.025*Math.sin(b*.35);
  const c=mix3([.060,.086,.038],[.092,.102,.056],clamp(smooth(.32,.72,n)*.7+(m-.5)*.35+.08));
  const k=(.84+.32*f)*(.90+.20*m)*mow;set([c[0]*k,c[1]*k,c[2]*k],.03);
}
function runwayMarks(u,v){ // u along, v across, from the runway centre
  const av=Math.abs(v),half=1302.5,end=half-Math.abs(u),s=Math.sign(u)||1,inb=Math.abs(u);let k=0;
  if(av>28.9&&av<29.8)k=1; // side stripes
  if(av<.45&&end>95){const q=(end-95)%50;if(q<30)k=1;}
  if(end>6&&end<36&&av>1.5&&av<27.6){if(((av-1.5)%3.6)<1.8)k=1;}
  if(end>46&&end<63){const x=(s>0?-v:v),y=(end-46)/17,txt=s<0?"10":"28";if(Math.abs(x)<11&&number(txt,x+8.4,1-y,7.2))k=1;} // designators
  for(const d of [150,450,600,750])if(end>d&&end<d+22.5&&av>9.5&&av<9.5+(d===150?3:d===450?2:1)*3.6&&((av-9.5)%3.6)<2.6)k=1;
  if(end>300&&end<360&&av>9&&av<19)k=1; // aiming point
  return k&&inb?1:0;
}
export function groundAt(a,b){
  const u=a+A0,v=b+B0,au=Math.abs(u),av=Math.abs(v),half=1302.5;
  // --- runway
  if(av<37.5&&au<half+60){
    asphalt(a,b,av<30?.073:.088);
    const end=half-au;
    if(av<30){
      // Rubber of the touch-downs: thin streaks that lie on each other where most aircraft come down, 250 to 600 m from the threshold.
      const wob=(vnoise(u*.004,3,71)-.5)*2,rub=Math.exp(-(((av-4.4-wob)/3.9)**2))*smooth(110,300,end)*(1-smooth(560,1000,end));
      paint([.020,.020,.021],rub*(.42+.55*smooth(.25,.75,fbm(u*.006,v*2.6,4,72))));
      if(runwayMarks(u,v))paint(WHT,worn(a,b,.88)*(1-rub*.35));
      // Seams between the lanes of the paver, sealed; here and there one of them shows more.
      const seam=Math.abs(((v+150)%5)-2.5);if(seam<.02)paint([.03,.03,.03],.18+.35*smooth(.55,.75,fbm(u*.015,Math.floor((v+150)/5)*7.3,3,55)));
    }else if(av<30.5)paint(WHT,.7);
    return;
  }
  // --- roads: lines are painted at the end, the surface only where there is no concrete
  const {edge:re,d:ra,half:rh,s:along}=apronRoad(a,b),road=re<.15,island=!road&&ISLANDS.some(i=>i.has(a,b));
  const apron=!island&&onApron(a,b),{d:td,edge}=taxiway(a,b);
  if(island)return grass(a,b);
  if(!apron&&!road&&edge>=5)return groundBeside(a,b);
  if(!apron&&edge>0)asphalt(a,b,road?.085:.058);else concrete(a,b);
  // --- taxiway lines
  let yl=td<.09?1:0;const tl=Math.abs(td-3.8);if(tl<1.1)mul(.86+.13*tl/1.1);
  if(!apron&&edge>-.42&&edge<.42&&Math.abs(edge)>.12)yl=1;
  if(LINES.some(l=>segDist(l.P,a,b)<.12))yl=1;
  if(yl)paint(YEL,worn(a,b,.9));
  if(apron){
    // White parking boxes for ground equipment and the edge of the movement area.
    const wall=vOf(b)>450?wallAt(a)-b:99; // metres to the wall of the terminal
    if(wall<40)for(const [x0,x1,y0,y1] of EQUIPMENT){const e=Math.min(a-x0,x1-a,wall-y0,y1-wall);if(e>0&&e<.16||e>0&&((a-x0)%4)<.14&&wall<y1-3)paint(WHT,worn(a,b,.8));}
    for(const s of STANDS){
      const dx=a-s.a,dy=b-s.b;if(dx*dx+dy*dy>17000)continue;const ch=Math.cos(s.h),sh=Math.sin(s.h),F=dx*ch+dy*sh,R=-dx*sh+dy*ch,ar=Math.abs(R);
      // The curve from the taxilane; aircraft come from the west.
      const x=R*Math.sign(s.h),y=F+s.lead;if(y<=0&&y>-LEAD_TURN&&x>-1&&x<LEAD_TURN){const q=Math.abs(Math.hypot(LEAD_TURN-x,y)-LEAD_TURN),t=Math.abs(q-3.8);if(t<.9)mul(.86+.13*t/.9);if(q<.12)paint(YEL,worn(a,b,.92));}
      // Tyre rubber, hydraulic spots and exhaust smudge around the parking position.
      if(F<8&&F>-s.lead){const t0=Math.min(Math.abs(ar-3.8),ar*1.6+.2);if(t0<.9)mul(.78+.2*t0/.9);}
      const oil=Math.hypot(F+17,ar-5.7);if(oil<3.6)paint([.03,.028,.026],(.62*smooth(.40,.74,fbm(a*.9,b*.9,4,81)))*(1-smooth(1.2,3.6,oil)));
      const oil2=Math.hypot((F+4.5)*.8,R);if(oil2<2.2)paint([.035,.033,.03],.5*smooth(.45,.7,fbm(a*1.4,b*1.4,3,82)));
      let line=0;
      if(ar<.12&&F<2&&F>-s.lead)line=1;
      if(Math.abs(F-2)<.16&&ar<1.4)line=1;if((Math.abs(F-.4)<.10||Math.abs(F+1.3)<.10)&&ar<.8)line=1;
      if(F>-s.lead+2&&F<-s.lead+6&&number(s.no,R+2.0,1-(F+s.lead-2)/4,1.6)&&ar>.35)line=1;
      if(line)paint(YEL,worn(a,b,.92));
      // Red equipment clearance envelope (approximate wing/fuselage outline) and hatched keep-clear box.
      const wing=F<-9&&F>-29?19.5:F>=-9&&F<4?lerp(19.5,5,smooth(-9,1,F)):6.5,near=Math.abs(ar-wing);
      if(!s.small&&F<4.5&&F>-43&&near<.14)paint(RED,worn(a,b,.85));
      if(F>4.4&&F<4.6&&ar<5)paint(RED,.8);
      if(!s.tight&&re>1&&ar>20.5&&ar<24&&F>-10&&F<4&&!(wall<40&&EQUIPMENT.some(q=>a>q[0]-2&&a<q[1]+2))){const e=Math.min(ar-20.5,24-ar,F+10,4-F);if(e<.12)paint(WHT,.8);else if((((F+R)%1.6)+1.6)%1.6<.16)paint(WHT,.55);}
    }
    if(wall>16.6&&wall<16.8&&RCSS.terminalFront(a+1302.5+A0)&&!road)paint(RED,.8);
    if(wall<1.2){set([.26,.255,.24],.2);mul(.9+.2*vnoise(a,b,83));}
    helicopters(a,b);
  }
  // Edges and middle of the roads; across a taxiway or its line only short pieces of the edges, as on a crossing.
  if(road){
    const cross=edge<=0||LINES.some(l=>segDist(l.P,a,b)<14),side=Math.abs(ra-rh+.1);
    if(side<.14&&(!cross||((along%2)+2)%2<1))paint(WHT,worn(a,b,.85));if(!cross&&ra<.10&&((along%6)+6)%6<3)paint(WHT,worn(a,b,.85));
    if(ra<rh&&Math.abs(ra-1.9)<.55)mul(.90);
  }
}
/** Circles of the helicopter stands with the line that joins them, and the pad. */
function helicopters(a,b){
  const u=a+1302.5+A0,v=b+B0;if(u<640||u>780||v>335)return;
  const {HELIPAD:H}=PLAN,x=Math.abs(u-H.u),y=Math.abs(v-H.v),far=Math.max(x,y);
  if(far<H.width/2){set([.30,.295,.28],.3);if(far>H.width/2-.8||x>2.6&&x<3.8&&y<5||x<2.7&&y<.6)paint(WHT,.85);return;}
  let line=1e9;
  for(const s of PLAN.HELICOPTER_STANDS){const d=Math.hypot(u-s.u,v-s.v);line=Math.min(line,Math.abs(d-s.radius));if(d>s.radius)line=Math.min(line,segDist([[s.u,s.v],[711,s.v<300?s.v+4:268]],u,v));}
  if(v>206)line=Math.min(line,segDist([[708,206],[712.6,317]],u,v));
  if(line<.12)paint(YEL,worn(a,b,.9));
}
// What is paved on the land side: around the hangar and the cargo sheds in the west, before and beside the terminal, and up to the hangars in the east.
const PAVED=[[[800,500],[945,470],[1012,466],[1012,690],[930,630],[885,590],[835,569],[800,560]],
  [[1012,560],[1600,555],[1982,555],[1982,640],[1700,780],[1530,824.5],[1230,870],[1152,827],[1100,756],[1012,690]],
  [[1520,-120],[1660,-120],[1660,-250],[1520,-250]],[[1015,-256],[1300,-271],[1520,-280],[1520,-205],[1015,-205]]].map(area);
const ISLAND=area(PLAN.FORECOURT.island),PLANTED=PLAN.FORECOURT.blocks.map(area),MAIN=RCSS.TERMINAL.find(t=>t.id==="terminal 1");
/** Everything that is neither runway, taxiway, road nor apron. */
function groundBeside(a,b){
  if(inAirport(a,b)){
    const r=besideRoad(a,b);
    if(r.edge<0){asphalt(a,b,.09);if(r.half>2.9&&r.d<.08&&((r.s%8)+8)%8<4||r.edge>-.35&&r.edge<-.2)paint(WHT,.7);return;}
    if(!PAVED.some(p=>p.has(a,b))||PLANTED.some(p=>p.has(a,b)))return grass(a,b);
    asphalt(a,b,.085);const u=a+1302.5+A0,v=b+B0;
    if(v<560||u<1150||u>1540)return;
    // The forecourt: a field within the loop road, its lanes, and the kerbs before the doors of terminal 1.
    if(ISLAND.has(a,b)){const q=((a%2.8)+2.8)%2.8;if(((b%17)+17)%17<10&&q<.12)paint(WHT,.7);return;}
    const round=segDist([...ISLAND.P,ISLAND.P[0]],a,b);if(round<.3)paint(WHT,.5);else if(Math.abs(round-PLAN.FORECOURT.roadWidth/2)<.08&&((a+b)%8+8)%8<4)paint(WHT,.7);
    const [x,y]=MAIN.from,[X,Y]=MAIN.to,l=Math.hypot(X-x,Y-y),back=((v-y)*(X-x)-(u-x)*(Y-y))/l-MAIN.depth,{kerbs,kerbsAt}=PLAN.FORECOURT;
    if(u>kerbsAt[0]&&u<kerbsAt[1]&&kerbs.some(([from,to])=>back>from&&back<to)){set([.30,.295,.28],.2);mul(.9+.2*vnoise(a,b,83));}
    return;
  }
  // --- the river and its parks, streets, the land below the motorway, and the city
  const u=uOf(a),v=vOf(b),rv=river(a,b);
  if(rv<0){const n=.8+.4*fbm(a*.02,b*.02,3,91);set([.055*n,.072*n,.062*n],.9);return;}
  const st=street(a,b);
  if(AROUND.inFloodLand(u,v)){ // riverside park: lawns, a path along the bank and one along the dike, a few courts
    if(rv<5){set([.12,.115,.10],.3);return;}
    if(Math.abs(rv-16)<2.2||Math.abs(rv-88)<1.6)return asphalt(a,b,.12);
    const i=Math.floor(a/64),j=Math.floor(b/44),x=a-i*64,y=b-j*44;if(rv>26&&rv<82&&hash(i,j,115)<.10&&x>8&&x<48&&y>8&&y<32){set(hash(i,j,116)<.5?[.10,.055,.04]:[.05,.085,.06],.2);return;}
    return grass(a,b);
  }
  if(st.edge<0){
    asphalt(a,b,.092);g.e=st.half>8?1:.7;
    if(st.half>5){const lane=st.d%3.5;if(st.d<.12||st.d>.4&&st.d<.6)paint(YEL,.6);else if(st.d<st.half-3&&lane<.1&&((st.s%10)+10)%10<4)paint(WHT,.6);if(st.half>15&&Math.abs(st.d-1.6)<1.1)grass(a,b);}
    return;
  }
  if(st.edge<4){const n=vnoise(a*.8,b*.8,111);set([.19+.05*n,.182+.05*n,.165+.045*n],.3);return;} // pavements for people
  if(v<0&&v>-420&&u>-420&&u<2330){ // yards of the workshops along 濱江街, and what grows below the motorway
    if(AROUND.toMotorway(u,v)<4)grass(a,b);else{const n=vnoise(a*.09,b*.09,113);if(n>.68)grass(a,b);else{asphalt(a,b,.13+.05*n);}}
    return;
  }
  cityFloor(a,b);
}
const street=roadFinder(AROUND.STREETS.map(([,width,line])=>({width:line.some(([u,v])=>u===233&&v===215)?11:width,line})));
const BLOCK={a:96,b:64,road:9,arterial:14};
/** Lanes between the real streets, 示意: distances and whether (a,b) lies on one. */
const grid={road:false,big:false,i:0,j:0,x:0,y:0};
function streets(a,b){
  const w=BLOCK.a+BLOCK.road,h=BLOCK.b+BLOCK.road;a+=(fbm(b*.0006,a*.0002,2,101)-.5)*180;b+=(fbm(a*.0006+9,b*.0002,2,102)-.5)*140;
  const i=Math.floor(a/w),j=Math.floor(b/h),x=a-i*w,y=b-j*h,ba=((i%6)+6)%6===0,bb=((j%7)+7)%7===0;
  grid.i=i;grid.j=j;grid.x=x;grid.y=y;const ra=ba?BLOCK.arterial:BLOCK.road,rb=bb?BLOCK.arterial:BLOCK.road;
  grid.road=x<ra||y<rb;grid.big=(x<ra&&ba)||(y<rb&&bb);return grid;
}
function cityFloor(a,b){
  const s=streets(a,b);
  if(s.road){asphalt(a,b,s.big?.10:.088);g.e=s.big?1:.62;const x=s.x-(s.big?7:4.5),y=s.y-(s.big?7:4.5);if(Math.min(Math.abs(x),Math.abs(y))<.25&&((a+b)%9+9)%9<4)paint(WHT,.5);return;}
  const n=vnoise(a*.21,b*.21,111);set([.13+.08*n,.128+.075*n,.12+.065*n],.3);if(hash(s.i,s.j,112)<.09)grass(a,b);
}

// ------------------------------------------------------------------ city scene (only ever seen in the baked panorama)
const M={AIRPORT:1,PLANE:2,APT:10,OFFICE:11,GLASS:12,ROOF:13,LAMP:15,T101:16,TREE:17,TRUNK:18,SHEET:19,LAMPW:20,AROUND:21};
const WALLS=[[.44,.43,.40],[.40,.35,.27],[.31,.30,.29],[.36,.26,.21],[.21,.13,.10],[.48,.46,.42],[.34,.34,.31],[.27,.24,.20],[.41,.38,.33]];
const SHEETS=[[.10,.20,.15],[.28,.07,.05],[.32,.33,.34],[.09,.16,.27],[.36,.36,.35]];
function tree(s,r,a,b,z,h,clumps=5){
  const w=h*(.30+.12*r());s.box(a,b,.18+h*.012,.18+h*.012,z,z+h*.5,0,M.TRUNK,r());const sd=r();
  for(let i=0;i<clumps;i++){const q=i/clumps*6.283+r(),d=i?w*(.35+.4*r()):0,k=i?.52+.22*r():.74;s.blob(a+Math.cos(q)*d,b+Math.sin(q)*d,z+h*(.50+.30*r())+(i?0:h*.06),w*k,h*.27*(.8+.4*r()),M.TREE,sd);}
}
function inWindows(a,b,pad=12){const r=relOf(a,b);return r>L.PANO.left-pad&&r<L.PANO.right+pad;}
export function buildCity(all,height=heightOfLand){
  const w=BLOCK.a+BLOCK.road,h=BLOCK.b+BLOCK.road,r=rng(20260721);let count=0;
  const warp=(x,y)=>{let a=x,b=y;for(let i=0;i<4;i++){a=x-(fbm(b*.0006,a*.0002,2,101)-.5)*180;b=y-(fbm(a*.0006+9,b*.0002,2,102)-.5)*140;}return [a,b];};
  const N=Math.ceil(9500/w),J=Math.ceil(9500/h);
  for(let j=-J;j<=J;j++)for(let i=-N;i<=N;i++){
    const [ca,cb]=warp(i*w+w/2,j*h+h/2),d=Math.hypot(ca,cb);if(d>9200)continue;
    const nearby=d<2600,s={tree:(...x)=>{if(forCity(x[1],x[2],6))tree(all,...x);},box:(...x)=>all.box(...x)}; // each house and tree is looked at by itself
    if(AROUND.inFloodLand(uOf(ca),vOf(cb))){ // a park at the river: trees in loose groups, no house
      if(d<4500)for(let q=0;q<5;q++){const a=ca+(r()-.5)*w,b=cb+(r()-.5)*h;if(river(a,b)>9&&AROUND.toMotorway(uOf(a),vOf(b))>4&&AROUND.toStreet(uOf(a),vOf(b))>3&&!inAirport(a,b)&&vnoise(a*.012,b*.012,117)>.45)tree(all,r,a,b,height(a,b),5+5*r(),4);}
      continue;
    }
    const z=height(ca,cb);if(z>26)continue;const sl=Math.hypot(height(ca+70,cb)-z,height(ca,cb+70)-z);if(sl>14)continue;
    const park=hash(i,j,112)<.09,front=inWindows(ca,cb),dx=Math.hypot(ca-T101[0],cb-T101[1]);
    const ba=((i%6)+6)%6===0,bb=((j%7)+7)%7===0,x0=ba?BLOCK.arterial:BLOCK.road,y0=bb?BLOCK.arterial:BLOCK.road;
    if(d<2600&&front&&(park||d<1500||hash(i,j,113)<.5)){ // street trees and parks
      for(let x=x0+6;x<w-2;x+=park?11:10){if(r()<.25)continue;const [a,b]=warp(i*w+x,j*h+y0+2);s.tree(r,a,b,z,6+4.5*r(),d<1100?6:4);}
      if(park)for(let q=0;q<16;q++){const [a,b]=warp(i*w+x0+r()*(w-x0),j*h+y0+r()*(h-y0));s.tree(r,a,b,z,8+6*r(),5);}
    }
    if(park)continue;
    const xinyi=1-smooth(500,1100,dx),mid=1-smooth(900,2600,Math.hypot(ca-T101[0]*.5+400,cb-2300)),density=vnoise(i*.23,j*.23,121);
    const cap=d<3300&&xinyi<.05?Math.min(64,17+Math.max(0,d-420)*.030):150;
    for(let row=0;row<2;row++){
      const depth=(h-y0-4)/2;let x=x0+1;
      while(x<w-7){
        const edge=(ba&&x<x0+20)||(bb&&row===0);
        const [a0,b0]=warp(i*w+x,j*h+h/2),tall=r()<(edge?.42:.14)+.25*mid*density+.5*xinyi;
        let bw=tall?18+r()*16:7+r()*11;bw=Math.min(bw,w-x-1);let fl=tall?7+r()*r()*13+mid*5:3.4+r()*2.2;
        let H=fl*3.15,type=tall?(r()<.45?M.OFFICE:M.APT):M.APT;
        if(xinyi>.1&&r()<.40){H=60+r()*75*xinyi+(r()<.12?70:0);type=r()<.6?M.GLASS:M.OFFICE;bw=Math.min(38,w-x-1);}
        // As high as the quarter is: most houses near the typical height, one of six near that of the tallest tenth, with a tower of 8 to 12 floors among them.
        const [usual,high]=AROUND.heightsAt(uOf(a0),vOf(b0));if(xinyi<=.1)H=tall?(r()<.3&&usual>12.5?27+13*r():lerp(usual,high,.4+.9*r())):usual*(.62+.55*r());
        H=Math.min(H,cap*(.8+.2*r()));
        const hy=Math.min(depth/2-.3,tall?12:7+r()*3),cy=y0+depth*(row+.5)+(row?1:-1)*(depth/2-hy-.4)+2,[a,b]=warp(i*w+x+bw/2,j*h+cy);
        if(d>5200&&!tall&&r()<.35){x+=bw+.6;continue;}
        if([[-1,-1],[1,-1],[1,1],[-1,1],[0,0]].some(([q,k])=>!forCity(a+q*bw/2,b+k*hy)||inMesh(a+q*bw/2,b+k*hy))){x+=bw+.6;continue;}
        const sd=hash(i*97+(x|0),j*89+row,122),rot=(hash(i>>2,j>>2,123)-.5)*.10;
        s.box(a,b,bw/2-.15,hy,z-3,z+H,rot,type,sd,z);count++;
        if(d<5200){ // rooftop sheds, stair heads and tanks are what makes a Taipei roofline
          if(r()<.62)s.box(a+(r()-.5)*bw*.4,b+(r()-.5)*hy*.6,bw*(.14+.24*r()),hy*(.25+.4*r()),z+H,z+H+2.2+r()*1.6,rot,r()<.55?M.SHEET:M.ROOF,r());
          if(r()<.6)s.box(a+(r()-.5)*bw*.6,b+(r()-.5)*hy,1.1,1.1,z+H,z+H+2.6+2*r(),rot,M.ROOF,r());
        }
        x+=bw+(r()<.25?2:.3);
      }
    }
  }
  const s=all;buildT101(s);
  return count;
}
function buildT101(s){
  const [cx,cy]=T101,rot=.12,c=Math.cos(rot),n=Math.sin(rot);
  const ring=(z,w,cut)=>{const h=w/2,k=h-cut;return [[k,-h],[h,-k],[h,k],[k,h],[-k,h],[-h,k],[-h,-k],[-k,-h]].map(([x,y])=>[cx+x*c-y*n,cy+x*n+y*c,z]);};
  const loft=(A,B)=>{for(let i=0;i<8;i++){const j=(i+1)%8;s.tri(A[i],A[j],B[j],M.T101);s.tri(A[i],B[j],B[i],M.T101);}},cap=A=>{for(let i=1;i<7;i++)s.tri(A[0],A[i],A[i+1],M.T101);};
  s.box(cx+60,cy-10,48,40,0,38,rot,M.OFFICE,.31,0);
  // Neighbouring towers: representative shapes at roughly the right places and heights.
  for(const [lon,lat,w,d,h,t] of [[121.5671,25.0342,34,24,272,M.GLASS],[121.5678,25.0379,30,26,212,M.OFFICE],[121.5683,25.0358,28,26,205,M.GLASS],[121.5651,25.0403,30,24,154,M.OFFICE],[121.5617,25.0357,26,30,142,M.GLASS],[121.5601,25.0332,24,24,150,M.OFFICE],[121.5700,25.0333,26,22,138,M.GLASS],[121.5630,25.0381,34,20,118,M.GLASS]]){const [a,b]=ll(lon,lat);s.box(a,b,w/2+4,d/2+4,-2,h*.55,.1,t,(h*.137)%1,0);s.box(a,b,w/2,d/2,h*.55,h,.1,t,(h*.137)%1,0);s.box(a,b,w/2-5,d/2-5,h,h+7,.1,M.ROOF,.4);}
  loft(ring(0,63,5),ring(112,47,5));loft(ring(112,49,5),ring(118,49,5));cap(ring(118,49,5));
  for(let i=0;i<8;i++){const z=118+i*33.6;loft(ring(z,44.5,6.5),ring(z+31.4,53,6.5));loft(ring(z+31.4,55,6.5),ring(z+33.6,55,6.5));cap(ring(z+33.6,55,6.5));cap(ring(z+31.4,55,6.5));}
  let z=386.8;for(const [w0,w1,h,cut] of [[36,36,6,5],[29,33,26,4],[34,34,2,4],[21,21,14,3],[15,17,10,2],[18,18,2,2]]){loft(ring(z,w0,cut),ring(z+h,w1,cut));cap(ring(z+h,w1,cut));z+=h;}
  loft(ring(z,7,1),ring(z+16,5,1));loft(ring(z+16,3.4,.6),ring(508,.7,.1));
}
/** Surface of a traced hit: albedo, night emission and gloss into o. */
const o={r:0,g:0,b:0,er:0,eg:0,eb:0,w:0};
const albedo=(c,k=1)=>{o.r=c[0]*k;o.g=c[1]*k;o.b=c[2]*k;};
const glow=(c,k)=>{o.er+=c[0]*k;o.eg+=c[1]*k;o.eb+=c[2]*k;};
const WARM=[1,.68,.34],COOL=[.80,.92,1],SODIUM=[1,.56,.20],WHITEISH=[1,.86,.66];
const NEON=[[1,.12,.10],[.15,.65,1],[1,.72,.12],[.2,1,.45],[1,.25,.75],[1,1,1]];
function shadeCity(px,py,pz){
  const s=hit.s,i=hit.i,mat=s.mat[i],sd=s.seed[i],q=i*9,p=s.p;o.er=o.eg=o.eb=0;o.w=.2;
  if(mat===M.TREE){const k=.55+.75*hit.v+.35*sd,yellow=vnoise(px*.3,py*.3,131);albedo(mix3([.036,.068,.018],[.078,.105,.028],yellow*.6+sd*.4),k);o.w=.1;glow(SODIUM,.030*Math.exp(-Math.max(0,pz-2)/9));return;}
  if(mat===M.TRUNK){albedo([.07,.055,.04]);return;}
  if(mat===M.LAMP||mat===M.LAMPW){albedo([.5,.5,.5]);glow(mat===M.LAMP?SODIUM:WHITEISH,1);return;}
  if(mat===M.T101){
    const f=(pz/4.2)%1,seg=pz>118&&pz<387?((pz-118)/33.6)%1:0,side=Math.abs(hit.nx)>Math.abs(hit.ny)?py:px,m=((side/1.7)%1+1)%1;
    if(hit.nz>.5||hit.nz<-.5){albedo([.22,.24,.22]);return;}
    const band=f<.34;albedo(band?[.24,.32,.30]:[.095,.155,.145],1+.12*vnoise(side*.4,pz*.3,133));if(m<.1)mul2(.8);if(seg>.93)albedo([.36,.42,.40]);
    if(pz>440)albedo([.42,.44,.45]);
    if(!band&&hash(side/3.4|0,pz/4.2|0,134)<.42)glow(mix3(WARM,COOL,hash(side/3.4|0,pz/4.2|0,135)*.8),.55);
    if(pz>118&&pz<387)glow([.18,.75,.62],seg>.93?.85:.05+.10*(1-seg));else if(pz>=387)glow([.24,.88,.72],.50);else glow([.4,.6,.5],.05);
    return;
  }
  if(mat===M.ROOF||hit.nz>.5&&(mat===M.APT||mat===M.OFFICE||mat===M.GLASS)){const n=vnoise(px*.35,py*.35,136);albedo([.25,.24,.225],.6+.6*n);if(sd>.6&&mat!==M.ROOF)albedo([.14,.23,.17],.6+.6*n);glow(SODIUM,.012);return;}
  if(mat===M.SHEET){const c=SHEETS[(sd*SHEETS.length)|0];albedo(c,(.75+.4*vnoise(px*.4,py*.4+pz,137))*(((px+py)*2%1+1)%1<.15?.75:1));return;}
  // --- facades
  const wx=Math.abs(-hit.nx*p[q+7]+hit.ny*p[q+6])>.5?hit.u:hit.v,base=p[q+8],z=pz-base,top=p[q+5]-pz,fh=mat===M.OFFICE||mat===M.GLASS?3.9:3.15;
  const face=hit.nx>.5?1:hit.nx<-.5?2:hit.ny>0?3:4,fl=Math.floor(z/fh),fz=z/fh-fl,wall=WALLS[(sd*997|0)%WALLS.length],sdi=(sd*1e6)|0;
  const grime=.72+.38*fbm(wx*.35+sd*50,z*.05,3,138)-.10*smooth(3,0,top);
  let pitch=mat===M.APT?3.1+1.3*((sd*31)%1):mat===M.OFFICE?1.6+1.4*((sd*17)%1):1.5,cx=Math.floor(wx/pitch),x=wx/pitch-cx;const h=hash(cx+face*71,fl,sdi);
  const lum=mat===M.APT?.40:.30;let glass=false;
  if(mat===M.GLASS){glass=fz>.16&&x>.05;albedo(glass?mix3([.10,.145,.17],[.17,.215,.23],h*.6+.4*vnoise(wx*.05,z*.03,sdi)):[.24,.26,.27]);}
  else if(mat===M.OFFICE){const ribbon=(sd*53)%1<.5;glass=fz>.34&&fz<.84&&(ribbon?x>.05:x>.22&&x<.92);albedo(glass?[.060+.05*h,.078+.055*h,.090+.06*h]:wall,glass?1:grime);}
  else{
    glass=fz>.30&&fz<.78&&x>.18&&x<.80;const balcony=((sd*29)%1<.6)&&hash(cx,0,sdi)<.5;
    if(balcony){if(fz<.36)albedo(wall,grime*1.08);else if(fz<.92){glass=x>.06;albedo([.050,.056,.058]);if(((x*pitch*5)%1)<.22)albedo([.22,.22,.21],grime);}else albedo(wall,grime*.72);}
    else{albedo(glass?[.055+.06*h,.066+.06*h,.074+.06*h]:wall,glass?1:grime);if(!glass&&fz>.10&&fz<.28&&x>.42&&x<.66&&h<.5)albedo([.40,.40,.38],.9);} // window air conditioners
  }
  if(top<1.1)albedo(wall,grime*.94);
  if(glass)o.w=.9;
  if(glass&&z>fh*.9){const n=hash(cx+face*37,fl,sdi+5);if(n<lum)glow(mix3(WARM,COOL,hash(cx,fl,sdi+6)>.62?.9:.12),(.30+.55*hash(cx,fl,sdi+7))*(.7+.5*fz));}
  if(z<fh*1.1&&z>0){ // shop fronts and signs at street level
    const n=hash(Math.floor(wx/5),face,sdi+8);if(fz>.72||z>fh)albedo(mix3(wall,NEON[(n*6)|0],.45),.6);
    if(n<.62)glow(z>fh*.74&&z<fh*1.06?NEON[(n*9.7)|0]||WHITEISH:WHITEISH,z>fh*.74?.75:.42);
  }
  glow(SODIUM,.085*Math.exp(-z/7));
}
const mul2=k=>{o.r*=k;o.g*=k;o.b*=k;};

// ------------------------------------------------------------------ airport object atlas (drawn here as SVG, plus dirt)
const AT=2048;
export const R={ // name: x,y,w,h in the atlas
  facadeA:[0,0,512,820],facadeB:[512,0,512,820],sign:[1024,0,1024,112],bridge:[1024,112,1024,128],hangarDoor:[1024,240,512,256],hangarWall:[1536,240,256,256],
  towerCab:[1024,496,512,128],towerShaft:[1792,240,128,384],panel:[1536,496,256,128],roof:[1024,624,256,256],cargoWall:[1280,624,512,256],
  busSide:[0,820,512,140],truckSide:[512,820,512,140],tugSide:[0,960,256,128],uld:[256,960,128,128],loader:[384,960,256,128],grille:[640,960,128,128],wheel:[768,960,128,128],cone:[896,960,64,128],vest:[960,960,64,128],
  gpuSide:[2048-256,1024-144,256,140],busFront:[1024,880,128,140],truckFront:[1152,880,128,140],stairs:[1280,880,256,140],cabGlass:[1536,880,128,64],lampHead:[1536,944,128,64],gateSign:[1664,880,128,140],pushFront:[1408,1024,128,64],
  flats:[1792,624,256,256],fence:[1536,1024,512,64],
  deck:[1920,304,128,64],viaductDeck:[1920,368,128,48],fascia:[1920,416,128,64],slope:[1920,480,128,64],ramp:[1920,544,128,80],
  sw:[0,1088,2048,64],redLight:[1920,240,64,64],shopfront:[1024,1024,384,64]
};
const SW=["#e9e9e4","#b9bcbc","#777b7d","#36393c","#17191b","#e2b21c","#c94a1c","#1d5f9e","#1f7a4d","#a81f1f","#8c7b62","#d8d2c2","#50565a","#c9ccd0","#0f2238","#f4f4f0"];
function facadeSvg(night,x0,variant){
  const W=512,H=820,m=H/20,Y=z=>H-z*m,out=[];const rr=rng(77+variant);const T=(x,y,w,h,f,extra="")=>out.push(`<rect x="${x0+x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`);
  T(0,0,W,H,night?"#0a0806":"#cfcbbf");
  // Level 3 band: precast with narrow glazing; level 2: tall lounge glazing; ground floor: bays and doors.
  const glass=(x,z0,w,z1,cols,rows,lit)=>{const y=Y(z1),h=(z1-z0)*m;T(x,y,w,h,night?"#0b0906":"#3c4b52");for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const gw=w/cols,gh=h/rows,k=rr();
    if(night){const on=lit>rr();T(x+c*gw+2.5,y+r*gh+2.5,gw-5,gh-5,on?`rgb(${205+k*50|0},${165+k*45|0},${100+k*60|0})`:"#2a2016");if(on&&r===0)for(let q=0;q<2;q++)T(x+c*gw+6+q*gw*.45,y+r*gh+6,gw*.3,4,"#fffbe8");if(on&&r===rows-1&&k>.35)out.push(`<ellipse cx="${x0+x+c*gw+gw*(.2+.6*rr())}" cy="${y+(r+1)*gh-10}" rx="${5+4*k}" ry="16" fill="#3b2c1c" opacity=".75"/>`);}
    else{const t=r/rows;T(x+c*gw+2.5,y+r*gh+2.5,gw-5,gh-5,`rgb(${50+t*22+k*16|0},${70+t*24+k*18|0},${82+t*22+k*20|0})`);if(k>.6)T(x+c*gw+3,y+r*gh+3,gw-6,(gh-6)*(.2+.4*rr()),"#8d9a98",'opacity=".55"');}}};
  glass(0,12.6,W,15.9,10,1,.8);
  glass(0,5.4,W,11.6,8,3,.9);
  if(!night){for(let c=0;c<=4;c++)T(c*128-3,Y(19),6,m*3,"#a9a597");T(0,Y(17.2),W,4,"#8f8b7e");T(0,Y(16.1),W,3,"#8f8b7e");T(0,Y(12.5),W,m*.8,"#e4e1d7");T(0,Y(5.3),W,m*.75,"#dedbd0");for(let c=0;c<4;c++)T(c*128+30,Y(18.6),68,m*1.0,"#8d8f8a"),[...Array(7)].forEach((_,i)=>T(c*128+30,Y(18.6)+i*6,68,2,"#5f625e"));}
  for(let c=0;c<4;c++){const x=c*128+10,kind=(c+variant*2)%4;
    if(kind===0){T(x,Y(3.9),108,m*3.9,night?"#241a0f":"#5a5f60");for(let i=0;i<14;i++)T(x,Y(3.9)+i*11.4,108,2,night?"#33261a":"#6e7475");}
    else if(kind===1){T(x,Y(3.8),108,m*3.8,night?"#e8c88e":"#41484a");for(let i=0;i<4;i++)T(x+4+i*26,Y(3.6),22,m*3.5,night?"#ffe2a6":"#56666c");T(x,Y(4.5),108,m*.5,night?"#ffd34a":"#d9a514");}
    else if(kind===2){T(x,Y(4.2),108,m*4.2,night?"#8c6f49":"#24282a");T(x+12,Y(1.6),30,m*1.6,night?"#6b5233":"#4b4030");T(x+56,Y(1.9),40,m*1.9,night?"#5a452c":"#6b7072");}
    else{T(x+30,Y(2.6),46,m*2.6,night?"#40301c":"#8a8f8e");T(x+34,Y(2.4),17,m*1,night?"#ffdca0":"#4a585c");T(x,Y(4.3),108,m*.35,night?"#fff0c8":"#c8c8c0");}
  }
  if(!night){for(let c=0;c<=4;c++)T(c*128-9,Y(5),18,m*5,"#b5b1a4");T(0,Y(.5),W,m*.5,"#57554e");}
  return out.join("");
}
export function atlasSvg(night){
  const s=[],T=(n,x,y,w,h,f,e="")=>{const [X,Y]=R[n];s.push(`<rect x="${X+x}" y="${Y+y}" width="${w}" height="${h}" fill="${f}" ${e}/>`);},full=(n,f)=>T(n,0,0,R[n][2],R[n][3],f);
  const text=(n,x,y,size,t,f,w="bold",ls=0)=>{const [X,Y]=R[n];s.push(`<text x="${X+x}" y="${Y+y}" font-family="WenQuanYi Zen Hei, Liberation Sans" font-size="${size}" font-weight="${w}" letter-spacing="${ls}" fill="${f}">${t}</text>`);};
  s.push(facadeSvg(night,0,0),facadeSvg(night,512,1));
  full("sign",night?"#140302":"#9a9c98");text("sign",24,88,84,"臺北松山機場",night?"#ff3a22":"#a51d14");text("sign",560,82,60,"TAIPEI SONGSHAN",night?"#ff3a22":"#a51d14","bold",-1.5);
  full("bridge",night?"#080706":"#c9cbca");if(!night)for(let x=0;x<1024;x+=8)T("bridge",x,16,3,96,"#aeb1b1");for(let i=0;i<12;i++){T("bridge",i*85+14,38,57,34,night?(i%5===3?"#5a4a32":"#ffe6b4"):"#4d5b61");}T("bridge",0,0,1024,14,night?"#0a0a0a":"#8d9192");T("bridge",0,112,1024,16,night?"#0a0a0a":"#74797b");if(!night)T("bridge",0,84,1024,9,"#2f6fa6");
  full("hangarDoor",night?"#0c0a07":"#aab4b8");for(let i=0;i<8;i++){T("hangarDoor",i*64,0,3,256,night?"#1a150d":"#717a7e");if(!night)for(let k=0;k<8;k++)T("hangarDoor",i*64+3+k*7.6,0,2,256,"#9aa4a8");T("hangarDoor",i*64+14,150,36,20,night?"#c9a566":"#5c6a70");}T("hangarDoor",0,0,512,16,night?"#1a1208":"#3a6d96");
  full("hangarWall",night?"#060504":"#b9bfbf");if(!night)for(let i=0;i<32;i++)T("hangarWall",i*8,0,3,256,"#a2a9a9");
  full("towerCab",night?"#1d2a22":"#4a6169");for(let i=0;i<8;i++){T("towerCab",i*64,0,5,128,night?"#050505":"#cfd2d0");T("towerCab",i*64+5,86,59,42,night?"#3b5a48":"#38494f");if(night)T("towerCab",i*64+14,92,30,6,"#9fe0b0");}T("towerCab",0,0,512,8,night?"#0b0b0b":"#d8d9d5");
  full("towerShaft",night?"#0b0906":"#d3d0c6");for(let i=0;i<8;i++)T("towerShaft",54,14+i*46,20,24,night?(i%3?"#c79b5d":"#2a2015"):"#4d5a5e");if(!night){T("towerShaft",0,0,8,384,"#bab7ac");T("towerShaft",120,0,8,384,"#bab7ac");}
  full("panel",night?"#000":"#cbc8bd");if(!night)for(let i=0;i<4;i++){T("panel",i*64,0,2,128,"#9c998f");T("panel",0,i*32,256,1.5,"#aba89d");}
  full("roof",night?"#000":"#8d8b84");if(!night){for(let i=0;i<5;i++)for(let j=0;j<4;j++){T("roof",14+i*49,20+j*60,28,24,"#b9bbb8");T("roof",18+i*49,24+j*60,8,8,"#54585a");T("roof",30+i*49,24+j*60,8,8,"#54585a");}}
  full("cargoWall",night?"#0c0a06":"#bfc3c0");for(let i=0;i<6;i++){T("cargoWall",i*85+12,120,62,136,night?(i%2?"#d9b273":"#1a140c"):"#6f787b");if(!night)for(let k=0;k<11;k++)T("cargoWall",i*85+12,122+k*12,62,2,"#858e90");T("cargoWall",i*85+16,40,54,26,night?(i%3?"#caa262":"#1c160d"):"#4c5b61");}if(!night)T("cargoWall",0,96,512,10,"#2d5e8e");
  // Houses of the town, two kinds side by side: five floors with balconies, grilles and shops below. The fence: 24 m of it, a post every 3 m.
  for(const [x,wall,dark] of [[0,"#b9b2a2","#8d8778"],[128,"#a3a39d","#7d7f7c"]]){T("flats",x,0,128,256,night?"#060504":wall);
    for(let k=0;k<5;k++)for(let i=0;i<4;i++){const y=8+k*49,q=hash(i+x,k,77),shop=k===4;T("flats",x+4+i*31,y+(shop?6:10),shop?28:25,shop?40:24,night?(q>(shop?.35:.55)?(q>.8?"#ffe9c0":"#c79a5a"):"#0c0a08"):shop?["#7c3a32","#3f5f7a","#8a7a3a","#50565a"][q*4|0]:q>.5?"#4a5458":"#5e686a");
      if(!night&&!shop){T("flats",x+4+i*31,y+34,25,9,q>.3?dark:"#c6c3ba");if(q>.6)T("flats",x+12+i*31,y+36,9,6,"#e0dfd8");}}}
  full("fence",night?"#040404":"#8d9791");if(!night){for(let i=0;i<64;i++)T("fence",i*8,8,1.5,56,"#a3aca6");for(let k=0;k<3;k++)T("fence",0,8+k*22,512,2,"#737d77");T("fence",0,0,512,7,"#99a19c");}for(let i=0;i<8;i++)T("fence",i*64,0,5,64,night?"#080808":"#aeb4b0");
  // vehicles
  full("busSide",night?"#050505":"#e6e8e6");T("busSide",0,84,512,14,night?"#050505":"#2473b8");T("busSide",0,98,512,30,night?"#050505":"#d6d9d8");T("busSide",12,22,488,54,night?"#d8dfe0":"#2b3438");for(let i=0;i<8;i++)T("busSide",12+i*61,22,4,54,night?"#111":"#dfe1df");T("busSide",130,18,56,108,night?"#aeb6b8":"#3a464b");T("busSide",330,18,56,108,night?"#aeb6b8":"#3a464b");
  full("truckSide",night?"#050505":"#e8e8e4");T("truckSide",0,60,512,18,night?"#050505":"#d0a21a");if(!night){text("truckSide",150,44,36,"JET A-1","#1c1c1c");T("truckSide",0,122,512,18,"#4a4d4f");for(let i=0;i<9;i++)T("truckSide",i*60,0,2,122,"#c2c3bf");}
  full("tugSide",night?"#050505":"#e2b21c");T("tugSide",24,14,92,44,night?"#141414":"#262d30");T("tugSide",0,96,256,32,night?"#050505":"#2a2c2d");if(!night){T("tugSide",150,40,80,34,"#c79a12");for(let i=0;i<8;i++)T("tugSide",i*32,90,16,6,"#1c1c1c");}
  full("uld",night?"#030303":"#c3c8ca");if(!night){for(let i=0;i<5;i++)T("uld",i*32-1,0,3,128,"#8f9698");T("uld",0,60,128,4,"#8f9698");T("uld",40,14,48,24,"#2c5f93");}
  full("loader",night?"#030303":"#e7e4da");if(!night){T("loader",0,40,256,26,"#26292b");T("loader",0,66,256,62,"#dcab1a");}
  full("grille",night?"#020202":"#25282a");if(!night)for(let i=0;i<9;i++)T("grille",6,8+i*13,116,6,"#474c4f");
  {const [X,Y]=R.wheel;s.push(`<rect x="${X}" y="${Y}" width="128" height="128" fill="${night?"#000":"#15171a"}"/>`);if(!night)s.push(`<circle cx="${X+64}" cy="${Y+64}" r="34" fill="#a9adae"/><circle cx="${X+64}" cy="${Y+64}" r="14" fill="#5c6163"/>`);}
  full("cone",night?"#1a0600":"#e2551a");T("cone",0,48,64,26,night?"#222":"#f2f2ee");
  full("vest",night?"#101204":"#1e2a4a");T("vest",0,34,64,44,night?"#5a7010":"#cfe03a");T("vest",0,52,64,8,night?"#777":"#dcdcdc");T("vest",0,0,64,18,night?"#221":"#e8e4da");T("vest",0,18,64,16,night?"#110c08":"#b48a6c");
  full("busFront",night?"#050505":"#e6e8e6");T("busFront",8,16,112,64,night?"#9aa3a5":"#273034");T("busFront",12,102,26,14,night?"#fff":"#f4f4ea");T("busFront",90,102,26,14,night?"#fff":"#f4f4ea");
  full("truckFront",night?"#050505":"#e8e8e4");T("truckFront",10,20,108,50,night?"#161616":"#273034");T("truckFront",12,96,24,14,night?"#ffe":"#f4f4ea");T("truckFront",92,96,24,14,night?"#ffe":"#f4f4ea");T("truckFront",30,84,68,26,night?"#050505":"#33383a");
  full("stairs",night?"#060606":"#dfe1df");if(!night)for(let i=0;i<14;i++)T("stairs",i*18.3,140-i*10-10,18.3,10,"#777c7f");
  full("cabGlass",night?"#0c1012":"#2a3438");full("lampHead",night?"#ffffff":"#dfe3e6");full("redLight",night?"#ff1a0a":"#7a1510");
  full("gateSign",night?"#caa21a":"#dba916");Object.keys(RCSS.BRIDGES).forEach((d,i)=>{const x=(i%4)*32,y=(i>>2)*70;T("gateSign",x,y,2,70,"#111");text("gateSign",x+(d.length>1?3:7),y+48,d.length>1?25:36,d,"#111");}); // stands 4 to 11
  full("gpuSide",night?"#040404":"#e4e4de");if(!night){T("gpuSide",0,0,256,22,"#1d5f9e");for(let i=0;i<8;i++)T("gpuSide",18,40+i*9,86,5,"#4a4f52");T("gpuSide",122,38,58,72,"#cfd0ca");T("gpuSide",122,38,58,3,"#8a8d8a");T("gpuSide",122,38,3,72,"#8a8d8a");T("gpuSide",196,44,42,26,"#23292c");T("gpuSide",200,80,14,14,"#c2272d");T("gpuSide",220,80,14,14,"#2f8f4e");text("gpuSide",128,17,17,"GPU 90 kVA","#f2f2ee");T("gpuSide",0,122,256,18,"#33383a");}else T("gpuSide",198,46,38,22,"#5fae7c");
  full("pushFront",night?"#050505":"#e2b21c");if(!night)for(let i=0;i<5;i++)T("pushFront",34,14+i*8,60,4,"#3a3d3f");T("pushFront",8,20,16,14,night?"#fff3d8":"#f0efe6");T("pushFront",104,20,16,14,night?"#fff3d8":"#f0efe6");if(!night)for(let i=0;i<8;i++)T("pushFront",i*16,56,8,8,"#1b1b1b");
  // The motorway: roads as wide as the picture, with their lines; the side of a deck, its parapet at the top; a grassy embankment; the ramp of the underpass, black at its end.
  full("deck",night?"#30261a":"#61615d");for(const [x,w] of [[9,1],[24,.7],[39,.7],[54,1],[73,1],[88,.7],[103,.7],[118,1]])T("deck",x,0,w,64,night?"#30261a":"#a9aaa6");T("deck",61.5,0,5,64,night?"#221b12":"#8d8b84");
  full("viaductDeck",night?"#2a2217":"#676762");for(const [x,w] of [[14,2],[63,1.6],[112,2]])T("viaductDeck",x,0,w,48,night?"#2a2217":"#a9aaa6");
  full("fascia",night?"#0c0906":"#9a968c");if(!night){T("fascia",0,0,128,20,"#a5a197");T("fascia",0,20,128,3,"#6f6c65");for(let i=0;i<8;i++)T("fascia",i*16+4,0,3,64,"#8c887f",'opacity=".45"');T("fascia",0,52,128,12,"#7f7b73");}
  full("slope",night?"#040502":"#536138");if(!night)for(let i=0;i<40;i++)T("slope",hash(i,1,77)*120,hash(i,2,77)*60,8,4,hash(i,3,77)<.5?"#46562d":"#616b45",'opacity=".6"');
  for(let i=0;i<16;i++)T("ramp",i*8,0,8,80,night?`rgb(${46-i*2},${36-i*2},${22-i})`:`rgb(${86-i*4},${86-i*4},${84-i*4})`);
  full("shopfront",night?"#e9c78c":"#4a565a");for(let i=0;i<32;i++)T("shopfront",i*32,0,4,64,night?"#1a120a":"#b7b4a8");
  SW.forEach((c,i)=>s.push(`<rect x="${i*128}" y="${R.sw[1]}" width="128" height="64" fill="${night?"#000":c}"/>`));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${AT}" height="1152" viewBox="0 0 ${AT} 1152"><rect width="${AT}" height="1152" fill="${night?"#000":"#888"}"/>${s.join("")}</svg>`;
}
const GLOSSY=["towerCab","cabGlass"];
async function airportAtlas(sharp){
  const raw=async n=>{const {data,info}=await sharp(Buffer.from(atlasSvg(n))).ensureAlpha().raw().toBuffer({resolveWithObject:true});return {data,w:info.width,h:info.height};};
  const day=await raw(false),night=await raw(true);
  const inside=(n,x,y)=>{const r=R[n];return x>=r[0]&&x<r[0]+r[2]&&y>=r[1]&&y<r[1]+r[3];};
  const PLAIN=["deck","viaductDeck","fascia","slope"]; // one picture spans up to 400 m of road: a stain would become a long shadow
  for(let y=0;y<day.h;y++)for(let x=0;x<day.w;x++){
    const k=(y*day.w+x)*4,d=day.data,lum=d[k]*.3+d[k+1]*.59+d[k+2]*.11,blue=d[k+2]>=d[k]&&lum<165;
    const facade=y<820&&x<1024;let gloss=facade&&blue?.95:.22;if(GLOSSY.some(n=>inside(n,x,y)))gloss=.95;
    if((inside("busSide",x,y)||inside("busFront",x,y)||inside("truckFront",x,y)||inside("bridge",x,y))&&lum<100)gloss=.9;
    if(!(facade&&blue)&&y<1088){ // weathering
      const run=fbm(x*.05,y*.006,4,151),spot=fbm(x*.03,y*.03,4,152),low=facade?smooth(700,820,y)*.12:0,even=PLAIN.some(n=>inside(n,x,y)),q=even?.95+.10*spot:clamp(.80+.32*spot-.20*smooth(.55,.85,run)-low,.5,1.08);
      d[k]=Math.min(255,d[k]*q);d[k+1]=Math.min(255,d[k+1]*q*.995);d[k+2]=Math.min(255,d[k+2]*q*.975);
    }
    d[k+3]=gloss*255;
  }
  return {day,night};
}

// ------------------------------------------------------------------ parked aircraft (FlightGear A320-family, GPL-2.0)
function readAC(file){
  const t=fs.readFileSync(file,"latin1").split(/\r?\n/),objects=[];let i=0,cur=null,colours=[];
  const nums=s=>s.trim().split(/\s+/).map(Number);
  while(i<t.length){const l=t[i++];
    if(l.startsWith("MATERIAL")){colours.push(nums(l.split(" rgb ")[1].split("amb")[0]));continue;}
    if(l.startsWith("OBJECT")){cur={name:"",tex:"",loc:[0,0,0],verts:[],faces:[]};objects.push(cur);}
    else if(l.startsWith("name "))cur.name=l.slice(5).replace(/"/g,"");
    else if(l.startsWith("texture "))cur.tex=l.slice(8).replace(/"/g,"");
    else if(l.startsWith("loc "))cur.loc=nums(l.slice(4));
    else if(l.startsWith("numvert ")){const n=+l.split(" ")[1];for(let k=0;k<n;k++){const v=nums(t[i++]);cur.verts.push([v[0]+cur.loc[0],v[1]+cur.loc[1],v[2]+cur.loc[2]]);}}
    else if(l.startsWith("SURF")){let mat=0;while(!t[i].startsWith("refs")){if(t[i].startsWith("mat"))mat=+t[i].split(" ")[1];i++;}const n=+t[i++].split(" ")[1],refs=[];for(let k=0;k<n;k++)refs.push(nums(t[i++]));if((parseInt(l.slice(5))&15)===0&&n>2)cur.faces.push({mat,refs});}
  }
  return {objects,colours};
}
const PLANE={w:2048,h:2560}; // fuselage sheet, then engine, gear and two alternative fins below it
const SKIP=/Inner|Placards|Actuator|Rat|Cargo\d\.|WingtipFence|Cables|ULD|Static-Elements|NurbsPath|LockStay|LightWing|EngineLEAPR\.003|DoorHinge/i;
function buildAirframe(dir,simp,budget){
  const buckets=new Map();
  for(const f of ["A320-216.ac","CFMLEAP1A.ac"]){const {objects}=readAC(path.join(dir,"Models/Fuselage/res",f));
    for(const ob of objects){if(!ob.faces.length||SKIP.test(ob.name))continue;
      const place=ob.tex==="Fuse-Main.png"?[0,0,2048,2048]:ob.tex==="engine-leap1a.png"?[0,2048,512,512]:ob.tex==="LandingGears.png"?[512,2048,512,512]:null;if(!place)continue;
      const small=/Gear|MLG|NLG|SideStay|Fan|Exhaust|Intake/i.test(ob.name),key=small?"detail":ob.name==="Fuselage"?"fuse":"body";
      // Face normals, then smooth within a 40 degree crease.
      const fn=ob.faces.map(fc=>{const n=[0,0,0],v=ob.verts;for(let k=0;k<fc.refs.length;k++){const p=v[fc.refs[k][0]],q=v[fc.refs[(k+1)%fc.refs.length][0]];n[0]+=(p[1]-q[1])*(p[2]+q[2]);n[1]+=(p[2]-q[2])*(p[0]+q[0]);n[2]+=(p[0]-q[0])*(p[1]+q[1]);}return n;});
      const at=new Map(),kp=p=>`${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`;
      ob.faces.forEach((fc,i)=>fc.refs.forEach(r=>{const k=kp(ob.verts[r[0]]);if(!at.has(k))at.set(k,[]);at.get(k).push(i);}));
      const B=buckets.get(key)||{pos:[],nrm:[],uv:[],map:new Map(),idx:[]};buckets.set(key,B);
      ob.faces.forEach((fc,i)=>{const n=fn[i],ln=Math.hypot(...n)||1,ids=fc.refs.map(r=>{const p=ob.verts[r[0]],s=[0,0,0];for(const j of at.get(kp(p))){const m=fn[j],lm=Math.hypot(...m)||1;if((n[0]*m[0]+n[1]*m[1]+n[2]*m[2])/(ln*lm)>.766){s[0]+=m[0];s[1]+=m[1];s[2]+=m[2];}}
          const l=Math.hypot(...s)||1;s[0]/=l;s[1]/=l;s[2]/=l;const u=(place[0]+r[1]*place[2])/PLANE.w,v=(place[1]+(1-r[2])*place[3])/PLANE.h;
          const k=kp(p)+s.map(x=>x.toFixed(2))+u.toFixed(4)+v.toFixed(4);let id=B.map.get(k);if(id===undefined){id=B.pos.length/3;B.map.set(k,id);B.pos.push(...p);B.nrm.push(...s);B.uv.push(u,v);}return id;});
        for(let j=1;j<ids.length-1;j++)B.idx.push(ids[0],ids[j],ids[j+1]);});
    }}
  const out={pos:[],nrm:[],uv:[],idx:[]};
  for(const [key,B] of buckets){
    const attr=new Float32Array(B.pos.length/3*5);for(let i=0;i<B.pos.length/3;i++){attr.set(B.nrm.slice(i*3,i*3+3),i*5);attr.set(B.uv.slice(i*2,i*2+2),i*5+3);}
    const src=new Uint32Array(B.idx),target=Math.floor(budget[key]*3);let [idx]=simp.simplifyWithAttributes(src,new Float32Array(B.pos),3,attr,5,[.35,.35,.35,1.5,1.5],null,Math.min(src.length,target),.5,["LockBorder"].filter(()=>false));
    if(idx.length>target*1.15)[idx]=simp.simplifySloppy(src,new Float32Array(B.pos),3,null,target,.5);
    const re=new Map();for(const i of idx){let k=re.get(i);if(k===undefined){k=out.pos.length/3;re.set(i,k);out.pos.push(...B.pos.slice(i*3,i*3+3));out.nrm.push(...B.nrm.slice(i*3,i*3+3));out.uv.push(...B.uv.slice(i*2,i*2+2));}out.idx.push(k);}
  }
  return out;
}
async function planeAtlas(sharp,dir){
  const read=async(f,w,h)=>(await sharp(path.join(dir,f)).ensureAlpha().resize(w,h,{kernel:"lanczos3"}).raw().toBuffer());
  const S=4096,big=await sharp(path.join(dir,"Models/Liveries/CFM-NEO/4k/SAS-fuselage.png")).ensureAlpha().raw().toBuffer();
  // Remove the airline identity: letters, registration, flags and blue areas become our own plain scheme.
  const k6=S/640;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const k=(y*S+x)*4,X=x/k6,Y=y/k6;let r=big[k],gg=big[k+1],b=big[k+2];
    const lum=r*.3+gg*.59+b*.11,blueness=b-r;
    if(Y<276){ // fuselage sheet; the lower side view mirrors the upper one
      const ym=y>1120&&y<1560?1773-y:y,inr=(x0,x1,y0,y1,v=ym)=>x>x0&&x<x1&&v>y0&&v<y1;
      if(inr(600,1390,275,590)&&lum>146&&lum<238||inr(1355,1995,825,960,y)&&lum>140&&lum<238||inr(222,358,462,512)||inr(415,495,340,412)||inr(565,635,840,925,y)||inr(2610,2800,430,488)||inr(2785,3030,335,371))r=gg=b=228;else{r*=.942;gg*=.942;b*=.942;}
      if(blueness>30){const line=lum>95;r=gg=b=line?212:228;}
    }else if(blueness>30||(X>480&&Y>276&&Y<408&&X<632)){ // fins, sharklets
      const fin=X>480&&Y<408;const t=fin?clamp((Y-276)/132):.5;if(blueness>30||lum>150&&fin){r=lerp(14,24,t);gg=lerp(96,132,t);b=lerp(104,128,t);}
    }
    big[k]=r;big[k+1]=gg;big[k+2]=b;}
  const fus=await sharp(big,{raw:{width:S,height:S,channels:4}}).resize(2048,2048,{kernel:"lanczos3"}).raw().toBuffer();
  const eng=await read("Models/Fuselage/res/engine-leap1a.png",512,512),gear=await read("Models/Fuselage/res/LandingGears.png",512,512);
  const day=Buffer.alloc(PLANE.w*PLANE.h*4,200),night=Buffer.alloc(PLANE.w*PLANE.h*4);
  const put=(src,w,h,X,Y)=>{for(let y=0;y<h;y++)src.copy(day,((Y+y)*PLANE.w+X)*4,y*w*4,(y+1)*w*4);};
  put(fus,2048,2048,0,0);put(eng,512,512,0,2048);put(gear,512,512,512,2048);
  // Two more fin colours, copied from the fin area so other aircraft differ.
  const FX=1536,FY=880,FW=500,FH=430;for(let v=0;v<2;v++)for(let y=0;y<FH;y++)for(let x=0;x<FW;x++){const a=((FY+y)*2048+FX+x)*4,q=((2060+y)*PLANE.w+1030+v*510+x)*4;let r=fus[a],gg=fus[a+1],b=fus[a+2];if(gg-r>30){const c=v?[150,38,44]:[44,58,128],l=gg/114;r=c[0]*l;gg=c[1]*l;b=c[2]*l;}day[q]=r;day[q+1]=gg;day[q+2]=b;}
  for(let y=0;y<PLANE.h;y++)for(let x=0;x<PLANE.w;x++){const k=(y*PLANE.w+x)*4,lum=(day[k]+day[k+1]+day[k+2])/3;day[k+3]=y<2048?(lum<70?235:150):y<2560&&x<512?170:60;
    const dirt=.93+.09*fbm(x*.01,y*.03,4,161);for(let c=0;c<3;c++)day[k+c]=Math.min(255,day[k+c]*dirt);
    // Cabin windows: small dark marks along the two window lines of the fuselage sheet.
    if(x>322&&x<1524&&(y>188&&y<208||y>678&&y<698)&&lum<150){const on=hash(x/29.2|0,y>300?1:0,162);night[k]=255*(on>.25?.85:.12);night[k+1]=night[k]*.86;night[k+2]=night[k]*.62;}
    if(x>85&&x<200&&(y>168&&y<218||y>668&&y<718)&&lum<60){night[k]=46;night[k+1]=40;night[k+2]=30;}
    night[k+3]=255;}
  return {day:{data:day,w:PLANE.w,h:PLANE.h},night:{data:night,w:PLANE.w,h:PLANE.h}};
}

// ------------------------------------------------------------------ airport geometry
export class Mesh{
  constructor(){this.v=[];this.i=[];this.T=[0,0,0,1,0];this.group=0;this.glow=1;this.groups=[];}
  at(a,b,rot=0,z=0){this.T=[a,b,z,Math.cos(rot),Math.sin(rot)];return this;}
  pt(p){const t=this.T;return [t[0]+p[0]*t[3]-p[1]*t[4],t[1]+p[0]*t[4]+p[1]*t[3],t[2]+p[2]];}
  dir(n){const t=this.T;return [n[0]*t[3]-n[1]*t[4],n[0]*t[4]+n[1]*t[3],n[2]];}
  vert(p,n,u,v){this.v.push([...this.pt(p),...this.dir(n),u,v,this.glow]);return this.v.length-1;}
  tri(a,b,c){this.i.push(a,b,c);this.groups.push(this.group);}
  uvOf(region,s,t){const r=typeof region==="string"?R[region]:region;return [(r[0]+1.5+s*(r[2]-3))/AT,(r[1]+1.5+t*(r[3]-3))/1152];}
  /** Quad p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left, seen from outside. */
  quad(p0,p1,p2,p3,region,nu=1,nv=1,uv=[0,0,1,1]){
    const e=[p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]],f=[p3[0]-p0[0],p3[1]-p0[1],p3[2]-p0[2]],n=[e[2]*f[1]-e[1]*f[2],e[0]*f[2]-e[2]*f[0],e[1]*f[0]-e[0]*f[1]],l=Math.hypot(...n)||1;n[0]/=l;n[1]/=l;n[2]/=l; // (a,b,up) is left-handed
    const id=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const s=i/nu,t=j/nv,p=[0,1,2].map(k=>lerp(lerp(p0[k],p1[k],s),lerp(p3[k],p2[k],s),t)),q=this.uvOf(region,lerp(uv[0],uv[2],s),1-lerp(uv[1],uv[3],t));id.push(this.vert(p,n,...q));}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=j*(nu+1)+i;this.tri(id[k],id[k+1],id[k+nu+2]);this.tri(id[k],id[k+nu+2],id[k+nu+1]);}
  }
  /** Tapered box. faces: {side,front,back,top,all} regions; ti = inset of the top on each side [front,back,sides]. */
  box(x0,x1,y0,y1,z0,z1,faces,ti=[0,0,0],nu=1,nv=1,bottom=false){
    const F=k=>faces[k]||faces.all||sw(1),X0=x0+ti[1],X1=x1-ti[0],Y0=y0+ti[2],Y1=y1-ti[2],mx=Math.max(1,Math.round((x1-x0)/nu)),my=Math.max(1,Math.round((y1-y0)/nu)),mz=nv;
    const gx=nu===1?1:mx,gy=nu===1?1:my;
    this.quad([x0,y1,z0],[x1,y1,z0],[X1,Y1,z1],[X0,Y1,z1],F("side"),gx,mz);this.quad([x1,y0,z0],[x0,y0,z0],[X0,Y0,z1],[X1,Y0,z1],faces.side2||F("side"),gx,mz);
    this.quad([x1,y1,z0],[x1,y0,z0],[X1,Y0,z1],[X1,Y1,z1],F("front"),gy,mz);this.quad([x0,y0,z0],[x0,y1,z0],[X0,Y1,z1],[X0,Y0,z1],F("back"),gy,mz);
    this.quad([X0,Y1,z1],[X1,Y1,z1],[X1,Y0,z1],[X0,Y0,z1],F("top"),gx,gy);
    if(bottom)this.quad([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],F("bottom"),1,1);
  }
  cyl(x,y,z0,z1,r0,r1,region,n=12,cap=true,nv=1){
    for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,P=(t,r,z)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,z];
      const base=this.v.length;for(let j=0;j<=nv;j++){const t=j/nv,r=lerp(r0,r1,t),z=lerp(z0,z1,t);this.vert(P(a,r,z),[Math.cos(a),Math.sin(a),0],...this.uvOf(region,i/n,1-t));this.vert(P(b,r,z),[Math.cos(b),Math.sin(b),0],...this.uvOf(region,(i+1)/n,1-t));}
      for(let j=0;j<nv;j++){const k=base+j*2;this.tri(k,k+3,k+1);this.tri(k,k+2,k+3);}
      if(cap&&r1>0){const c=this.vert([x,y,z1],[0,0,1],...this.uvOf(region,.5,0)),p=this.vert(P(a,r1,z1),[0,0,1],...this.uvOf(region,.45,0)),q=this.vert(P(b,r1,z1),[0,0,1],...this.uvOf(region,.55,0));this.tri(c,q,p);}}
  }
  wheel(x,y,r,w){const n=12,side=Math.sign(y)||1;for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,P=(t,yy)=>[x+Math.cos(t)*r,yy,r+Math.sin(t)*r];
    this.quad(P(a,y+w/2),P(a,y-w/2),P(b,y-w/2),P(b,y+w/2),sw(4));
    const U=t=>this.uvOf("wheel",.5+.5*Math.cos(t),.5-.5*Math.sin(t)),c=this.vert([x,y+side*w/2,r],[0,side,0],...this.uvOf("wheel",.5,.5)),p=this.vert(P(a,y+side*w/2),[0,side,0],...U(a)),q=this.vert(P(b,y+side*w/2),[0,side,0],...U(b));side>0?this.tri(c,p,q):this.tri(c,q,p);}}
}
const sw=i=>[i*128+30,R.sw[1]+8,60,44];
function gse(m){
  const wheels=(xs,y,r,w=.28)=>{for(const x of xs)for(const s of [-1,1])m.wheel(x,s*y,r,w);};
  return {
    tug(){m.glow=.6;m.box(-1.6,1.6,-.78,.78,.34,.98,{side:"tugSide",all:sw(5),front:"grille"});m.box(-1.0,.35,-.7,.7,.98,1.95,{all:"cabGlass",top:sw(5)},[.28,.1,.06]);wheels([-1.05,1.05],.7,.34);m.box(-.9,.2,-.1,.1,1.95,2.08,{all:sw(6)});},
    dolly(load=true){m.glow=.3;m.box(-1.6,1.6,-1.15,1.15,.42,.56,{all:sw(2)});wheels([-1.1,1.1],.95,.22,.16);m.box(1.6,2.6,-.05,.05,.35,.45,{all:sw(3)});if(load)m.box(-1.5,1.5,-1.08,1.08,.58,2.18,{all:"uld",top:sw(13)},[0,.35,0]);},
    belt(){m.glow=.4;m.box(-3.4,1.4,-.9,.9,.4,1.0,{side:"loader",all:sw(5)});m.box(.5,1.4,-.85,-.1,1.0,1.9,{all:"cabGlass",top:sw(15)},[.2,.05,.05]);wheels([-2.4,.6],.8,.36);m.quad([-4.2,.75,.75],[3.2,.75,2.9],[3.2,.05,2.9],[-4.2,.05,.75],sw(3));m.quad([-4.2,.75,.5],[3.2,.75,2.65],[3.2,.75,2.9],[-4.2,.75,.75],sw(11));m.quad([3.2,.05,2.65],[-4.2,.05,.5],[-4.2,.05,.75],[3.2,.05,2.9],sw(11));},
    fuel(){m.glow=1;m.box(1.9,4.2,-1.2,1.2,.6,2.7,{side:"truckFront",front:"truckFront",all:sw(15)},[.35,0,.08]);m.box(-4.4,1.7,-1.22,1.22,.95,2.95,{side:"truckSide",all:sw(0)},[.1,.1,.18]);m.box(-4.3,3.6,-.7,.7,.5,.95,{all:sw(3)});wheels([-3.4,-2.2,3.0],1.05,.5,.34);m.box(2.7,3.0,-.5,.5,2.7,2.86,{all:"redLight"});},
    bus(){m.glow=1;m.box(-6.4,6.4,-1.45,1.45,.35,2.86,{side:"busSide",front:"busFront",back:"busFront",all:sw(0)},[.12,.08,.06],3.2);wheels([-4.3,4.3],1.3,.48,.32);m.box(-3,2,-.9,.9,2.86,3.05,{all:sw(1)});},
    pushback(){m.glow=.8;m.box(-3.4,3.4,-1.35,1.35,.45,1.25,{side:"tugSide",front:"pushFront",back:"pushFront",all:sw(0)},[.1,.1,.06]);m.box(-3.0,.9,-1.0,1.0,1.25,1.42,{all:sw(11)});m.box(1.4,2.9,-1.1,1.1,1.25,2.15,{all:"cabGlass",top:sw(5)},[.35,.12,.1]);wheels([-2.2,2.2],1.2,.55,.42);m.box(1.9,2.2,-.4,.4,2.15,2.3,{all:"redLight"});m.box(-6.8,-3.4,-.09,.09,.55,.73,{all:sw(9)});},
    gpu(){m.glow=.5;m.box(-1.5,1.5,-.8,.8,.45,1.75,{side:"gpuSide",front:"gpuSide",back:"gpuSide",all:sw(0)},[.05,.05,.03]);wheels([-1,1],.7,.28,.18);m.box(1.5,2.6,-.05,.05,.5,.6,{all:sw(3)});m.cyl(-1.1,.45,1.75,2.15,.06,.06,sw(3),6);},
    stairs(){m.glow=.4;m.box(-3.6,1.6,-1.0,1.0,.4,.95,{all:sw(0)});m.quad([-3.2,1.0,.9],[1.8,1.0,3.8],[1.8,1.0,4.9],[-3.2,1.0,1.9],"stairs",2,1);m.quad([1.8,-1.0,3.8],[-3.2,-1.0,.9],[-3.2,-1.0,1.9],[1.8,-1.0,4.9],"stairs",2,1);m.quad([-3.2,-1,.9],[-3.2,1,.9],[1.8,1,3.8],[1.8,-1,3.8],"stairs",1,2);m.box(1.8,3.0,-1.0,1.0,3.62,3.8,{all:sw(1)});for(const y of [-.8,.8]){m.box(1.7,1.85,y-.07,y+.07,.9,3.65,{all:sw(1)});m.box(2.7,2.85,y-.07,y+.07,.4,3.65,{all:sw(1)});m.quad([1.8,y,.95],[2.8,y,3.5],[2.8,y,3.62],[1.8,y,1.07],sw(1));}m.box(1.7,2.85,-.9,.9,2.1,2.2,{all:sw(1)});for(const y of [-1,1])m.box(1.8,3.0,y-.03,y+.03,3.8,4.85,{all:sw(1)});wheels([-2.6,.9],.85,.36);},
    cone(){m.glow=.2;m.box(-.19,.19,-.19,.19,0,.04,{all:sw(3)});m.cyl(0,0,.04,.72,.14,.035,"cone",8,false);},
    person(){m.glow=.35;m.cyl(0,-.09,0,.86,.075,.10,sw(14),6,false);m.cyl(0,.09,0,.86,.075,.10,sw(14),6,false);m.cyl(0,0,.84,1.44,.20,.23,[960,994,64,40],8,true);m.cyl(0,.27,.82,1.42,.05,.065,[960,994,64,40],5,false);m.cyl(0,-.27,.82,1.42,.05,.065,[960,994,64,40],5,false);m.cyl(0,0,1.46,1.70,.09,.10,[960,980,64,12],7,true);m.cyl(0,0,1.66,1.80,.125,.09,sw(5),7,true);},
    pickup(){m.glow=.8;m.box(-2.4,2.4,-.95,.95,.42,1.05,{side:sw(5),all:sw(5),front:"grille"},[.05,.03,.03]);m.box(-.5,1.3,-.88,.88,1.05,1.78,{all:"cabGlass",top:sw(5)},[.45,.15,.1]);wheels([-1.55,1.55],.88,.38,.24);m.box(.1,.35,-.55,.55,1.78,1.92,{all:"redLight"});}
  };
}
/** The models that drive about, all in one mesh, and which triangles belong to which. */
export function buildMovers(){
  const mesh=new Mesh(),cars=gse(mesh),parts=[];
  for(const [name,build] of [["pickup",()=>cars.pickup()],["bus",()=>cars.bus()],["train",()=>{cars.tug();for(let i=0;i<3;i++){mesh.at(-3.9-i*3.9,0);cars.dolly(i!==1);}}],["fuel",()=>cars.fuel()]]){mesh.at(0,0);const start=mesh.i.length;build();parts.push({name,start,count:mesh.i.length-start});}
  return {mesh,parts};
}
// Between stands 71 to 74 and the taxilane E, on the islands beside the road that crosses it, and in front of the terminal, clear of
// the wing tips and of the roads. 示意
// The bay of the front between bridges 6 and 5 at u 1414.2 to 1424.9 stays free up to the road, for a door for vehicles.
export const MASTS=[...[[1374.5,382],[1440,378],[1490.6,370],[1567.5,344],[1652,316],[1050,592]].map(p=>[...table(...p),26]),...[1218.5,1290.5,1436.5].map(u=>{const a=table(u,0)[0];return [a,wallAt(a)-3,26];})];
// Pieces of the terminal: where the west end of the front lies, the direction along it, metres; high: the bays with a raised part and the sign. 示意
const SECTIONS=RCSS.TERMINAL.map(({id,from,to,depth})=>{const [a,b]=table(...from),[x,y]=table(...to),length=Math.hypot(x-a,y-b);
  return {a,b,rot:Math.atan2(y-b,x-a),length,depth,bays:Math.max(1,Math.round(length/11.7)),top:id==="terminal 1 end"?12:19,high:id==="terminal 1"?[10,18]:[0,0]};});
/**
 * Movable bridges. At a stand with an aircraft the last one is at its first door on the left, and the other one is folded back, 示意:
 * where the chart draws it, its head would touch the wing. All others stand as the chart draws them.
 */
function armsOf({id,arms}){
  const s=PARKED[id]===undefined?null:GATES[id];
  return arms.map(([p,q],i)=>{
    const from=table(...p),docked=!!s&&i===arms.length-1;
    if(docked)return {from,to:[s.a-3.1*Math.cos(s.h)+4.6*Math.sin(s.h),s.b-3.1*Math.sin(s.h)-4.6*Math.cos(s.h)],docked};
    return {from,to:s?[from[0]-4.6,from[1]-12.2]:table(...q),docked};
  });
}
const TOWER=table(1218.5,-234);
// Hangars east of the terminal: north-west corner, direction along the front, front, depth and height. Outlines from the chart, heights and looks 示意.
const HANGARS=[[1602,537,35.5,119,17],[1662,552.3,52.7,43.3,14],[1788.7,520.1,52,53.6,17],[1976,454,152,58.3,19],[1531,692.6,110.4,51.3,17]].map(([u,v,...size])=>[...table(u,v),-.284,...size]);
/** Fills two meshes: near is drawn as geometry, far only throws shadows and stands in the pictures of the horizon. */
export function buildAirport(near,far,air){
  const cars=gse(near);let m=near;
  // --- terminal: bays of about 12 m with a recessed ground floor, slab edges, columns, fins and roof plant; heights and looks are 示意
  let bay=0;
  for(const S of SECTIONS){
    const w=S.length/S.bays,T=S.top,D=S.depth,on=()=>m.at(S.a,S.b,S.rot);m.group=1;on();
    for(let i=0;i<S.bays;i++,bay++){const x=i*w,hi=i>=S.high[0]&&i<S.high[1]?4:0,top=T+hi,reg=(bay*7)%3?"facadeA":"facadeB";m.glow=.75+.25*hash(bay,3,171);
      m.quad([x+w,0,0],[x,0,0],[x,0,T],[x+w,0,T],reg,3,4,[0,0,1,T/20]);
      if(hi)m.quad([x+w,6,T],[x,6,T],[x,6,top],[x+w,6,top],"cargoWall");
      for(let k=0;k<(D>40?2:1);k++){const d=D>40?D/2:D;m.quad([x+w,k*d,T],[x,k*d,T],[x,(k+1)*d,T],[x+w,(k+1)*d,T],"roof",1,2);}
      m.box(x,x+w,-1.7,0,4.45,4.95,{all:sw(11)},[0,0,0],6,1,true); // first floor slab
      m.box(x,x+w,-2.6,.4,T-1.4,T-.95,{all:sw(0)},[0,0,0],6,1,true); // roof overhang
      m.box(x-.35,x+.35,-1.35,-.65,0,4.5,{all:sw(11)},[0,0,0],1,2);
      for(let k=0;k<2;k++)m.box(x+k*w/2-.07,x+k*w/2+.07,-.55,0,5.1,T-1.4,{all:sw(1)},[0,0,0],1,2);
      if(D>30&&i%4===1)m.box(x+2,x+9,16,24,top,top+2.8,{all:"hangarWall",top:sw(1)});if(D>40&&i%5===2)m.cyl(x+6,34,T,T+2.4,1.6,1.6,sw(13),10);
    }
    m.glow=.6;const L=S.length,n=Math.ceil(D/12);
    m.quad([L,D,0],[L,0,0],[L,0,T],[L,D,T],"facadeB",n,4,[0,0,Math.min(1,D/12),T/20]);
    m.quad([0,0,0],[0,D,0],[0,D,T],[0,0,T],"panel",n,3);m.quad([0,D,0],[L,D,0],[L,D,T],[0,D,T],"panel",S.bays,2);
    if(S.high[1]){m.glow=1.6;m.at(S.a+Math.cos(S.rot)*w*(S.high[0]+S.high[1])/2,S.b+Math.sin(S.rot)*w*(S.high[0]+S.high[1])/2-1.4,S.rot);
      for(let k=0;k<8;k++)m.box(-24+k*6.6,-23.8+k*6.6,.4,.7,18,22.6,{all:sw(2)});m.quad([25,0,19.3],[-25,0,19.3],[-25,0,24.3],[25,0,24.3],"sign",10,1);m.quad([-25,.3,19.3],[25,.3,19.3],[25,.3,24.3],[-25,.3,24.3],sw(2),5,1);}
  }
  // --- passenger bridges: the fixed part from the wall to its tip high above the road, a stand number, and the movable arms
  m.group=2;
  Object.values(RCSS.BRIDGES).forEach((B,k)=>{
    const [ra,rb]=table(...B.root),[ta,tb]=table(...B.tip),len=Math.hypot(ta-ra,tb-rb),rot=Math.atan2(tb-rb,ta-ra),half=B.width/2;
    m.glow=.8;m.at(ra,rb,rot);m.box(-.5,len,-half,half,4.3,7.3,{side:"bridge",side2:"bridge",all:sw(1)},[0,0,0],6,1,true);
    for(const x of [3.4,len-3.4])m.box(x-.3,x+.3,-half+.4,half-.4,0,4.3,{all:sw(1)},[0,0,0],1,2);
    const q=[R.gateSign[0]+(k%4)*32+1,R.gateSign[1]+(k>>2)*70+1,30,68];m.glow=1.2;m.at(ta,tb,rot+Math.PI/2);
    m.quad([.8,-.6,7.4],[-.8,-.6,7.4],[-.8,-.6,10.9],[.8,-.6,10.9],q);m.quad([-.8,-.5,7.4],[.8,-.5,7.4],[.8,-.5,10.9],[-.8,-.5,10.9],sw(2));
    for(const {from,to,docked} of armsOf(B)){
      const [x,y]=from,dx=to[0]-x,dy=to[1]-y,l=Math.hypot(dx,dy),turn=Math.atan2(dy,dx);m.glow=.8;
      m.at(x,y);m.cyl(0,0,0,3.9,.55,.55,sw(1),8,false,2);m.cyl(0,0,3.6,7.3,2.3,2.3,"panel",10,true,1);
      m.at(x,y,turn);m.box(2,l*.56,-1.65,1.65,4.35,7.15,{side:"bridge",side2:"bridge",all:sw(1)},[0,0,0],6,1,true);m.box(l*.5,l-1.2,-1.4,1.4,4.2,6.9,{side:"bridge",side2:"bridge",all:sw(13)},[0,0,0],6,1,true);
      m.box(l*.74-.35,l*.74+.35,-1.9,1.9,.9,4.2,{all:sw(2)},[0,0,0],1,2);m.wheel(l*.74,-1.6,.55,.5);m.wheel(l*.74,1.6,.55,.5);
      m.at(to[0],to[1],docked?GATES[B.id].h+Math.PI/2:turn);m.box(docked?-1.8:-3.4,docked?2.6:.2,-1.9,1.9,3.7,7.1,{all:"bridge",top:sw(1),front:sw(3)},[0,0,0],2,1,true);
    }
  });
  // --- ground equipment, people and cones, in metres ahead of the flight deck and to the right. At our own stand src/ground.mjs draws them.
  m.group=3;
  const by=(s,name,F,Q,deg,...x)=>{const c=Math.cos(s.h),q=Math.sin(s.h);m.at(s.a+F*c-Q*q,s.b+F*q+Q*c,s.h+deg*RAD);cars[name](...x);};
  for(const id of [5,6]){const s=GATES[id],train=(F,Q,n,deg)=>{for(let i=0;i<n;i++)by(s,"dolly",F-3.9*i,Q,deg,i===0);}; // the two stands before the eyes of who sits on stand 88
    by(s,"belt",-13.9,6.4,-86);by(s,"tug",-8.6,10.2,4);train(-12.5,10.4,2,2);by(s,"person",-12,7.6,0);by(s,"person",3.6,5.2,0);by(s,"gpu",5.4,8,190);for(const Q of [-19.5,19.5])by(s,"cone",-9,Q,0);}
  by(GATES[5],"fuel",-15.5,14.5,182);by(GATES[6],"bus",9.6,11,92);by(GATES[8],"belt",-13.9,6.4,-86);by(GATES[8],"stairs",-28,-6.2,92);by(GATES[10],"gpu",5.4,8,190);
  // Parked in the white boxes: rows towards the terminal.
  const row=(u,before,name,deg=0,...x)=>{const a=table(u,0)[0];m.at(a,wallAt(a)-before,deg*RAD+Math.PI/2);cars[name](...x);};
  row(1404.5,22,"stairs",180);row(1408.5,22,"stairs",181);row(1412.7,23,"pushback",178);row(1334.5,23,"bus",180);row(1339,21,"belt",179);row(1343,21,"belt",181);
  for(let i=0;i<2;i++){row(1271,19.5+i*3.9,"dolly",0,i%2===0);row(1275,19.5+i*3.9,"dolly",1,i%3!==0);}
  {const s=REMOTE[72];by(s,"gpu",5.4,9.5,190);by(s,"belt",-13.9,6.4,-86);by(s,"stairs",1.6,-6.2,92);by(s,"person",3,7,0);by(s,"person",-12,9,0);by(s,"pickup",9,-12,100);by(s,"cone",-9,-19.5,0);}
  // --- all other buildings, tanks, the fence and the arrester bed: few faces each, they are only ever seen from a distance
  /** Upright walls round an outline [u,v], and a flat roof. */
  const house=(outline,height,wall,roof="roof")=>{
    let P=outline.map(p=>table(...p));if(P.reduce((s,[x,y],i)=>{const [X,Y]=P[(i+1)%P.length];return s+x*Y-X*y;},0)>0)P.reverse();
    m.at(0,0);P.forEach((p,i)=>{const q=P[(i+1)%P.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(1,Math.round(l/34)),at=k=>[lerp(p[0],q[0],k/n),lerp(p[1],q[1],k/n)],part=wall==="flats"?[(i%2)/2,0,(i%2)/2+.5,1]:[0,0,Math.min(1,Math.max(.17,l/n/34)),1];
      for(let k=0;k<n;k++)m.quad([...at(k),0],[...at(k+1),0],[...at(k+1),height],[...at(k),height],wall,1,1,part);});
    const left=P.map((p,i)=>m.vert([...p,height],[0,0,1],...m.uvOf(roof,...[0,1].map(k=>(p[k]-Math.min(...P.map(q=>q[k])))/(Math.max(...P.map(q=>q[k]))-Math.min(...P.map(q=>q[k])))))));
    const turn=(i,j,k)=>{const [a,b,c]=[i,j,k].map(n=>m.v[n]);return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);};
    while(left.length>2){const n=left.length,i=left.findIndex((_,i)=>{const [a,b,c]=[left[(i+n-1)%n],left[i],left[(i+1)%n]];return turn(a,b,c)<0&&!left.some(p=>p!==a&&p!==b&&p!==c&&turn(a,b,p)<=0&&turn(b,c,p)<=0&&turn(c,a,p)<=0);});
      if(i<0)throw Error("roof");m.tri(left[(i+n-1)%n],left[i],left[(i+1)%n]);left.splice(i,1);}
  };
  m.glow=.8;for(const {height,wall,outline} of PLAN.BUILDINGS)house(outline,height,wall);
  for(const [u,v,r] of PLAN.TANKS.places){m.at(...table(u,v));m.cyl(0,0,0,PLAN.TANKS.height,r,r,sw(0),14);}
  for(const [x,y,rot,length,depth,h] of HANGARS){m.at(x,y,rot);const X=length/2,Z=h*1.4,n=Math.max(1,Math.round(length/40));
    m.quad([length,0,0],[0,0,0],[0,0,h],[length,0,h],"hangarDoor",n,1);m.quad([length,0,h],[0,0,h],[X,0,Z],[X,0,Z],"hangarWall");m.quad([0,0,0],[0,depth,0],[0,depth,h],[0,0,h],"hangarWall",2,1);m.quad([length,depth,0],[length,0,0],[length,0,h],[length,depth,h],"hangarWall",2,1);
    m.quad([0,depth,0],[length,depth,0],[length,depth,h],[0,depth,h],"hangarWall");m.quad([0,depth,h],[length,depth,h],[X,depth,Z],[X,depth,Z],"hangarWall");m.quad([X,0,Z],[0,0,h],[0,depth,h],[X,depth,Z],"hangarWall",1,2);m.quad([length,0,h],[X,0,Z],[X,depth,Z],[length,depth,h],"hangarWall",1,2);}
  m.at(0,0);m.glow=.3;
  for(const {line,height} of PLAN.FENCES)for(let i=1;i<line.length;i++){let [p,q]=[line[i-1],line[i]].map(p=>table(...p));const l=Math.hypot(q[0]-p[0],q[1]-p[1]),x=(p[0]+q[0])/2,y=(p[1]+q[1])/2;
    if(!inAirport(x-(q[1]-p[1])/l,y+(q[0]-p[0])/l))[p,q]=[q,p]; // it shows its side towards the airport
    for(let k=0,n=Math.ceil(l/40);k<n;k++){const [a,b]=[k/n,(k+1)/n].map(t=>[lerp(p[0],q[0],t),lerp(p[1],q[1],t)]);m.quad([...a,0],[...b,0],[...b,height],[...a,height],"fence",1,1,[0,0,Math.min(1,l/n/24),1]);}}
  {const {from,to,width,height}=PLAN.ARRESTER,[a,b]=table(from,-width/2);m.at(a,b);m.box(0,to-from,0,width,0,height,{all:sw(2),top:"roof"},[0,0,0],62,1);}
  // The first houses of the town beside W, 示意, beyond the street that runs along the fence there: whoever taxis sees them from 70 m.
  {const r=rng(77),line=PLAN.FENCES.find(f=>f.id==="south-west").line.filter(([u,v])=>u>=-60&&v>140&&u<1100);
    for(let i=1,x=6;i<line.length;i++){const [p,q]=[table(...line[i-1]),table(...line[i])],l=Math.hypot(q[0]-p[0],q[1]-p[1]);
      for(;;){const w=11.6+6*r(),d=10+3*r(),h=13+4*(r()*3|0);if(x+w>l)break;const rot=Math.atan2(q[1]-p[1],q[0]-p[0]),k=(r()*2|0)/2;m.at(lerp(p[0],q[0],x/l),lerp(p[1],q[1],x/l),rot);const uv=[k,0,k+.5,Math.min(1,h/17)],back=2*r();m.glow=.6+.4*r();
        const y=[11,15,19,23,27,31,35,39,43,46].map(n=>n+back).find(y=>[[0,y],[w,y],[w/2,y],[0,y+d],[w,y+d],[w/2,y+d]].every(([s,t])=>{const [a,b]=m.pt([s,t,0]);return forCity(a,b,9);}));
        if(y!==undefined){const wall=(p,q)=>m.quad([...p,-1],[...q,-1],[...q,h],[...p,h],"flats",1,1,uv);wall([w,y],[0,y]);wall([0,y],[0,y+d]);wall([w,y+d],[w,y]);wall([0,y+d],[w,y+d]);m.quad([0,y+d,h],[w,y+d,h],[w,y,h],[0,y,h],"roof");}
        x+=w+(r()<.2?7:.4);}
      x=Math.max(4,x-l);}}
  // The motorway, its bridges and the houses along it: one piece of its own, which no other view may lose.
  m.group=4;near.around=buildSurroundings(m,{table,outside:(u,v)=>{const [a,b]=table(u,v);return !inAirport(a,b)&&segDist(GROUNDS_RING,a,b)>5;},random:rng(131)});
  // --- floodlight masts
  for(const [a,b,h] of MASTS){const n=near;n.group=3;n.glow=3;n.at(a,b,0);n.cyl(0,0,0,h,.34,.16,sw(13),8,true,6);n.box(-1.9,1.9,-.35,.35,h-.4,h,{all:sw(2)});n.box(-1.9,1.9,-1.0,-.35,h-.5,h+.25,{side2:"lampHead",all:sw(2)},[0,0,0],1,1,true);n.box(-.7,.7,-.7,.7,0,1,{all:sw(5)});}
  // --- control tower on the north side of the runway, where the chart draws it; how it looks and how high it is, is 示意
  m=near;m.group=3;m.glow=1;
  m.at(...TOWER);m.cyl(0,0,8,42,4.2,3.6,"towerShaft",16,false,6);m.cyl(0,0,42,44.5,3.6,7.2,sw(11),16,false);m.cyl(0,0,44.5,46,7.2,7.2,sw(0),16,true);m.cyl(0,0,46,50.2,6.0,7.0,"towerCab",16,false);m.cyl(0,0,50.2,51.2,7.6,7.4,sw(0),16,true);m.cyl(0,0,51.2,60,.18,.08,sw(9),6,true);m.cyl(2.5,1,51.2,54,.9,.9,sw(15),10,true);m.box(-.4,.4,-.4,.4,60,60.7,{all:"redLight"});
  // --- far objects (only in the picture of the horizon): vehicles between the hangars
  m=far;m.group=5;
  for(let k=0;k<6;k++){m.at(...table(1690+k*16,508-k*4+(k%2)*5),.3*k);gse(m)[["bus","fuel","stairs","belt","pushback","fuel"][k]]();}
  // --- aircraft
  const plane=(mesh,s,fin,lod,stretch=0)=>{const A=air[lod],base=mesh.pv.length;const ch=Math.cos(s.h),sh=Math.sin(s.h);
    const n=A.pos.length/3;for(let i=0;i<n;i++){let x=A.pos[i*3]+16.474,y=A.pos[i*3+1]+4.39,z=A.pos[i*3+2];const Fw=-x,Rt=-z;let u=A.uv[i*2],v=A.uv[i*2+1];
      if(fin&&u*2048>1530&&u*2048<2036&&v*2560>878&&v*2560<1312&&A.pos[i*3+1]>1.4){u=(u*2048-1536+1030+(fin-1)*510)/2048;v=(v*2560-880+2060)/2560;}
      const nF=-A.nrm[i*3],nR=-A.nrm[i*3+2];mesh.pv.push([s.a+Fw*ch-Rt*sh,s.b+Fw*sh+Rt*ch,Math.max(0,y-.02),nF*ch-nR*sh,nF*sh+nR*ch,A.nrm[i*3+1],u,v,s.lit??1]);}
    for(let i=0;i<A.idx.length;i+=3){mesh.pi.push(base+A.idx[i],base+A.idx[i+1],base+A.idx[i+2]);mesh.pg.push(s.g||0);}};
  for(const q of [near,far]){q.pv=[];q.pi=[];q.pg=[];}
  for(const [id,fin] of Object.entries(PARKED))plane(near,{...(GATES[id]||REMOTE[id]),g:REMOTE[id]?3:id>7?2:1},fin,REMOTE[id]?0:1);
  {const [a,b]=table(1760,470);plane(far,{a,b,h:heading(300),lit:.1},0,0);}
}
/** Trees and shrubs on the airport boundary, traced into the panorama. */
function boundaryTrees(s){
  const r=rng(909);
  // Behind the fence in the north, and around the forecourt.
  const row=(line,step,out,high)=>{for(let i=1,x=0;i<line.length;i++){const [p,q]=[table(...line[i-1]),table(...line[i])],l=Math.hypot(q[0]-p[0],q[1]-p[1]);for(;x<l;x+=step){const a=lerp(p[0],q[0],x/l)+(q[1]-p[1])/l*out,b=lerp(p[1],q[1],x/l)-(q[0]-p[0])/l*out;if(r()<.8&&!inAirport(a,b)===out>0)tree(s,r,a+r()*4,b,0,high+r()*5,6);}x-=l;}};
  for(const id of ["north","east"])row(PLAN.FENCES.find(f=>f.id===id).line.filter(([,v])=>v<=0),13,8,6);row(PLAN.FORECOURT.island,16,-4,4);
  for(let k=0;k<90;k++){const [a,b]=table(2882.5+r()*90,-170+r()*620);if(forCity(a,b,4))tree(s,r,a,b,0,7+r()*6,5);}
}

// ------------------------------------------------------------------ shading shared by the bakes
let SN,SF,SO,ATLAS,PATLAS; // near and far scenes; our own aircraft, in metres ahead and to the right of its flight deck; atlas images
function texel(img,u,v,out){const x=clamp(u*img.w|0,0,img.w-1),y=clamp(v*img.h|0,0,img.h-1),k=(y*img.w+x)*4;out[0]=img.data[k];out[1]=img.data[k+1];out[2]=img.data[k+2];out[3]=img.data[k+3];return out;}
const s2l=new Float32Array(256);for(let i=0;i<256;i++){const c=i/255;s2l[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}
const l2s=x=>{x=clamp(x);return Math.round(255*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055));};
const tx4=[0,0,0,0];
function shadeHit(px,py,pz){
  const s=hit.s,i=hit.i,mat=s.mat[i];if(mat!==M.AIRPORT&&mat!==M.PLANE&&mat!==M.AROUND)return shadeCity(px,py,pz);
  const q=i*6,w=1-hit.u-hit.v,u=s.uv[q]*w+s.uv[q+2]*hit.u+s.uv[q+4]*hit.v,v=s.uv[q+1]*w+s.uv[q+3]*hit.u+s.uv[q+5]*hit.v,A=mat===M.PLANE?PATLAS:ATLAS;
  texel(A.day,u,v,tx4);o.r=s2l[tx4[0]];o.g=s2l[tx4[1]];o.b=s2l[tx4[2]];o.w=tx4[3]/255;
  texel(A.night,u,v,tx4);const k=s.seed[i];o.er=s2l[tx4[0]]*k;o.eg=s2l[tx4[1]]*k;o.eb=s2l[tx4[2]]*k;
}
// Without our own aircraft: it moves away, and its shadow is drawn live.
const blocked=(ox,oy,oz,dx,dy,dz,far)=>trace(SN,ox,oy,oz,dx,dy,dz,far,true)||trace(SF,ox,oy,oz,dx,dy,dz,far,true);
/** For what is seen from everywhere: the houses that are only in the picture throw no shadow on it. */
const blockedNear=(ox,oy,oz,dx,dy,dz,far)=>trace(SN,ox,oy,oz,dx,dy,dz,far,true);
let chance=rng(4242);
const R01=()=>chance();
/** Every piece of work starts its own row of numbers: which worker gets it, and how many there are, must not change a picture. */
const seedFor=(job,from)=>{let n=4242+from*7919;for(const c of job)n=Math.imul(n^c.charCodeAt(0),16777619);chance=rng(n);};
/** Sun keys, sky visibility with one-bounce fill, for a point with normal n. */
function lightAt(px,py,pz,nx,ny,nz,sun,sky,far,out,blocks=blocked){
  const e=.02+Math.hypot(px,py)*1.5e-4;px+=nx*e;py+=ny*e;pz+=nz*e;
  for(let q=0;q<3;q++){const d=KEYS[q];let a=0;for(let k=0;k<sun;k++){const j=.011,x=d[0]+(R01()-.5)*2*j,y=d[1]+(R01()-.5)*2*j,z=d[2]+(R01()-.5)*2*j,f=nx*x+ny*y+nz*z;if(f>0&&!blocks(px,py,pz,x,y,z,900))a+=f;}out[q]=a/sun;}
  let t=0;const ax=Math.abs(nx)<.8?1:0,ay=1-ax;let ux=ay*nz,uy=-ax*nz,uz=ax*ny-ay*nx;const l=1/Math.hypot(ux,uy,uz);ux*=l;uy*=l;uz*=l;const vx=ny*uz-nz*uy,vy=nz*ux-nx*uz,vz=nx*uy-ny*ux;
  for(let k=0;k<sky;k++){const r=Math.sqrt((k+R01())/sky),h=R01()*6.2832,c=Math.sqrt(1-r*r),x=ux*r*Math.cos(h)+vx*r*Math.sin(h)+nx*c,y=uy*r*Math.cos(h)+vy*r*Math.sin(h)+ny*c,z=uz*r*Math.cos(h)+vz*r*Math.sin(h)+nz*c;
    if(blocks(px,py,pz,x,y,z,far))t+=.10;else t+=z>0?1:.30;}
  out[3]=t/sky;return out;
}
const LAMPS=[];
{const add=(a,b,z,k,c,north=0)=>LAMPS.push({p:[a,b,z],k,c,north});
  for(const [a,b,h] of MASTS)for(const s of [-1,1])add(a+s*1.4,b-1.2,h-.4,1150,[1,.90,.74],.75);
  for(const S of SECTIONS)for(let i=0;i<S.bays;i++){const x=(i+.5)*S.length/S.bays,at=y=>[S.a+Math.cos(S.rot)*x+Math.sin(S.rot)*y,S.b+Math.sin(S.rot)*x-Math.cos(S.rot)*y];add(...at(1.4),8,26,[1,.80,.52],1);add(...at(1.1),4.1,14,[1,.86,.62],0);}
  for(const [x,y,rot,length,,h] of HANGARS)add(x+Math.cos(rot)*length/2,y+Math.sin(rot)*length/2-2,h*.75,240,[1,.86,.62],1);add(...table(1467,604),8.5,60,[1,.82,.56],1);
  for(const u of [1180,1230,1280,1330,1380])for(const v of [700,798])add(...table(u,v),9,90,[1,.58,.22],0);} // along the loop road
function lampLight(px,py,pz,nx,ny,nz,out,shadow=true){
  out[0]=out[1]=out[2]=0;const e=.03;
  for(const L0 of LAMPS){const dx=L0.p[0]-px,dy=L0.p[1]-py,dz=L0.p[2]-pz,d2=dx*dx+dy*dy+dz*dz;if(d2>90000)continue;const d=Math.sqrt(d2),f=(nx*dx+ny*dy+nz*dz)/d;if(f<=0)continue;
    const aim=L0.north?lerp(1,smooth(-.15,.75,dy/d),L0.north):1,throwGain=L0.k>1000?lerp(1,4.2,smooth(35,140,d)):1, // mast floodlights are aimed across the apron, not straight down
      k=L0.k*f*aim*throwGain/(d2+9);if(k<.0015)continue;if(shadow&&blocked(px+nx*e,py+ny*e,pz+nz*e,dx/d,dy/d,dz/d,d-1.2))continue;
    out[0]+=k*L0.c[0];out[1]+=k*L0.c[1];out[2]+=k*L0.c[2];}
  return out;
}

// ------------------------------------------------------------------ bakes (each job fills a range of its output)
const RINGS=96,FRONT=128,REAR=32;
const ringR=L.groundRings(RINGS),sectorA=L.sectorAngles(FRONT,REAR);
/** For the manifest: where the pictures of the ground lie. along, right and turnDeg are those of the flight deck in the scene. */
export const GROUND_AROUND={stand:OWN.no,u:RCSS.OUR_STAND.u,v:RCSS.OUR_STAND.v,along:OWN.a,right:OWN.b,turnDeg:OWN.h/RAD-(L.STAND.trueHeadingDeg-L.STAND.runwayBearing)};
/** Texel of the ground pictures to a place: rings around our own aircraft, columns by the angle to the right of its nose. */
export function groundPoint(u,v,out){
  const f=L.PANO.frontShare,x=u<f?u/f*FRONT:FRONT+(u-f)/(1-f)*REAR,y=v*RINGS,i=Math.min(x|0,FRONT+REAR-1),j=Math.min(y|0,RINGS-1),p=x-i,q=y-j;
  const a0=sectorA[i]*RAD+OWN.h,a1=sectorA[i+1]*RAD+OWN.h,r0=ringR[j],r1=ringR[j+1],c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1);
  if(p>q){out[0]=r0*c0+p*r0*(c1-c0)+q*(r1-r0)*c1;out[1]=r0*s0+p*r0*(s1-s0)+q*(r1-r0)*s1;}
  else{out[0]=r0*c0+q*(r1-r0)*c0+p*r1*(c1-c0);out[1]=r0*s0+q*(r1-r0)*s0+p*r1*(s1-s0);}
  out[0]+=OWN.a;out[1]+=OWN.b;return out;
}
const P2=[0,0],L4=[0,0,0,0],N3=[0,0,0];
/** The surface of the ground without the colour of concrete, which its shader puts back. */
const writeSurface=(out,k,...rgb)=>rgb.forEach((v,c)=>{out[k+c]=l2s(v/L.CONCRETE_TINT[c]);});
const JOBS={
  terrain({h,G,out},a,b){bakeTerrainLight(h,G,out,a,b);},
  groundColor({W,H,out},y0,y1){
    for(let y=y0;y<y1;y++){const spp=y<H*.12?24:y<H*.3?14:8;for(let x=0;x<W;x++){let r=0,gg=0,b=0,w=0;const n=x>W*.86?4:spp;
      for(let k=0;k<n;k++){groundPoint((x+(k+.5)/n)/W,(y+((k*.618034+.31)%1))/H,P2);groundAt(P2[0],P2[1]);r+=g.r;gg+=g.g;b+=g.b;w+=g.w;}
      writeSurface(out,(y*W+x)*4,r/n,gg/n,b/n);out[(y*W+x)*4+3]=Math.round(clamp(w/n)*255);}}
  },
  groundLight({W,H,out,sun,sky},y0,y1){
    for(let y=y0;y<y1;y++)for(let x=0;x<W;x++){const s=[0,0,0,0],n=2;for(let j=0;j<n;j++){groundPoint((x+R01())/W,(y+R01())/H,P2);lightAt(P2[0],P2[1],.005,0,0,1,x>W*.87?1:sun,x>W*.87?6:sky,90,L4);for(let c=0;c<4;c++)s[c]+=L4[c]/n;}
      const k=(y*W+x)*4;for(let c=0;c<4;c++)out[k+c]=Math.round(clamp(s[c])*255);}
  },
  groundNight({W,H,out},y0,y1){
    for(let y=y0;y<y1;y++)for(let x=0;x<W;x++){const s=[0,0,0],n=4;for(let j=0;j<n;j++){groundPoint((x+R01())/W,(y+R01())/H,P2);lampLight(P2[0],P2[1],.01,0,0,1,N3);for(let c=0;c<3;c++)s[c]+=N3[c]/n;}
      const k=(y*W+x)*4;for(let c=0;c<3;c++)out[k+c]=l2s(s[c]/1.6);out[k+3]=255;}
  },
  vertices({v,stride,day,night,sun,sky},a,b){
    for(let i=a;i<b;i++){const k=i*stride,px=v[k],py=v[k+1],pz=v[k+2],nx=v[k+3],ny=v[k+4],nz=v[k+5],e=.05;
      // Pull the sample towards the face centre so edges do not sit inside their neighbours.
      const cx=v[k+9],cy=v[k+10],cz=v[k+11],l=Math.hypot(cx-px,cy-py,cz-pz)||1,f=Math.min(.10,l*.3)/l,beside=v[k+12]===4;let x=px+(cx-px)*f,y=py+(cy-py)*f,z=Math.max(.02,pz+(cz-pz)*f);
      // Few corners carry the light of hundreds of metres of road: it is taken clear of the parapet beside them and above the ground.
      if(beside){x+=nx*1.6;y+=ny*1.6;z=Math.max(1,z+nz*1.6);}
      lightAt(x+nx*e,y+ny*e,z+nz*e,nx,ny,nz,sun,sky,60,L4,beside?blockedNear:blocked);lampLight(x+nx*e,y+ny*e,z+nz*e,nx,ny,nz,N3);
      for(let c=0;c<4;c++)day[i*4+c]=Math.round(clamp(L4[c])*255);const hl=.05*L4[3];for(let c=0;c<3;c++)night[i*4+c]=Math.round(255*Math.sqrt(clamp((N3[c]+hl*WHITEISH[c])/1.6)));night[i*4+3]=Math.round(clamp(v[k+8]/4)*255);}
  },
  /** Everything from 185 m to the horizon, as seen from the stand. objects: only what stands on the ground, without the ground and the hills themselves. */
  pano({W,H,color,light,glowOut,nx:SX,ny:SY,objects=false},x0,x1){
    const {elMin,elMax,ground}=L.PANO,OPEN=850,D=[];for(let d=ground;d<69000;d*=1.0032)D.push(d);const maxEl=new Float32Array(D.length),near=.5;
    const acc=new Float64Array(H*13),tl=[0,0,0,0];
    for(let x=x0;x<x1;x++){acc.fill(0);
      for(let sx=0;sx<SX;sx++){const rel=L.panoRel(((x+(sx+.5)/SX)/W)%1),th=(rel+TURN)*RAD,ca=Math.cos(th),sa=Math.sin(th);let m=-9;
        for(let k=0;k<D.length;k++){const d=D[k];let h=height(d*ca,d*sa);if(h>24)h+=crown(d*ca,d*sa)*smooth(24,45,h);const t=(h-EYE-d*d*EARTH)/d;if(t>m)m=t;maxEl[k]=m;}
        for(let y=0;y<H;y++)for(let sy=0;sy<SY;sy++){
          const el=(elMax-(y+(sy+R01())/SY)/H*(elMax-elMin))*RAD,t=Math.tan(el),ce=Math.cos(el),dx=ca*ce,dy=sa*ce,dz=Math.sin(el);
          let dist=1e9,ter=-1;if(t<=maxEl[D.length-1]){let lo=0,hi=D.length-1;while(lo<hi){const q=(lo+hi)>>1;if(maxEl[q]>=t)hi=q;else lo=q+1;}ter=lo;dist=D[lo];if(lo>0){const a=maxEl[lo-1],b=maxEl[lo];dist=lerp(D[lo-1],D[lo],b>a?clamp((t-a)/(b-a)):0);}}
          const limit=Math.min(dist/ce,16000,dz<0?EYE/-dz:1e9);let ok=false,hx=0,hy=0,hz=0,dd=0;
          const seen=trace(SF,0,0,EYE,dx,dy,dz,limit,false)&&hit.t>near;
          // The picture hangs 900 m away. What the mesh shows farther off would vanish behind it: there it stays open.
          if(objects&&trace(SN,dx*OPEN,dy*OPEN,EYE+dz*OPEN,dx,dy,dz,(seen?hit.t:limit)+.5-OPEN,true)||objects&&seen&&hit.s.mat[hit.i]===M.AROUND)continue;
          if(seen){dd=hit.t;hx=dx*dd;hy=dy*dd;hz=EYE+dz*dd;const nx=hit.nx,ny=hit.ny,nz=hit.nz;shadeHit(hx,hy,hz);const er=o.er,eg=o.eg,eb=o.eb;
            const city=dd>900;lightFar(hx,hy,hz,nx,ny,nz,city?1:2,city?3:5,L4);if(dd<620){lampLight(hx,hy,hz,nx,ny,nz,N3,dd<420);o.er=er+o.r*N3[0]*.8;o.eg=eg+o.g*N3[1]*.8;o.eb=eb+o.b*N3[2]*.8;}ok=true;}
          else if(ter>=0&&!objects){dd=dist;hx=dd*ca;hy=dd*sa;shadeTerrain(hx,hy,dd,L4,tl);ok=true;}
          if(!ok)continue;const q=y*13;acc[q]+=1;acc[q+1]+=o.r;acc[q+2]+=o.g;acc[q+3]+=o.b;for(let c=0;c<4;c++)acc[q+4+c]+=L4[c];acc[q+8]+=o.er;acc[q+9]+=o.eg;acc[q+10]+=o.eb;acc[q+11]+=Math.log2(Math.max(dd,100)/100);
        }}
      const n=SX*SY;for(let y=0;y<H;y++){const q=y*13,k=(y*W+x)*4,c=acc[q];color[k+3]=Math.round(255*c/n);if(!c)continue;
        for(let j=0;j<3;j++){color[k+j]=l2s(acc[q+1+j]/c);glowOut[k+j]=l2s(acc[q+8+j]/n);}for(let j=0;j<4;j++)light[k+j]=Math.round(255*clamp(acc[q+4+j]/c));glowOut[k+3]=Math.round(255*clamp(acc[q+11]/c/9.45));}
    }
  },
  /** Low resolution view of everything standing on the apron, mirrored by the wet ground. */
  mirror({W,H,out},y0,y1){
    for(let y=y0;y<y1;y++)for(let x=0;x<W;x++){let c=0,er=0,eg=0,eb=0;const n=8;for(let k=0;k<n;k++){const rel=L.panoRel((x+R01())/W),th=(rel+TURN)*RAD,el=((y+R01())/H*16)*RAD,ce=Math.cos(el),dx=Math.cos(th)*ce,dy=Math.sin(th)*ce,dz=Math.sin(el);
        const f=trace(SF,0,0,EYE,dx,dy,dz,9000,false),ft=f?hit.t:9000;if(trace(SN,0,0,EYE,dx,dy,dz,ft,false)||f){if(!(hit.t<ft))trace(SF,0,0,EYE,dx,dy,dz,9000,false);const hx=dx*hit.t,hy=dy*hit.t,hz=EYE+dz*hit.t,nx=hit.nx,ny=hit.ny,nz=hit.nz;shadeHit(hx,hy,hz);const r=o.r,q=o.g,b=o.b;let a0=o.er,a1=o.eg,a2=o.eb;if(hx*hx+hy*hy<4e5){lampLight(hx,hy,hz,nx,ny,nz,N3,false);a0+=r*N3[0]*.6;a1+=q*N3[1]*.6;a2+=b*N3[2]*.6;}c++;er+=a0;eg+=a1;eb+=a2;}}
      const k=(y*W+x)*4;out[k]=l2s(er/n);out[k+1]=l2s(eg/n);out[k+2]=l2s(eb/n);out[k+3]=Math.round(255*c/n);}
  },
  clouds({W,H,out,kind},x0,x1){cloudColumns(W,H,out,kind,x0,x1);},
  /** The apron around the aircraft for the outside views: rgb surface, a = share of the sky seen past our own aircraft. */
  apron({W,H,out,open},y0,y1){
    const {x,z,width,depth}=L.APRON_PATCH,at=(px,py)=>ownAt(-(x+px*width/W),-(z+py*depth/H));
    for(let y=y0;y<y1;y++)for(let i=0;i<W;i++){let r=0,gg=0,b=0;const n=6;
      for(let k=0;k<n;k++){const [p,q]=at(i+(k+.5)/n,y+(k*.618034+.31)%1);groundAt(p,q);r+=g.r;gg+=g.g;b+=g.b;}
      const k=(y*W+i)*4,u=clamp((i+.5)*open.W/W-.5,0,open.W-1.001),v=clamp((y+.5)*open.H/H-.5,0,open.H-1.001),c=u|0,d=v|0,f=u-c,h=v-d,o=d*open.W+c,s=open.data;
      writeSurface(out,k,r/n,gg/n,b/n);out[k+3]=Math.round(lerp(lerp(s[o],s[o+1],f),lerp(s[o+open.W],s[o+open.W+1],f),h));}
  },
  apronOpen({W,H,out,rays},y0,y1){
    const {x,z,width,depth}=L.APRON_PATCH;
    for(let y=y0;y<y1;y++)for(let i=0;i<W;i++){const a=-(x+(i+.5)*width/W),b=-(z+(y+.5)*depth/H);let free=0;
      for(let k=0;k<rays;k++){const s=Math.sqrt((k+.5)/rays),t=(k*.618034+hash(i,y,9))%1*2*Math.PI;if(!trace(SO,a,b,.01,s*Math.cos(t),s*Math.sin(t),Math.sqrt(1-s*s),60,true))free++;}
      out[y*W+i]=Math.round(free/rays*255);}
  }
};
/** Tree crowns on the hills: metres of extra height. */
function crown(a,b){const c=cells(a*.085,b*.085,141);return 9*Math.sqrt(Math.max(0,1-c.d*c.d*1.7))*(.55+.6*c.h);}
function lightFar(px,py,pz,nx,ny,nz,sun,sky,out){
  const e=.03+Math.hypot(px,py)*2e-4;px+=nx*e;py+=ny*e;pz+=nz*e;
  for(let q=0;q<3;q++){const d=KEYS[q];let a=0;for(let k=0;k<sun;k++){const x=d[0]+(R01()-.5)*.02,y=d[1]+(R01()-.5)*.02,z=d[2]+(R01()-.5)*.02,f=nx*x+ny*y+nz*z;if(f>0&&!trace(SF,px,py,pz,x,y,z,1200,true))a+=f;}out[q]=a/sun;}
  let t=0;for(let k=0;k<sky;k++){let x=R01()*2-1,y=R01()*2-1,z=R01()*2-1;const l=Math.hypot(x,y,z)||1;x=x/l+nx;y=y/l+ny;z=z/l+nz;const m=1/(Math.hypot(x,y,z)||1);x*=m;y*=m;z*=m;t+=z<0?.28:trace(SF,px,py,pz,x,y,z,70,true)?.12:1;}
  out[3]=t/sky;
}
function shadeTerrain(a,b,d,light,tl){
  const h=height(a,b);o.er=o.eg=o.eb=0;terrainLight(a,b,tl);
  if(h<24&&d<14000){groundAt(a,b);o.r=g.r;o.g=g.g;o.b=g.b;for(let c=0;c<4;c++)light[c]=tl[c];if(g.e)glow(SODIUM,.34*g.e);return;}
  const n=fbm(a*.0021,b*.0021,4,142),s=G1.step,gx=(height(a-s,b)-height(a+s,b))/(2*s),gy=(height(a,b-s)-height(a,b+s))/(2*s);
  // Forest: crowns give their own small-scale normals, so slopes keep texture at every sun angle.
  const e=2.2,far=smooth(9000,20000,d),c0=crown(a,b),hsh=cell.h,cx=(crown(a-e,b)-crown(a+e,b))/(2*e)*(1-far),cy=(crown(a,b-e)-crown(a,b+e))/(2*e)*(1-far);
  let nx=gx+cx*.9,ny=gy+cy*.9,nz=1;const l=1/Math.hypot(nx,ny,nz);nx*=l;ny*=l;nz*=l;
  const l0=1/Math.hypot(gx,gy,1);
  for(let q=0;q<3;q++){const k=KEYS[q],base=Math.max(.02,(gx*k[0]+gy*k[1]+k[2])*l0),f=Math.max(0,nx*k[0]+ny*k[1]+nz*k[2]);light[q]=clamp(tl[q]*lerp(f/base,1,.25));}
  light[3]=tl[3]*lerp(.45+.55*clamp(c0/9),.8,far);
  const col=mix3([.022,.048,.014],[.066,.092,.026],clamp(n*.9+(hsh-.5)*.7));albedo(col,.9);
  if(fbm(a*.004+3,b*.004,3,143)>.74){albedo([.12,.11,.075]);} // clearings and cuttings
  if(h<150&&hash(a/46|0,b/46|0,144)<.055*(1-smooth(60,150,h))&&d<9000){albedo([.36,.34,.31]);glow(WARM,.35*(hash(a/9|0,b/9|0,145)<.5));}
  if(h>60&&d<13000&&hash(a/70|0,b/70|0,146)<.006)glow(WARM,.8);
}

// ------------------------------------------------------------------ clouds: ray-marched once, relit later
let N3D=null;const NN=64;
function noise3(){if(N3D)return N3D;N3D=new Float32Array(NN*NN*NN);const pts=(f,s)=>{const m=NN/f;return (x,y,z)=>{const i=Math.floor(x/m),j=Math.floor(y/m),k=Math.floor(z/m);let b=9;for(let c=-1;c<2;c++)for(let q=-1;q<2;q++)for(let p=-1;p<2;p++){const I=((i+p)%f+f)%f,J=((j+q)%f+f)%f,K=((k+c)%f+f)%f,X=(i+p+hash(I+K*31,J,s))*m,Y=(j+q+hash(I,J+K*31,s+1))*m,Z=(k+c+hash(I+K*17,J+K*7,s+2))*m,d=(x-X)**2+(y-Y)**2+(z-Z)**2;if(d<b*m*m)b=d/m/m;}return 1-Math.min(1,Math.sqrt(b));};};
  const a=pts(4,200),b=pts(8,210),c=pts(16,220);for(let z=0;z<NN;z++)for(let y=0;y<NN;y++)for(let x=0;x<NN;x++)N3D[(z*NN+y)*NN+x]=a(x,y,z)*.6+b(x,y,z)*.28+c(x,y,z)*.12;return N3D;}
function n3(x,y,z){const T=N3D;x=(x%NN+NN)%NN;y=(y%NN+NN)%NN;z=(z%NN+NN)%NN;const i=x|0,j=y|0,k=z|0,a=x-i,b=y-j,c=z-k,I=(i+1)%NN,J=(j+1)%NN,K=(k+1)%NN,q=(p,r,s)=>T[(s*NN+r)*NN+p];return lerp(lerp(lerp(q(i,j,k),q(I,j,k),a),lerp(q(i,J,k),q(I,J,k),a),b),lerp(lerp(q(i,j,K),q(I,j,K),a),lerp(q(i,J,K),q(I,J,K),a),b),c);}
const DECK=[{base:1100,top:3300,cover:.40,scale:1/4300,dens:.022},{base:950,top:2000,cover:.63,scale:1/2300,dens:.0075}];
function density(a,b,z,K){
  const D=DECK[K],h=(z-D.base)/(D.top-D.base);if(h<=0||h>=1)return 0;
  const big=fbm(a*D.scale,b*D.scale,4,K?181:171),group=vnoise(a*D.scale*.21,b*D.scale*.21,K?182:172);
  const c=big+(group-.5)*(K?.22:.40)-(1-D.cover);if(c<=0)return 0;
  let tall=clamp(c*2.6);
  if(!K){ // single clouds are domes with towers; a height that simply follows c makes each of them a cone with a peak
    const q=clamp(c*9),tower=vnoise(a/900,b/900,173)*.65+vnoise(a/330,b/330,174)*.35;
    tall=Math.sqrt(q*(2-q))*(.2+.35*tower+clamp(c*1.5));
  }
  const shape=smooth(0,K?.10:.06,h)*(1-smooth(tall*.72,tall+.06,h));if(shape<=0)return 0;
  const w=n3(a*.0115,b*.0115,z*.0135),f=n3(a*.043+9,b*.043,z*.05),t=n3(a*.15,b*.15+20,z*.16);
  const base=clamp(c*4.6)*shape,er=(1-w)*.80+(1-f)*.46+(1-t)*.20-.34,x=(base-er*(1-.35*base))/(1-.5*er);
  return x>0?Math.min(1,x*3.2)*D.dens:0;
}
/**
 * One ray through a cloud layer: out = light of the three sun positions (not divided by the coverage) and what is left of
 * the ray. Long steps through clear air; at a cloud it goes back one of them and on in steps of about a texel, or the
 * outline would show the step length as a comb. start (0..1) shifts the steps, so neighbouring rays do not line up.
 */
const CLOUD_RAYS=4,CLOUD_AXIS=92,CLOUD_KEYS=keysFrom(CLOUD_AXIS); // the sky keeps its own axes: moving the stand must not change the clouds
function cloudRay(th,el,K,start,out){
  const D=DECK[K],ce=Math.cos(el),dx=Math.cos(th)*ce,dy=Math.sin(th)*ce,dz=Math.sin(el);let T=1;out[0]=out[1]=out[2]=0;out[3]=1;
  if(el<=.004)return;
  const Rr=6371000,q=Rr*dz,far=h=>-q+Math.sqrt(q*q+2*Rr*h+h*h),t0=far(D.base),t1=Math.min(far(D.top),t0+26000,95000); // to a spherical shell
  if(t0<90000){
    const up=t=>dz*t+t*t*ce*ce/(2*Rr),long=t=>100+t*.004;let t=t0+start*30,empty=9;
    while(t<t1&&T>.012){
      const fine=clamp(t*.0024,24,120),px=dx*t,py=dy*t,pz=up(t),d=density(px,py,pz,K);
      if(d<=0){if(++empty>4)t+=long(t);else t+=fine;continue;}
      if(empty>4){empty=0;t=Math.max(t0,t-long(t)+fine*start);continue;} // back to the last clear place
      empty=0;const a=T*(1-Math.exp(-d*fine));
      // Light from the open sky above: the small folds show also where the sun does not reach.
      let above=0;for(let j=0,l=40;j<4;j++,l*=2)above+=density(px,py,pz+l,K)*l;const sky=Math.exp(-above*.42);
      for(let c=0;c<3;c++){
        const v=CLOUD_KEYS[c];let od=0;for(let j=0,l=45;j<6;j++,l*=1.75)od+=density(px+v[0]*l,py+v[1]*l,pz+v[2]*l,K)*l*.75;
        const cosT=dx*v[0]+dy*v[1]+dz*v[2],ph=.78+.55*Math.max(0,cosT)**6;
        out[c]+=a*(K?ph*(Math.exp(-od)*.55+Math.exp(-od*.20)*.36+Math.exp(-od*.05)*.15)+sky*.10
          :ph*(Math.exp(-od)*.62+Math.exp(-od*.22)*.34+Math.exp(-od*.05)*.12)*(1-.4*Math.exp(-d*160))+sky*.22);
      }
      T*=Math.exp(-d*fine);t+=fine;
    }
  }
  if(!K&&T>.02){ // thin high streaks
    const t=-q+Math.sqrt(q*q+2*Rr*9500+9500*9500),px=dx*t,py=dy*t,w=fbm(px*.00011+py*.00004,py*.00034-px*.00008,5,191),m=smooth(.52,.86,w)*.42*(.5+.5*fbm(px*.0011,py*.0024,3,192))*smooth(.01,.10,el);
    for(let c=0;c<3;c++)out[c]+=T*m*.95;T*=1-m;}
  out[3]=T;
}
function cloudColumns(W,H,out,K,x0,x1){
  noise3();const ray=[0,0,0,0],s=[0,0,0,0];
  for(let x=x0;x<x1;x++)for(let y=0;y<H;y++){
    s.fill(0);
    for(let n=0;n<CLOUD_RAYS;n++){ // one ray in each quarter of the texel
      const u=x+((n&1)+hash(x,y,n*3+301))/2,v=y+((n>>1)+hash(x,y,n*3+302))/2;
      cloudRay((L.cloudRel(u/W)+L.STAND.trueHeadingDeg-CLOUD_AXIS)*RAD,L.cloudElevation(v/H),K,hash(x,y,n*3+303),ray);for(let c=0;c<4;c++)s[c]+=ray[c]/CLOUD_RAYS;
    }
    const k=(y*W+x)*4,al=1-s[3],fade=smooth(.004,.03,L.cloudElevation((y+.5)/H));
    out[k+3]=Math.round(255*al*fade);if(al>.002)for(let c=0;c<3;c++)out[k+c]=Math.round(255*clamp(s[c]/al/1.35));
  }
}
/** High up a texel is several times taller than wide. Each row is softened sideways to the same measure, or streaks get teeth. */
function evenRows(px,W,H){
  const row=new Float32Array(W*4),step=(y,d)=>L.cloudElevation((y+.5-d/2)/H)-L.cloudElevation((y+.5+d/2)/H);
  for(let y=0;y<H;y++){
    const el=L.cloudElevation((y+.5)/H),wide=Math.min(41,step(y,1)/(2*Math.PI/W*Math.max(.02,Math.cos(el)))),reach=Math.ceil(wide/2-.5);if(wide<=1)continue;
    for(let x=0;x<W;x++){const a=px[(y*W+x)*4+3];row[x*4+3]=a;for(let c=0;c<3;c++)row[x*4+c]=px[(y*W+x)*4+c]*a;}
    for(let x=0;x<W;x++){
      const s=[0,0,0,0];for(let i=-reach;i<=reach;i++){const k=Math.min(1,wide/2+.5-Math.abs(i)),j=((x+i+W)%W)*4;for(let c=0;c<4;c++)s[c]+=row[j+c]*k;}
      for(let c=0;c<3;c++)px[(y*W+x)*4+c]=s[3]?Math.round(s[c]/s[3]):0;px[(y*W+x)*4+3]=Math.round(s[3]/wide);
    }
  }
}
/** Spread colour into empty texels so filtering and block compression have no dark fringe. */
function dilate(px,W,H,alpha,passes){
  const known=new Uint8Array(W*H);for(let i=0;i<W*H;i++)known[i]=alpha[i*4+3]>6?1:0;
  let front=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!known[y*W+x])front.push(y*W+x);
  for(let p=0;p<passes&&front.length;p++){const next=[],done=[];for(const i of front){const x=i%W,y=i/W|0;let n=0,s=[0,0,0,0];for(const [q,r] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=(x+q+W)%W,Y=y+r;if(Y<0||Y>=H)continue;const j=Y*W+X;if(known[j]===1){n++;for(let c=0;c<4;c++)s[c]+=px[j*4+c];}}
      if(n){done.push(i);for(let c=0;c<(px===alpha?3:4);c++)px[i*4+c]=s[c]/n;}else next.push(i);}
    for(const i of done)known[i]=1;front=next;if(!done.length)break;}
}

// ------------------------------------------------------------------ light points
const FIX=0,BEACON=2,RABBIT=4,ALWAYS=1,HALO=5,AERODROME=6;
function lightPoints(){
  const out=[],add=(a,b,z,c,size,kind=FIX,phase=0)=>out.push([a,b,z,...c,size,kind,phase]);
  const W=[1,.93,.78],G=[.08,1,.42],RD=[1,.07,.03],Y=[1,.62,.12],half=1302.5;
  const rw=(u,v,z,c,s,k,p)=>add(u-A0,v-B0,z,c,s,k,p);
  for(let u=-half+30;u<half;u+=60)for(const v of [-31.5,31.5])rw(u,v,.4,Math.abs(u)>half-600?mix3(W,Y,.65):W,1.25);
  for(let u=-half+15;u<half;u+=30)rw(u,.4,.1,half-u<300?RD:half-u<900&&((u/30|0)&1)?RD:W,.75);
  for(let u=half-60;u>half-900;u-=60)for(const s of [-1,1])for(const v of [9,11,13])rw(u,v*s,.1,W,.7);
  for(let k=0;k<18;k++)for(const s of [-1,1]){rw(s*(half+3),-27+k*3.18,.35,G,1.15);if(k%2)rw(s*(half+1),-27+k*3.18,.3,RD,1);}
  for(const s of [-1,1])for(let k=0;k<5;k++)for(const q of [-1,1])rw(s*(half+2),q*(32+k*1.5),.35,G,1); // wing bars
  // Approach lights (SSALR, 720 m) serve runway 10 only; runway 28 has two flashing threshold identification lights.
  for(let k=1;k<=12;k++){const u=-half-k*60;for(const v of k===5?[-15,-12,-9,-6,-3,0,3,6,9,12,15]:[-1.6,0,1.6])rw(u,v,1+k*.4,W,1.05);if(k>7)rw(u,0,1.6+k*.4,[.9,.95,1],2.2,RABBIT,1-k/12);}
  for(const q of [-1,1])rw(half+4,q*41,.8,[.95,.97,1],2.6,RABBIT,.35);
  // PAPI beside each touchdown zone. From the apron the viewing angle is below every beam, so all four look red.
  for(const s of [-1,1])for(let k=0;k<4;k++)rw(s*(half-300),s*(46+k*9),.8,L.papiWhite(.3)>k?W:RD,1.5,ALWAYS);
  for(const [u,v,z] of motorwayLamps())add(...table(u,v),z,[1,.80,.52],1.5);
  // The lamps of the taxiways are not baked: they belong to the pavement, which is drawn as geometry.
  for(const [a,b,h] of MASTS)for(const s of [-1.3,0,1.3])add(a+s,b-1.1,h-.1,[1,.92,.78],5.2,HALO);
  for(const [a,b,h] of MASTS)add(a,b,h+.5,RD,1.2);
  add(...TOWER,60.8,RD,2.2,BEACON,.1);for(const [x,y,rot,length,,h] of HANGARS)add(x+Math.cos(rot)*length/2,y+Math.sin(rot)*length/2,h*1.4+.6,RD,1.6);
  add(TOWER[0]-2,TOWER[1]+1,56.5,[1,1,.95],3.2,AERODROME,0);add(TOWER[0]-2,TOWER[1]+1,56.5,G,3.0,AERODROME,.5); // white/green, one flash of each per 8 s
  const [tx,ty]=T101;add(tx,ty,508,RD,2.4,BEACON,.55);for(const s of [-1,1]){add(tx+s*17,ty-17,448,RD,1.3);add(tx+s*26,ty-26,386,RD,1.1);}
  const nav=(s,lit,phase)=>{const c=Math.cos(s.h),n=Math.sin(s.h),p=(F,Q,z,col,size,k,ph)=>add(s.a+F*c-Q*n,s.b+F*n+Q*c,z,col,size,k,ph);
    p(-20,-17.6,5.6,RD,1.5,ALWAYS);p(-20,17.6,5.6,G,1.5,ALWAYS);p(-34.6,0,5.2,[1,1,1],1.2,ALWAYS);if(lit){p(-15.5,0,7.2,RD,2.6,BEACON,phase);p(-15.5,0,1.8,RD,1.9,BEACON,phase);}};
  nav(REMOTE[72],true,.3);nav(GATES[5],false,0);
  return out;
}

// ------------------------------------------------------------------ driver
const sab=(C,n)=>new C(new SharedArrayBuffer(n*C.BYTES_PER_ELEMENT));
function meshArrays(near){
  const make=(v,tris,groups)=>{ // v: [a,b,z,na,nb,nz,u,v,glow]
    const S=13,n=v.length,A=sab(Float32Array,n*S),cnt=new Float32Array(n);
    v.forEach((q,i)=>{for(let k=0;k<9;k++)A[i*S+k]=q[k];});
    for(let t=0;t<tris.length;t+=3){const c=[0,1,2].map(k=>(v[tris[t]][k]+v[tris[t+1]][k]+v[tris[t+2]][k])/3);for(let k=0;k<3;k++){const i=tris[t+k];for(let j=0;j<3;j++)A[i*S+9+j]+=c[j];cnt[i]++;}}
    for(let i=0;i<n;i++)for(let j=0;j<3;j++)A[i*S+9+j]/=cnt[i]||1;
    for(let t=0;t<tris.length;t++)A[tris[t]*S+12]=groups[t/3|0];
    const order=[...groups.keys()].sort((a,b)=>groups[a]-groups[b]||a-b),idx=new Uint32Array(tris.length),parts=[];
    order.forEach((t,k)=>{for(let j=0;j<3;j++)idx[k*3+j]=tris[t*3+j];const p=parts.at(-1);if(!p||p.group!==groups[t])parts.push({group:groups[t],start:k*3,count:3});else p.count+=3;});
    return {v:A,stride:S,n,idx,parts,day:sab(Uint8Array,n*4),night:sab(Uint8Array,n*4)};
  };
  return {airport:make(near.v,near.i,near.groups),plane:make(near.pv,near.pi,near.pg)};
}
function addMesh(scene,v,tris,mat){for(let t=0;t<tris.length;t+=3){const [a,b,c]=[v[tris[t]],v[tris[t+1]],v[tris[t+2]]];scene.tri(a.slice(0,3),b.slice(0,3),c.slice(0,3),mat,[a[6],a[7],b[6],b[7],c[6],c[7]],a[8]);}}

if(!isMainThread){
  ({SN,SF,SO,ATLAS,PATLAS,T1,T2,LT1,LT2}=workerData.ctx);
  parentPort.on("message",({job,args,a,b})=>{seedFor(job,a);JOBS[job](args,a,b);parentPort.postMessage(1);});
}else if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const opt=n=>{const i=process.argv.indexOf("--"+n);return i<0?null:process.argv[i+1]||true;};
  const draft=process.argv.includes("--draft"),only=opt("only")?.split(","),want=n=>!only||only.includes(n);
  const cache=path.resolve(opt("cache")||path.join(process.cwd(),"rcss-cache")),toolDir=path.resolve(opt("tools")||"."),req=createRequire(path.join(toolDir,"x.js"));
  const sharp=req("sharp"),{MeshoptSimplifier}=await import(pathToFileURL(req.resolve("meshoptimizer")).href);await MeshoptSimplifier.ready;
  const {encodeToKTX2}=await import(pathToFileURL(path.join(toolDir,"node_modules/ktx2-encoder/dist/node/index.js")).href);
  fs.mkdirSync(cache,{recursive:true});fs.mkdirSync(OUT,{recursive:true});
  const T0=Date.now(),log=(...a)=>console.log(((Date.now()-T0)/1000).toFixed(1)+"s",...a);
  const ac=path.join(cache,"aircraft");if(!fs.existsSync(path.join(ac,"vendor"))){fs.mkdirSync(ac,{recursive:true});execFileSync("tar",["-xzf",path.join(repo,"public/assets/a320/flightgear-source.tar.gz"),"-C",ac]);}
  const acDir=path.join(ac,"vendor/flightgear-a320");
  const {h1,h2,sources}=await loadTerrain(sharp,cache);T1=sab(Float32Array,h1.length);T1.set(h1);T2=sab(Float32Array,h2.length);T2.set(h2);LT1=sab(Float32Array,h1.length*4);LT2=sab(Float32Array,h2.length*4);log("terrain",sources.length,"sources");
  const shareImg=i=>{const d=sab(Uint8Array,i.data.length);d.set(i.data);return {...i,data:d};};
  let a=await airportAtlas(sharp);ATLAS={day:shareImg(a.day),night:shareImg(a.night)};a=await planeAtlas(sharp,acDir);PATLAS={day:shareImg(a.day),night:shareImg(a.night)};log("atlases");
  const air=[buildAirframe(acDir,MeshoptSimplifier,{fuse:3600,body:7000,detail:3600}),buildAirframe(acDir,MeshoptSimplifier,{fuse:1500,body:2700,detail:1100})];log("airframe triangles",air.map(x=>x.idx.length/3));
  const near=new Mesh(),far=new Mesh();buildAirport(near,far,air);
  const n=new Scene(),f=new Scene(),own=new Scene();addMesh(n,near.v,near.i,M.AIRPORT);addMesh(n,near.pv,near.pi,M.PLANE);addMesh(f,far.v,far.i,M.AIRPORT);
  addMesh(f,near.v,near.i.filter((_,k)=>near.groups[k/3|0]===4),M.AROUND);addMesh(f,far.pv,far.pi,M.PLANE);
  {const A=air[1],P=i=>[-(A.pos[i*3]+16.474),-A.pos[i*3+2],A.pos[i*3+1]+4.39];for(let i=0;i<A.idx.length;i+=3)own.tri(P(A.idx[i]),P(A.idx[i+1]),P(A.idx[i+2]),M.PLANE);}
  const blds=buildCity(f);boundaryTrees(f);log("near triangles",near.i.length/3,"+",near.pi.length/3,"far primitives",f.type.length,"buildings",blds);
  SN=n.build();SF=f.build();SO=own.build();log("bvh");
  const meshes=meshArrays(near);
  const ctx={SN,SF,SO,ATLAS,PATLAS,T1,T2,LT1,LT2},workers=Array.from({length:Number(opt("threads"))||4},()=>new Worker(fileURLToPath(import.meta.url),{workerData:{ctx}}));
  const run=(job,args,total,chunk)=>new Promise((res,rej)=>{let next=0,done=0;const give=w=>{if(next>=total){if(--workers.live===0){}return;}const a=next,b=Math.min(total,next+chunk);next=b;w.postMessage({job,args,a,b});};
    workers.live=workers.length;let open=0;for(const w of workers){w.removeAllListeners();w.on("error",rej);w.on("message",()=>{open--;done++;if(next<total){open++;give(w);}else if(open===0){log(job);res();}});if(next<total){open++;give(w);}}});
  const lt=path.join(cache,`terrain-light-${L.STAND_LAT.toFixed(5)}-${L.STAND_LON.toFixed(5)}.bin`);
  if(fs.existsSync(lt)&&fs.statSync(lt).size===(LT1.length+LT2.length)*4){const d=new Float32Array(fs.readFileSync(lt).buffer.slice(0));LT1.set(d.subarray(0,LT1.length));LT2.set(d.subarray(LT1.length));log("terrain light (cached)");}
  else{await run("terrain",{h:T1,G:G1,out:LT1},G1.n,24);await run("terrain",{h:T2,G:G2,out:LT2},G2.n,24);fs.writeFileSync(lt,Buffer.concat([Buffer.from(LT1.buffer),Buffer.from(LT2.buffer)]));}
  const S=draft?4:1,images=path.join(cache,"png");fs.mkdirSync(images,{recursive:true});
  const report=fs.existsSync(path.join(OUT,"manifest.json"))?JSON.parse(fs.readFileSync(path.join(OUT,"manifest.json"))).textures||{}:{};
  const mips=(w,h,bpp)=>{let t=0;for(;;){t+=Math.ceil(w/4)*Math.ceil(h/4)*bpp*2;if(w<=1&&h<=1)break;w=Math.max(1,w>>1);h=Math.max(1,h>>1);}return t;};
  async function emit(name,data,w,h,{srgb=true,uastc=false,q=200,rdo=1,alpha=false}={}){
    await sharp(Buffer.from(data),{raw:{width:w,height:h,channels:4}}).png({compressionLevel:3}).toFile(path.join(images,name+".png"));
    if(!alpha){data=Uint8Array.from(data);for(let i=3;i<data.length;i+=4)data[i]=255;}
    const file=await encodeToKTX2(new Uint8Array(1),{enableDebug:false,isUASTC:uastc,generateMipmap:true,isPerceptual:srgb,isSetKTX2SRGBTransferFunc:srgb,qualityLevel:q,compressionLevel:draft?1:3,needSupercompression:uastc,enableRDO:uastc,rdoQualityLevel:rdo,uastcLDRQualityLevel:draft?0:2,imageDecoder:async()=>({data:new Uint8Array(data),width:w,height:h})});
    fs.writeFileSync(path.join(OUT,name+".ktx2"),file);report[name]={width:w,height:h,format:uastc?"UASTC":"ETC1S",bytes:file.length,gpuBytes:mips(w,h,uastc||alpha?8:4)};log("encoded",name,w+"x"+h,(file.length/1024|0)+" KiB");
  }
  const RAW=c=>sab(Uint8Array,c);
  if(want("pano")){
    const W=8192/S,H=384/S,color=RAW(W*H*4),light=RAW(W*H*4),glowOut=RAW(W*H*4);await run("pano",{W,H,color,light,glowOut,nx:draft?1:4,ny:draft?2:4},W,32);
    dilate(light,W,H,color,24);dilate(glowOut,W,H,color,1);dilate(color,W,H,color,3);
    await emit("pano-color",color,W,H,{q:235,alpha:true});await emit("pano-light",light,W,H,{srgb:false,uastc:true,rdo:1.6,alpha:true});await emit("pano-night",glowOut,W,H,{q:200,alpha:true});
  }
  // The same view with nothing but buildings, trees and aircraft: it stands in front of the real ground (src/land.mjs), which
  // has no buildings of its own yet. Smaller files than the whole panorama: no hills, and light in the coarser format.
  if(want("city")){
    const W=8192/S,H=384/S,color=RAW(W*H*4),light=RAW(W*H*4),glowOut=RAW(W*H*4);await run("pano",{W,H,color,light,glowOut,nx:draft?1:4,ny:draft?2:4,objects:true},W,32);
    dilate(light,W,H,color,3);dilate(glowOut,W,H,color,1);dilate(color,W,H,color,3);
    await emit("city-color",color,W,H,{q:200,alpha:true});await emit("city-light",light,W,H,{srgb:false,q:150,alpha:true});await emit("city-night",glowOut,W,H,{q:170,alpha:true});
  }
  if(want("ground")){const W=8192/S,H=1024/S,d=RAW(W*H*4);await run("groundColor",{W,H,out:d},H,4);await emit("ground-color",d,W,H,{q:215,alpha:true});}
  if(want("groundlight")){const W=4096/S,H=512/S,d=RAW(W*H*4),e=RAW(W*H);await run("groundLight",{W,H,out:d,sun:draft?1:4,sky:draft?8:20},H,2);await emit("ground-light",d,W,H,{srgb:false,uastc:true,rdo:1.4,alpha:true});
    const w=2048/S,h=512/S,x=RAW(w*h*4);await run("groundNight",{W:w,H:h,out:x},h,2);await emit("ground-night",x,w,h,{q:180});}
  if(want("mirror")){const W=2048/S,H=128/S,d=RAW(W*H*4);await run("mirror",{W,H,out:d},H,2);await emit("mirror",d,W,H,{q:170,alpha:true});}
  if(want("apron")){
    const W=2048/S,H=2048/S,open={W:256/S,H:256/S,data:RAW(W*H/64)},d=RAW(W*H*4);
    await run("apronOpen",{W:open.W,H:open.H,out:open.data,rays:draft?24:144},open.H,8);await run("apron",{W,H,out:d,open},H,16);await emit("apron",d,W,H,{q:215,alpha:true});
  }
  if(want("clouds"))for(const kind of [0,1]){const W=4096/S,H=512/S,d=RAW(W*H*4);await run("clouds",{W,H,out:d,kind},W,16);evenRows(d,W,H);dilate(d,W,H,d,14);await emit(kind?"clouds-broken":"clouds-fair",d,W,H,{srgb:false,uastc:true,rdo:2.2,alpha:true});}
  if(want("atlas")){
    await emit("airport-color",ATLAS.day.data,ATLAS.day.w,ATLAS.day.h,{q:225,alpha:true});await emit("airport-night",ATLAS.night.data,ATLAS.night.w,ATLAS.night.h,{q:190});
    await emit("aircraft-color",PATLAS.day.data,PATLAS.day.w,PATLAS.day.h,{q:225,alpha:true});
    const w=1024,h=1280,small=await sharp(Buffer.from(PATLAS.night.data),{raw:{width:PLANE.w,height:PLANE.h,channels:4}}).resize(w,h).raw().toBuffer();await emit("aircraft-night",small,w,h,{q:120});
  }
  if(want("mesh")){
    const {mesh:movers,parts:starts}=buildMovers();
    movers.pv=[];movers.pi=[];movers.pg=[];const mv=meshArrays(movers).airport;
    const chunks=[],json={version:1,attribution:"Elevation: USGS/NASA SRTM and USGS GMTED2010, NOAA ETOPO1 (public domain) via Tilezen Terrain Tiles. Aircraft: FlightGear A320-family contributors, GPL-2.0.",buffers:{},meshes:{}};let off=0;
    const push=(name,arr)=>{const pad=(4-off%4)%4;if(pad){chunks.push(Buffer.alloc(pad));off+=pad;}const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);json.buffers[name]={offset:off,length:arr.length,type:arr.constructor.name};chunks.push(b);off+=b.length;};
    for(const [name,m] of Object.entries({...meshes,movers:mv})){
      if(name!=="movers")await run("vertices",{v:m.v,stride:m.stride,day:m.day,night:m.night,sun:draft?3:8,sky:draft?16:64},m.n,256);
      else for(let i=0;i<m.n;i++){m.day.set([0,0,0,m.v[i*m.stride+5]<-.5?90:200],i*4);m.night.set([120,112,96,Math.round(clamp(m.v[i*m.stride+8]/4)*255)],i*4);}
      const pos=new Float32Array(m.n*3),nrm=new Int8Array(m.n*4),uv=new Uint16Array(m.n*2);
      for(let i=0;i<m.n;i++){const k=i*m.stride,v=m.v,p=name==="movers"?[-v[k],v[k+2],-v[k+1]]:toWorld(v[k],v[k+1],v[k+2]),q=name==="movers"?[-v[k+3],v[k+5],-v[k+4]]:dirToWorld(v[k+3],v[k+4],v[k+5]);pos.set(p,i*3);for(let j=0;j<3;j++)nrm[i*4+j]=Math.round(clamp(q[j],-1,1)*127);uv[i*2]=Math.round(clamp(v[k+6])*65535);uv[i*2+1]=Math.round(clamp(v[k+7])*65535);}
      push(name+".position",pos);push(name+".normal",nrm);push(name+".uv",uv);push(name+".day",Uint8Array.from(m.day));push(name+".night",Uint8Array.from(m.night));push(name+".index",m.n<65536?Uint16Array.from(m.idx):m.idx);
      json.meshes[name]={vertices:m.n,triangles:m.idx.length/3,parts:name==="movers"?starts:m.parts};
    }
    const pts=lightPoints(),lp=new Float32Array(pts.length*3),lc=new Uint8Array(pts.length*4),ls=new Float32Array(pts.length*3);
    pts.forEach((p,i)=>{lp.set(toWorld(p[0],p[1],p[2]),i*3);lc.set([p[3]*255,p[4]*255,p[5]*255,255],i*4);ls.set([p[6],p[7],p[8]],i*3);});push("lights.position",lp);push("lights.color",lc);push("lights.info",ls);json.lights=pts.length;
    // Windscreen panes in cockpit coordinates (from the same GPL airframe), for rain drops.
    const w=readAC(path.join(acDir,"Models/Fuselage/res/A320-216.ac")).objects.find(x=>x.name==="Windsheild"),wp=[],wu=[];
    for(const fc of w.faces){const q=fc.refs.map(r=>w.verts[r[0]].map((c,i)=>c-[-16.47411,-.09483,-.00015][i])),c=q.reduce((s,p)=>s.map((x,i)=>x+p[i]/q.length),[0,0,0]),n=[0,0,0];q.forEach((p,i)=>{const r=q[(i+1)%q.length];n[0]+=(p[1]-r[1])*(p[2]+r[2]);n[1]+=(p[2]-r[2])*(p[0]+r[0]);n[2]+=(p[0]-r[0])*(p[1]+r[1]);});
      const l=Math.hypot(...n);n.forEach((x,i)=>n[i]=x/l);const t=[-n[2],0,n[0]],tl=Math.hypot(...t);t.forEach((x,i)=>t[i]=x/tl);const b=[n[1]*t[2]-n[2]*t[1],n[2]*t[0]-n[0]*t[2],n[0]*t[1]-n[1]*t[0]],s=b[1]<0?-1:1,U=p=>[(p[0]*t[0]+p[2]*t[2]),s*(p[0]*b[0]+p[1]*b[1]+p[2]*b[2])];
      for(let j=1;j<q.length-1;j++)for(const p of [q[0],q[j],q[j+1]]){wp.push(...p);wu.push(...U(p));}}
    push("panes.position",new Float32Array(wp));push("panes.uv",new Float32Array(wu));
    const head=Buffer.from(JSON.stringify(json)),size=Buffer.alloc(8);size.writeUInt32LE(0x53534352,0);size.writeUInt32LE(head.length+(4-(head.length%4))%4,4);
    const packed=gzipSync(Buffer.concat([size,head,Buffer.alloc((4-(head.length%4))%4,32),...chunks]),{level:9});fs.writeFileSync(path.join(OUT,"airport.bin.gz"),packed);log("airport.bin.gz",packed.length>>10,"KiB",JSON.stringify(json.meshes).slice(0,600),"lights",pts.length);
  }
  const extra=fs.readdirSync(OUT).filter(x=>x!=="manifest.json"&&x!=="NOTICE.txt").map(x=>[x,fs.statSync(path.join(OUT,x)).size]);
  const sha256=Object.fromEntries(extra.map(([x])=>[x,createHash("sha256").update(fs.readFileSync(path.join(OUT,x))).digest("hex")]));
  fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify({generator:"scripts/build-terrain.mjs",elevationSources:sources,draft,stand:L.STAND,groundAround:GROUND_AROUND,textures:report,files:Object.fromEntries(extra),sha256,downloadBytes:extra.reduce((s,x)=>s+x[1],0),textureBytes:Object.values(report).reduce((s,x)=>s+x.gpuBytes,0)},null,1));
  log("total download",(extra.reduce((s,x)=>s+x[1],0)/1048576).toFixed(2),"MiB, GPU textures",(Object.values(report).reduce((s,x)=>s+x.gpuBytes,0)/1048576).toFixed(1),"MiB");
  for(const w of workers)w.terminate();
}
