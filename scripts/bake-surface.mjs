#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Bake surface data for cockpit.opt.glb: ambient occlusion, window visibility, bent
// window direction, roughness, metalness and detail class, eight bytes per vertex.
// Everything is computed from the GPL-2.0 model in this repository; no photograph,
// scan or third-party texture is an input.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/bake-surface.mjs
//     [--out DIR] [--seconds N] [--threads 2] [--rays 128] [--debug DIR]
//
// Run it again after every change of cockpit.opt.glb: cockpit.surface.json holds the
// SHA-256 of the model and nobody may use the data with another model.
// Traced chunks are cached in A320_CACHE (default: the system temp directory), keyed by
// model and settings. --seconds stops after about N seconds with exit code 3; the
// same command then continues. The result depends on neither threads nor chunks.
// Tools: Node 22.23.5, meshoptimizer 1.3.0 (MIT), sharp 0.35.6 (Apache-2.0).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {packClass} from "../src/materials-logic.mjs";

// Millimetre details use the texture's own painted shading; this reaches further.
const AO_REACH=.8;        // metres at which an occluder stops counting
const START=.0004;        // rays start this far above the surface
const CHUNK=2048;         // receivers per work unit
const FAR=1e9;
const PLATE_AREA=.0015,PLATE_WIDTH=[.05,.2],PLATE_EVEN=.42; // square metres; metres of blur on flat plates; plates up to this size get one even slope

// ---------------------------------------------------------------- ray tracing

// Binned-SAH bounding volume hierarchy over triangle corners (nine floats each).
// Node: six bounds; [child or first triangle, 0 or triangle count].
function buildBvh(corners){
  const n=corners.length/9,order=new Uint32Array(n),mid=new Float32Array(n*3),low=new Float32Array(n*3),high=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    order[i]=i;
    for(let k=0;k<3;k++){
      const a=corners[i*9+k],b=corners[i*9+3+k],c=corners[i*9+6+k];
      low[i*3+k]=Math.min(a,b,c);high[i*3+k]=Math.max(a,b,c);mid[i*3+k]=(low[i*3+k]+high[i*3+k])/2;
    }
  }
  const bounds=new Float32Array(Math.max(1,2*n)*6),links=new Uint32Array(Math.max(1,2*n)*2),BINS=16;let used=1;
  const stack=[[0,0,n]];
  while(stack.length){
    const [node,from,to]=stack.pop(),b=[FAR,FAR,FAR,-FAR,-FAR,-FAR],c=[FAR,FAR,FAR,-FAR,-FAR,-FAR];
    for(let i=from;i<to;i++)for(let k=0,t=order[i]*3;k<3;k++){
      b[k]=Math.min(b[k],low[t+k]);b[k+3]=Math.max(b[k+3],high[t+k]);
      c[k]=Math.min(c[k],mid[t+k]);c[k+3]=Math.max(c[k+3],mid[t+k]);
    }
    for(let k=0;k<3;k++){bounds[node*6+k]=b[k]-1e-6;bounds[node*6+3+k]=b[k+3]+1e-6;}
    let best=(to-from)*1.2,axis=-1,cut=0;
    if(to-from>2)for(let k=0;k<3;k++){
      const size=c[k+3]-c[k];if(size<1e-7)continue;
      const count=new Uint32Array(BINS),box=Array.from({length:BINS},()=>[FAR,FAR,FAR,-FAR,-FAR,-FAR]);
      for(let i=from;i<to;i++){
        const t=order[i]*3,bin=Math.min(BINS-1,Math.floor((mid[t+k]-c[k])/size*BINS)),x=box[bin];count[bin]++;
        for(let d=0;d<3;d++){x[d]=Math.min(x[d],low[t+d]);x[d+3]=Math.max(x[d+3],high[t+d]);}
      }
      const area=x=>{const p=x[3]-x[0],q=x[4]-x[1],r=x[5]-x[2];return p<0?0:p*q+q*r+r*p;};
      const merge=(x,y)=>{for(let d=0;d<3;d++){x[d]=Math.min(x[d],y[d]);x[d+3]=Math.max(x[d+3],y[d+3]);}};
      const right=new Float64Array(BINS);let x=[FAR,FAR,FAR,-FAR,-FAR,-FAR],m=0;
      for(let i=BINS-1;i>0;i--){merge(x,box[i]);m+=count[i];right[i]=area(x)*m;}
      x=[FAR,FAR,FAR,-FAR,-FAR,-FAR];m=0;const whole=area(b)||1e-12;
      for(let i=1;i<BINS;i++){merge(x,box[i-1]);m+=count[i-1];const cost=1+(area(x)*m+right[i])/whole*1.2;if(m&&m<to-from&&cost<best){best=cost;axis=k;cut=c[k]+size*i/BINS;}}
    }
    if(axis<0&&to-from>8){axis=[0,1,2].reduce((a,k)=>c[k+3]-c[k]>c[a+3]-c[a]?k:a,0);cut=(c[axis]+c[axis+3])/2;}
    let m=from;
    if(axis>=0)for(let i=from;i<to;i++)if(mid[order[i]*3+axis]<cut){const t=order[i];order[i]=order[m];order[m++]=t;}
    if(axis<0||m===from||m===to){links[node*2]=from;links[node*2+1]=to-from;continue;}
    links[node*2]=used;links[node*2+1]=0;
    stack.push([used,from,m],[used+1,m,to]);used+=2;
  }
  // Corner, two edges, in leaf order.
  const tri=new Float32Array(new SharedArrayBuffer(n*36)),id=new Uint32Array(new SharedArrayBuffer(n*4));
  for(let i=0;i<n;i++){
    const t=order[i]*9;id[i]=order[i];
    for(let k=0;k<3;k++){tri[i*9+k]=corners[t+k];tri[i*9+3+k]=corners[t+3+k]-corners[t+k];tri[i*9+6+k]=corners[t+6+k]-corners[t+k];}
  }
  const share=(a,T)=>{const o=new T(new SharedArrayBuffer(a.byteLength));o.set(a);return o;};
  return {bounds:share(bounds.subarray(0,used*6),Float32Array),links:share(links.subarray(0,used*2),Uint32Array),tri,id};
}
const stackNodes=new Uint32Array(256),stackNear=new Float64Array(256);
// Nearest hit closer than limit. hit = {t, front, id}; returns whether hit changed.
function trace({bounds,links,tri,id},ox,oy,oz,dx,dy,dz,limit,hit){
  const ix=1/(dx||1e-20),iy=1/(dy||1e-20),iz=1/(dz||1e-20);
  // Index of the slab plane met first on each axis.
  const xn=ix<0?3:0,xf=3-xn,yn=iy<0?4:1,yf=5-yn,zn=iz<0?5:2,zf=7-zn;
  let top=0,found=false,node=0;
  for(;;){
    const count=links[node*2+1];let next=-1;
    if(count){
      for(let i=links[node*2],e=i+count;i<e;i++){
        const o=i*9,ax=tri[o+3],ay=tri[o+4],az=tri[o+5],bx=tri[o+6],by=tri[o+7],bz=tri[o+8];
        const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx,det=ax*px+ay*py+az*pz;
        if(det>-1e-14&&det<1e-14)continue;
        const f=1/det,sx=ox-tri[o],sy=oy-tri[o+1],sz=oz-tri[o+2],u=(sx*px+sy*py+sz*pz)*f;
        if(u<-1e-6||u>1.000001)continue;
        const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,v=(dx*qx+dy*qy+dz*qz)*f;
        if(v<-1e-6||u+v>1.000001)continue;
        const t=(bx*qx+by*qy+bz*qz)*f;
        if(t>0&&(t<limit?!(found&&hit.front&&det<0&&t>limit-1e-6):det>0&&found&&!hit.front&&t<limit+1e-6)){limit=t;hit.t=t;hit.front=det>0; // of two coincident faces, take the visible one
         hit.id=id[i];hit.u=u;hit.v=v;found=true;}
      }
    }else{
      const a=links[node*2],o=a*6,q=o+6;
      let na=(bounds[o+xn]-ox)*ix,fa=(bounds[o+xf]-ox)*ix,nb=(bounds[q+xn]-ox)*ix,fb=(bounds[q+xf]-ox)*ix,k;
      if((k=(bounds[o+yn]-oy)*iy)>na)na=k;if((k=(bounds[o+yf]-oy)*iy)<fa)fa=k;if((k=(bounds[o+zn]-oz)*iz)>na)na=k;if((k=(bounds[o+zf]-oz)*iz)<fa)fa=k;
      if((k=(bounds[q+yn]-oy)*iy)>nb)nb=k;if((k=(bounds[q+yf]-oy)*iy)<fb)fb=k;if((k=(bounds[q+zn]-oz)*iz)>nb)nb=k;if((k=(bounds[q+zf]-oz)*iz)<fb)fb=k;
      if(na<0)na=0;if(nb<0)nb=0;
      if(na>fa||na>=limit)na=FAR;if(nb>fb||nb>=limit)nb=FAR;
      if(na<=nb){if(na<FAR){next=a;if(nb<FAR){stackNodes[top]=a+1;stackNear[top++]=nb;}}}
      else{next=a+1;if(na<FAR){stackNodes[top]=a;stackNear[top++]=na;}}
    }
    while(next<0&&top)if(stackNear[--top]<limit)next=stackNodes[top];
    if(next<0)return found;
    node=next;
  }
}
// The fixed scene plus moving parts. phase 0..1 selects where between its end stops every
// control stands, so averaging over phases gives occlusion that fits every setting.
function rotation(axis,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),t=1-c,[x,y,z]=axis;
  return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c];
}
const turn=(m,x,y,z)=>[m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
const POSES=8;
function posesOf(mover){return mover.poses||=Array.from({length:POSES},(_,i)=>rotation(mover.axis,mover.from+(mover.to-mover.from)*(i+.5)/POSES));}
function traceScene(scene,ox,oy,oz,dx,dy,dz,pose,hit){
  hit.t=FAR;hit.mover=-1;
  trace(scene.fixed,ox,oy,oz,dx,dy,dz,FAR,hit);
  for(let i=0;i<scene.movers.length;i++){
    const m=scene.movers[i],cx=m.centre[0]-ox,cy=m.centre[1]-oy,cz=m.centre[2]-oz,along=cx*dx+cy*dy+cz*dz;
    if(along<-m.radius||along-m.radius>hit.t||cx*cx+cy*cy+cz*cz-along*along>m.radius*m.radius)continue;
    const p=posesOf(m)[pose],q=m.pivot,x=ox-q[0],y=oy-q[1],z=oz-q[2];
    if(trace(m.bvh,p[0]*x+p[3]*y+p[6]*z+q[0],p[1]*x+p[4]*y+p[7]*z+q[1],p[2]*x+p[5]*y+p[8]*z+q[2],
      p[0]*dx+p[3]*dy+p[6]*dz,p[1]*dx+p[4]*dy+p[7]*dz,p[2]*dx+p[5]*dy+p[8]*dz,hit.t,hit))hit.mover=i;
  }
  return hit.t<FAR;
}

// ---------------------------------------------------------------- receivers

const radical=(i,base)=>{let f=1,r=0;while(i){f/=base;r+=f*(i%base);i=Math.floor(i/base);}return r;};
const hash=i=>{let x=Math.imul(i^0x9e3779b9,0x85ebca6b);x=Math.imul(x^x>>>13,0xc2b2ae35);return ((x^x>>>16)>>>0)/4294967296;};
// The flight deck is closed apart from its window openings (glass is left out of the
// scene) and gaps around the rear door, so a ray that leaves forward of the rear wall and
// above the floor went through a window.
const WINDOW={side:1.5,front:-1.3,roof:1.7,aft:1.12,sill:.1};
function throughWindow(ox,oy,oz,dx,dy,dz){
  const t=Math.min(dx<0?(WINDOW.front-ox)/dx:FAR,dy>0?(WINDOW.roof-oy)/dy:FAR,dz?Math.max(0,((dz>0?1:-1)*WINDOW.side-oz)/dz):FAR);
  return t<FAR&&ox+dx*t<WINDOW.aft&&oy+dy*t>WINDOW.sill;
}
const OUT=8; // ao, window, bent xyz, share of rays that met a close back face, that met anything within 1.5 mm, unused
function bake({scene,points,directions,movers,rays,from,to,out}){
  const hit={};
  for(let r=from;r<to;r++){
    const o=r*3,mover=movers[r],nx=directions[o],ny=directions[o+1],nz=directions[o+2],o2=r*OUT;
    const sign=nz>=0?1:-1,a=-1/(sign+nz),b=nx*ny*a;
    const tx=1+sign*nx*nx*a,ty=sign*b,tz=-sign*nx,bx=b,by=sign+ny*ny*a,bz=-ny;
    const j0=hash(r*2),j1=hash(r*2+1),N=rays[r];let ao=0,win=0,wx=0,wy=0,wz=0,back=0,touch=0;
    for(let i=0;i<N;i++){
      const u=((i+.5)/N+j0)%1,v=(radical(i,2)+j1)%1,rr=Math.sqrt(u),phi=v*Math.PI*2,lx=rr*Math.cos(phi),ly=rr*Math.sin(phi),lz=Math.sqrt(Math.max(0,1-u));
      let dx=lx*tx+ly*bx+lz*nx,dy=lx*ty+ly*by+lz*ny,dz=lx*tz+ly*bz+lz*nz;
      let ox=points[o]+nx*START,oy=points[o+1]+ny*START,oz=points[o+2]+nz*START;const pose=i%POSES;
      if(mover>=0){
        const m=scene.movers[mover],p=posesOf(m)[pose],q=m.pivot;
        [dx,dy,dz]=turn(p,dx,dy,dz);[ox,oy,oz]=turn(p,ox-q[0],oy-q[1],oz-q[2]);ox+=q[0];oy+=q[1];oz+=q[2];
      }
      if(!traceScene(scene,ox,oy,oz,dx,dy,dz,pose,hit)){
        ao++;if(throughWindow(ox,oy,oz,dx,dy,dz)){win++;wx+=dx;wy+=dy;wz+=dz;}
        continue;
      }
      if(!hit.front&&hit.t<.05)back++;
      if(hit.t<.0015)touch++;
      const k=Math.min(1,hit.t/AO_REACH);ao+=k*(2-k);
    }
    out[o2]=ao/N;out[o2+1]=win/N;out[o2+2]=wx/N;out[o2+3]=wy/N;out[o2+4]=wz/N;out[o2+5]=back/N;out[o2+6]=touch/N;
  }
}
if(!isMainThread){
  parentPort.on("message",({from,to})=>{bake({...workerData,from,to});parentPort.postMessage(from);});
}


// ---------------------------------------------------------------- materials

// roughness and metalness are glTF values. Dielectrics have metalness 0; bare metal is
// near 1. The model's screw heads carry panel paint, so they are dielectric too.
// Detail classes: 0 none, 1 painted metal panel, 2 moulded plastic or rubber, 3 leather,
// 4 woven fabric or carpet, 5 brushed or cast metal, 6 smooth glass or lens.
// These are visual judgements of what each part is made of, not measured values.
const MATERIALS={
  legend:[.55,0,0],          // printed lettering, stickers, placards: nothing may disturb it
  panel:[.56,0,1],           // semi-matt blue-grey instrument, pedestal and overhead panels
  liningPaint:[.63,0,1],     // painted window frames, ceiling and wall panels
  trim:[.68,0,2],            // dark grey textured moulded lining
  recess:[.8,0,2],           // black cut-outs and the inside of housings
  plastic:[.5,0,2],          // black switch bodies, bezels, housings
  key:[.34,0,0],             // push-button faces with engraved legends, MCDU keys
  knob:[.44,0,2],            // light grey moulded knobs
  lever:[.42,0,2],           // thrust, speed brake, flap and engine master levers
  wheel:[.28,0,0],           // glossy pitch trim wheels
  grip:[.58,0,2],            // side-stick, tiller, handles
  guard:[.24,0,6],           // red translucent guards and fire handles
  toggle:[.3,.9,5],          // metal toggle levers
  fastener:[.36,0,5],        // quarter-turn fasteners and screw heads, in panel colour, polished by tools
  steel:[.42,.9,5],          // kick plates, sill strips, pedal plates, buckles
  chrome:[.2,1,5],           // polished handles
  grille:[.55,0,1],          // painted loudspeaker grilles
  pedal:[.5,0,5],            // painted ribbed cast rudder pedals
  leather:[.62,0,3],         // glareshield cover, consoles, roof lining
  cushion:[.56,0,3],         // armrests and headrests
  fabric:[.92,0,4],          // seat covers
  carpet:[.97,0,4],
  strap:[.8,0,4],            // harness webbing
  rubber:[.8,0,2],           // seals, eyecups, cables, headset pads
  enamel:[.28,0,0],          // fire extinguisher, glossy signal paint
  dial:[.65,0,0],            // instrument faces
  screen:[.1,0,6],           // display and lens glass
  visor:[.1,0,6],            // tinted sun visors
  buckle:[.4,0,0],           // harness buckle discs
  lamp:[.45,0,0],            // small lamps
  diffuser:[.55,0,2]         // frosted covers of the ceiling lights
};
// The source texture darkens the middle and the ends of the glareshield face with a shadow of its own, so that they look
// like another paint than the plates between them. Inside this box plates are brought to the common paint: PAINT is its
// linear luminance in that texture; PAINT_AIM is a little higher because these plates also face less of the windows.
// PAINT_MOST is the largest factor.
const FACE=[[-.4,.4,-.85],[-.33,.53,.85]],PAINT=.12,PAINT_AIM=.15,PAINT_MOST=2.26,DIFFUSER_PAINT=.4; // ceiling light covers are grey glass while they are off, not white
const LEVER=/^(thr_|SpdBrk|Flap|flap|[LR]cutoff|ParkBrk|gear_lever$)/;
const TOGGLE=/(Swtch$|_sw\d?$|EvacCapt-Purs|CockpitDoorSwitch|ELTSw$|ManVSCTLSwitch|vor-adf[-\d]|land_sw|radar_(gcs|multiscan|pws|sys)|atc_(sys|thrt|abv)|radio_on)/;
const GUARD=/(Guard|Cover|Prot$|^firebtn|firebtnbase)/;
// Regions in the shared atlases, in 1/1400 of the texture: [u0,v0,u1,v1,material].
const REGIONS={
  "fd_main.png":[
    [978,238,1060,320,"screen"],[1280,238,1348,320,"screen"],          // MCDU
    [98,984,180,1042,"screen"],[238,984,322,1042,"screen"],            // DCDU
    [720,1096,792,1128,"screen"],[718,1186,794,1220,"screen"],         // clock windows
    [390,1066,526,1224,"dial"],[580,1086,694,1224,"dial"],[356,1078,390,1230,"dial"],[526,1078,560,1230,"dial"],
    [502,1246,806,1288,"legend"],[14,0,436,28,"legend"],[1054,1078,1188,1104,"legend"],
    [46,684,146,872,"grille"],[1134,94,1190,150,"grille"],[1012,74,1064,126,"grille"],
    [1346,716,1362,768,"chrome"],
    [184,1142,254,1214,"fastener"],[504,1374,534,1392,"fastener"],[316,614,402,648,"fastener"],
    [56,1006,80,1034,"fastener"],[198,1006,222,1034,"fastener"],
    [1220,856,1394,1030,"wheel"]
  ],
  "fd_other.png":[
    [743,198,782,238,"screen"],[743,508,782,548,"screen"],             // EFB
    [1266,1018,1364,1170,"pedal"],                                     // heel plates
    [308,152,360,188,"plastic"],[426,152,476,188,"liningPaint"],
    [28,514,208,528,"steel"],[28,692,208,706,"steel"],                 // window sill strips
    [1204,70,1272,284,"liningPaint"],[1366,84,1398,120,"steel"],
    [1330,1170,1394,1232,"steel"],                                     // air outlets
    [628,718,680,818,"enamel"],[680,718,708,818,"steel"],              // fire extinguisher
    [804,908,890,978,"grille"],[938,14,962,38,"lamp"],
    [734,574,778,610,"guard"],[306,144,332,154,"guard"],[470,144,486,154,"guard"],
    [740,908,798,1036,"legend"],[738,1036,966,1246,"legend"],[804,978,1136,1230,"legend"],[976,878,1136,980,"legend"],
    [160,1096,736,1246,"legend"],[10,1246,830,1396,"legend"],[834,1236,984,1396,"legend"],[984,1236,1396,1396,"legend"],
    [1170,1220,1396,1250,"legend"],[1320,766,1400,916,"legend"],[1328,310,1386,378,"legend"],
    [966,126,994,378,"legend"],[270,276,292,306,"legend"]
  ]
};
/** Decide what one connected piece of surface is made of. c: mean sRGB colour 0..255. */
function materialOf({texture,material,part,colour:c,uv,size,centre}){
  const [r,g,b]=c,lum=(r+g+b)/3,chroma=Math.max(...c)-Math.min(...c),grey=chroma<12,blue=b-r>9&&b>=g&&lum>24;
  const u=uv[0]*1400,v=uv[1]*1400,region=REGIONS[texture]?.find(q=>u>=q[0]&&v>=q[1]&&u<=q[2]&&v<=q[3])?.[4];
  if(/\.screen$|_screen$/.test(part)||material.startsWith("display"))return "screen";
  if(/^visor_glass/.test(part))return "visor";
  if(/^(fcu2?|fd_glare):/.test(material))return "legend";
  if(material.startsWith("carpet"))return "carpet";
  if(material.startsWith("fabric"))return "fabric";
  if(material.startsWith("fd_leather"))return u>1240&&v<250?"legend":lum<9?"recess":"leather";
  if(material.startsWith("small-parts")){
    if(/^cpit_lamp/.test(part))return "diffuser";
    if(/lamp/.test(part))return "lamp";
    if(/^WindowShade/.test(part))return "rubber";
    if(/^(Plane|Sticker|efis|radio|clock|dcdu)/.test(part))return "legend";
    return "plastic";
  }
  if(material.startsWith("flat:"))return LEVER.test(part)?"lever":"plastic";
  if(material.startsWith("fd_buttons")){
    if(r>g*2+20)return v>570?"guard":"key";
    if(v<352)return "key";
    if(/^vor-adf|^(atc_(sys|thrt|abv)|radar_(gcs|multiscan|pws|sys)|radio_on)/.test(part)||TOGGLE.test(part)&&lum>58)return lum>58?"toggle":"plastic";
    if(GUARD.test(part))return "guard";
    return lum>58?"knob":v<560&&!/(sel|kno?b)$/i.test(part)?"key":"plastic";
  }
  if(/^trim_/.test(part)&&region==="wheel"&&lum<200)return "wheel";
  if(LEVER.test(part))return lum>180?"legend":/cutoff/.test(part)&&grey&&lum>70?"steel":blue?"panel":"lever";
  if(texture==="fd_main.png"){
    if(region==="screen"?lum<45:region)return region;
    if(blue)return "panel";
    if(lum>150&&grey)return "legend";
    return lum<14&&Math.max(...size)>.03?"recess":"plastic";
  }
  if(/^(sidestick|tiller|torch)/.test(part))return r>g*2+20?"guard":blue?"liningPaint":"grip";
  if(part==="Headset")return "rubber";
  if(part==="extinguisher")return r>g*2+20?"enamel":lum>60?"steel":"rubber";
  if(/RudderPedal/.test(part))return "pedal"; // ribs and heel plate share corners, so one material
  const seat=u>4&&u<610&&v>714&&v<884;
  if(seat){
    if((u>194&&u<218||u>494&&u<518)&&v>786&&v<812)return "buckle";
    if(grey&&lum>66)return "steel";
    if(lum>56&&b>r)return "cushion";
    return lum<24?"strap":"trim";
  }
  if(region==="screen"?lum<45:region)return region;
  if(r>g*2+40)return "legend";
  if(chroma>28&&r>b)return "plastic";
  if(b-r>20)return "liningPaint";
  if(grey&&lum>84)return Math.max(...size)>.25&&centre[1]>.9?"liningPaint":lum>190?"legend":"steel";
  return lum<20?"plastic":"trim";
}

// ---------------------------------------------------------------- input

const TYPES={5120:Int8Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const WIDTH={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
function readGlb(bytes,decoder){
  const length=bytes.readUInt32LE(12),j=JSON.parse(bytes.subarray(20,20+length)),bin=bytes.subarray(28+length);
  const accessor=i=>{
    if(i===undefined)return null;
    const a=j.accessors[i],v=j.bufferViews[a.bufferView],e=v.extensions?.EXT_meshopt_compression,T=TYPES[a.componentType],w=WIDTH[a.type];let data;
    if(e){data=new Uint8Array(e.count*e.byteStride);decoder.decodeGltfBuffer(data,e.count,e.byteStride,bin.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);}
    else data=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
    const view=new T(data.buffer.slice(data.byteOffset+(a.byteOffset||0),data.byteOffset+data.byteLength)),stride=(v.byteStride||e?.byteStride||w*T.BYTES_PER_ELEMENT)/T.BYTES_PER_ELEMENT;
    if(w===1)return Uint32Array.from(view.subarray(0,a.count));
    const out=new Float32Array(a.count*w),scale=a.normalized?1/{5120:127,5121:255,5123:65535}[a.componentType]:1;
    for(let i=0;i<a.count;i++)for(let k=0;k<w;k++)out[i*w+k]=view[i*stride+k]*scale;
    return out;
  };
  const image=m=>{const t=m.pbrMetallicRoughness.baseColorTexture;if(!t)return null;const x=j.textures[t.index];return j.images[x.source??x.extensions.KHR_texture_basisu.source].name;};
  const primitives=[];
  for(const node of j.nodes)if(node.mesh!==undefined)j.meshes[node.mesh].primitives.forEach((p,primitive)=>{
    if(node.matrix||node.translation||node.rotation||node.scale)throw new Error(node.name+": node transform is not identity");
    const m=j.materials[p.material];
    primitives.push({name:node.name,primitive,part:node.extras?.sourceName||node.name,fixed:!!node.extras?.static,group:node.extras?.group,
      material:m.name,mode:m.alphaMode||"OPAQUE",texture:image(m),factor:m.pbrMetallicRoughness.baseColorFactor,
      position:accessor(p.attributes.POSITION),normal:accessor(p.attributes.NORMAL),uv:accessor(p.attributes.TEXCOORD_0),colour:accessor(p.attributes.COLOR_0),index:accessor(p.indices)});
  });
  return {json:j,bin,primitives};
}
const sha256=b=>createHash("sha256").update(b).digest("hex");
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]);
const at=(a,i)=>[a[i*3],a[i*3+1],a[i*3+2]];

async function main(){
  const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),ASSETS=path.join(ROOT,"public/assets/a320");
  const args=process.argv.slice(2),option=(name,fallback)=>args.includes("--"+name)?args[args.indexOf("--"+name)+1]:fallback;
  if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
  const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"));
  const {MeshoptEncoder,MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href),sharp=require("sharp");
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
  const {CONTROL_MOTION,ownerOf,axisFor,isLampUv,KNOWN_LAMPS}=await import("../src/feedback-logic.mjs");
  const OUTDIR=path.resolve(option("out",ASSETS)),RAYS=Number(option("rays",128)),THREADS=Math.max(1,Number(option("threads",2))),SECONDS=Number(option("seconds",0));
  const started=Date.now(),say=(...x)=>console.log(((Date.now()-started)/1000).toFixed(1)+"s",...x);

  const modelBytes=fs.readFileSync(path.join(ASSETS,"cockpit.opt.glb")),modelHash=sha256(modelBytes);
  const meta=JSON.parse(fs.readFileSync(path.join(ASSETS,"cockpit.opt.json"),"utf8"));
  if(meta.sha256!==modelHash)throw new Error("cockpit.opt.json does not describe this cockpit.opt.glb (being rebuilt?)");
  const all=readGlb(modelBytes,MeshoptDecoder).primitives,prims=all.filter(p=>p.mode!=="BLEND");
  const source=readGlb(fs.readFileSync(path.join(ASSETS,"cockpit.glb")),MeshoptDecoder),images={};
  for(const i of source.json.images){
    const v=source.json.bufferViews[i.bufferView],{data,info}=await sharp(source.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    images[i.name]={data,w:info.width,h:info.height};
  }
  say("model",modelHash.slice(0,12),prims.length,"primitives");

  // ---- moving parts. A push button travels 2 mm: its rest position is good enough.
  // One that turns is averaged over its whole range, so it leaves no stain when it moves.
  const low={ir:[0,0,0],beacon:false,seatbelts:false,dome:0,annunciator:0,parkingBrake:false,lights:{}},high={ir:[1,1,1],beacon:true,seatbelts:true,dome:2,annunciator:2,parkingBrake:true,lights:{}};
  for(const k of ["overhead","panel","flood","pedestalFlood"]){low.lights[k]=0;high.lights[k]=1;}
  const movers=[],moverOf=new Map();
  for(const [id,spec] of Object.entries(CONTROL_MOTION)){
    if(spec.kind==="button")continue;
    const axis=axisFor(id,meta);if(!axis)continue;
    const nudge=spec.kind==="guarded"?6:0,from=spec.kind==="encoder"?0:spec.angle(low)-nudge,to=spec.kind==="encoder"?360:spec.angle(high)+nudge;
    moverOf.set(id,movers.length);movers.push({id,axis:axis.direction,pivot:axis.pivot,from:Math.min(from,to),to:Math.max(from,to),corners:[]});
  }
  // ---- occluders: opaque surfaces only. Lamp legends are hidden while a lamp is off, decals are mostly air.
  const fixed=[];
  for(const p of prims){
    p.mover=p.fixed?-1:moverOf.get(ownerOf(p.part))??-1;
    if(p.mode==="MASK"||p.group==="annunciators"||KNOWN_LAMPS.includes(p.part)||/_lit(\.|$)/.test(p.part))continue;
    const into=p.mover<0?fixed:movers[p.mover].corners,buttons=p.texture==="fd_buttons.png";
    for(let i=0;i<p.index.length;i+=3){
      const t=[p.index[i],p.index[i+1],p.index[i+2]];
      if(buttons&&t.every(v=>isLampUv(p.uv[v*2],p.uv[v*2+1])))continue;
      for(const v of t)into.push(p.position[v*3],p.position[v*3+1],p.position[v*3+2]);
    }
  }
  const scene={fixed:buildBvh(Float32Array.from(fixed)),movers:movers.map(({corners,...m})=>{
    const bvh=buildBvh(Float32Array.from(corners));let radius=0;
    for(let i=0;i<corners.length;i+=3)radius=Math.max(radius,Math.hypot(corners[i]-m.pivot[0],corners[i+1]-m.pivot[1],corners[i+2]-m.pivot[2]));
    return {...m,centre:m.pivot,radius:radius+1e-4,bvh};
  }).filter(m=>m.bvh.id.length)};
  // Movers without geometry were removed, so look indices up again.
  const live=new Map(scene.movers.map((m,i)=>[m.id,i]));for(const p of prims)p.mover=p.mover<0?-1:live.get(movers[p.mover].id)??-1;
  say("occluders",fixed.length/9,"fixed triangles,",scene.movers.length,"turning controls");

  // ---- receivers: every distinct corner (position and normal), whatever mesh it is in
  const groupOf=new Map(),corner=[],normal=[],groupMover=[],tris=[],seenTriangle=new Set();
  for(const p of prims){
    const n=p.position.length/3;p.groups=new Uint32Array(n);
    for(let v=0;v<n;v++){
      const q=at(p.position,v),m=at(p.normal,v),l=size(m)||1;for(let k=0;k<3;k++)m[k]/=l;
      const key=q.map(x=>Math.round(x*5e4)).join()+"|"+m.map(x=>Math.round(x*24)).join()+"|"+p.mover;
      let g=groupOf.get(key);if(g===undefined){g=corner.length;groupOf.set(key,g);corner.push(q);normal.push(m);groupMover.push(p.mover);}
      p.groups[v]=g;
    }
    for(let i=0;i<p.index.length;i+=3){
      const t=[p.groups[p.index[i]],p.groups[p.index[i+1]],p.groups[p.index[i+2]]],key=t.join();
      if(t[0]===t[1]||t[1]===t[2]||t[0]===t[2]||seenTriangle.has(key))continue;
      seenTriangle.add(key);
      const f=cross(minus(corner[t[1]],corner[t[0]]),minus(corner[t[2]],corner[t[0]])),l=size(f);
      if(l<1e-12)continue;
      tris.push({t,face:f.map(x=>x/l),area:l/2,prim:p});
    }
  }
  const G=corner.length,incident=Array.from({length:G},()=>[]);
  tris.forEach((x,i)=>x.t.forEach((g,k)=>incident[g].push(i,k)));
  // Samples: near each corner, pulled a little into the triangles around it, so a corner that
  // is buried in a neighbour or touches it still sees what its visible surface sees; and
  // spread over large triangles, whose three corners say little about their middle.
  const P=[],D=[],M=[],R=[],owner=[],weights=[];
  const push=(x,b,rays,g)=>{
    const [p0,p1,p2]=x.t.map(i=>corner[i]),q=[0,1,2].map(k=>p0[k]*b[0]+p1[k]*b[1]+p2[k]*b[2]);
    let d=[0,1,2].map(k=>normal[x.t[0]][k]*b[0]+normal[x.t[1]][k]*b[1]+normal[x.t[2]][k]*b[2]);const l=size(d);
    d=l>1e-3?d.map(v=>v/l):x.face;if(dot(d,x.face)<.3)d=x.face; // the visible side is the one the winding shows
    P.push(...q);D.push(...d);M.push(groupMover[x.t[0]]);R.push(rays);owner.push(g);weights.push(b);
  };
  const cornerSamples=[],innerSamples=[];
  for(let g=0;g<G;g++){
    const near=incident[g],count=near.length/2,use=Math.min(4,count);cornerSamples.push([P.length/3,use]);
    const order=Array.from({length:count},(_,i)=>i).sort((a,b)=>tris[near[b*2]].area-tris[near[a*2]].area||a-b);
    for(let i=0;i<use;i++){
      const x=tris[near[order[i]*2]],k=near[order[i]*2+1],mid=[0,1,2].map(d=>(corner[x.t[0]][d]+corner[x.t[1]][d]+corner[x.t[2]][d])/3);
      const pull=Math.min(.3,.004/Math.max(1e-9,size(minus(mid,corner[g])))),b=[pull/3,pull/3,pull/3];b[k]+=1-pull;
      push(x,b,Math.ceil(RAYS/use/8)*8,g);
    }
  }
  tris.forEach((x,i)=>{
    const [a,b,c]=x.t.map(k=>corner[k]),edge=Math.max(size(minus(b,a)),size(minus(c,b)),size(minus(a,c)));
    if(edge<.02)return;
    const n=Math.max(1,Math.min(400,Math.round(x.area/(x.prim.texture==="fd_main.png"?6e-5:2.5e-4))));innerSamples.push([i,P.length/3,n]);
    for(let s=0;s<n;s++){
      const u=Math.sqrt((s+.5)/n),v=(radical(s,2)+hash(i))%1;push(x,[1-u,u*(1-v),u*v],Math.max(48,Math.round(RAYS/3/8)*8),-1);
    }
  });
  const N=R.length,shared=(T,a)=>{const o=new T(new SharedArrayBuffer(a.length*T.BYTES_PER_ELEMENT));o.set(a);return o;};
  const data={scene,points:shared(Float32Array,P),directions:shared(Float32Array,D),movers:shared(Int16Array,M),rays:shared(Uint16Array,R),out:new Float32Array(new SharedArrayBuffer(N*OUT*4))};
  const rayCount=R.reduce((a,b)=>a+b,0);
  say(G,"corners,",tris.length,"triangles,",N,"samples,",(rayCount/1e6).toFixed(1)+"M rays");

  // ---- trace, in chunks that survive an interruption
  const stamp=createHash("sha256");for(const a of [data.points,data.directions,data.movers,data.rays,scene.fixed.tri,...scene.movers.flatMap(m=>[m.bvh.tri,Float64Array.from([...m.axis,...m.pivot,m.from,m.to])])])stamp.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
  const key=stamp.update(JSON.stringify([WINDOW,AO_REACH,START,POSES,bake.toString(),traceScene.toString(),trace.toString(),throughWindow.toString()])).digest("hex").slice(0,24);
  const cache=path.join(process.env.A320_CACHE||path.join(os.tmpdir(),"a320-surface-cache"),key),chunks=Math.ceil(N/CHUNK),todo=[];
  fs.mkdirSync(cache,{recursive:true});
  const raw=path.join(cache,"samples.f32"),done=path.join(cache,"done.u8"),finished=fs.existsSync(done)?new Uint8Array(fs.readFileSync(done)):new Uint8Array(chunks);
  if(finished.some(Boolean))data.out.set(new Float32Array(new Uint8Array(fs.readFileSync(raw)).buffer));
  for(let i=0;i<chunks;i++)if(!finished[i])todo.push(i);
  const save=()=>{fs.writeFileSync(raw+".tmp",Buffer.from(data.out.buffer));fs.renameSync(raw+".tmp",raw);fs.writeFileSync(done,finished);};
  if(todo.length){
    const total=todo.length;let stop=false;
    await Promise.all(Array.from({length:THREADS},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(fileURLToPath(import.meta.url),{workerData:data});
      const next=()=>{
        if(SECONDS&&Date.now()-started>SECONDS*1000)stop=true;
        if(stop||!todo.length){worker.terminate();resolve();return;}
        const i=todo.shift();worker.postMessage({from:i*CHUNK,to:Math.min(N,(i+1)*CHUNK)});
      };
      worker.on("message",from=>{finished[from/CHUNK]=1;next();});worker.on("error",reject);next();
    })));
    save();say("traced",total-todo.length,"of",total,"chunks");
    if(finished.some(x=>!x)){console.log("Not finished: run the same command again.");process.exit(3);}
  }

  // ---- fit corner values, so interpolation over each triangle matches the samples inside it
  const {out}=data,CHANNELS=5,x=new Float64Array(G*CHANNELS),known=new Float64Array(G),area=new Float64Array(G);
  for(const {t,area:a} of tris)for(const g of t)area[g]+=a/3;
  // Inside a neighbour, or covered by a sheet lying on top (the model has a few overlapping coplanar
  // faces): nobody sees that point, or sees it only in place of the sheet. It must not look black.
  // A sheet within 1 cm above, facing the same way, covers a point even where rays escape at its edge.
  const covered=new Uint8Array(N),up={};
  for(let s=0;s<N;s++){
    const o=s*3,nx=D[o],ny=D[o+1],nz=D[o+2];up.t=.01;
    if(!traceScene(scene,P[o]+nx*START,P[o+1]+ny*START,P[o+2]+nz*START,nx,ny,nz,0,up)||up.t>=.01||up.mover>=0)continue;
    const i=up.id*9,f=cross([0,1,2].map(k=>fixed[i+3+k]-fixed[i+k]),[0,1,2].map(k=>fixed[i+6+k]-fixed[i+k]));
    if(Math.abs(dot(f,[nx,ny,nz]))>.95*size(f))covered[s]=1;
  }
  say("covered samples",covered.reduce((a,b)=>a+b,0));
  const hidden=s=>covered[s]||out[s*OUT+5]>.4||out[s*OUT+6]>.85;
  let buried=0;
  for(let g=0;g<G;g++){
    const [from,count]=cornerSamples[g];let w=0;
    for(let s=from;s<from+count;s++){
      if(hidden(s))continue;
      w++;for(let c=0;c<CHANNELS;c++)x[g*CHANNELS+c]+=out[s*OUT+c];
    }
    if(w){known[g]=1;for(let c=0;c<CHANNELS;c++)x[g*CHANNELS+c]/=w;}else buried++;
  }
  // Buried corners first take the average of what their triangles know.
  const neighbours=Array.from({length:G},()=>new Set());for(const {t} of tris)for(let k=0;k<3;k++){neighbours[t[k]].add(t[(k+1)%3]);neighbours[t[(k+1)%3]].add(t[k]);}
  const filled=known.slice();
  for(let pass=0;pass<40;pass++){
    const add=[];
    for(let g=0;g<G;g++)if(!filled[g]){
      let w=0;const sum=new Float64Array(CHANNELS);
      for(const h of neighbours[g])if(filled[h]){w++;for(let c=0;c<CHANNELS;c++)sum[c]+=x[h*CHANNELS+c];}
      if(w)add.push([g,sum.map(v=>v/w)]);
    }
    if(!add.length)break;
    for(const [g,v] of add){x.set(v,g*CHANNELS);filled[g]=1;}
  }
  for(let g=0;g<G;g++)if(!filled[g])x[g*CHANNELS]=.5; // enclosed parts nobody can see
  const start=x.slice(),rows=[];
  // How visible are creases: change of the occlusion slope across an edge between two coplanar triangles, times 1 cm,
  // relative to the value there. Only triangles higher than 1 cm count; edges are weighted by their length.
  const crease=()=>{
    const list=[],open=new Map();
    tris.forEach(({t,face,area:a,prim},i)=>{for(let k=0;k<3;k++){
      const p=t[k],q=t[(k+1)%3],e=p<q?p*G+q:q*G+p,j=open.get(e);if(j===undefined){open.set(e,i);continue;}
      const o=tris[j],l=size(minus(corner[p],corner[q]));if(dot(face,o.face)<.998||l<.02||2*a/l<.01||2*o.area/l<.01)continue;
      const slope=T=>{ // gradient of the interpolated value along the direction across the edge
        const [A,B,C]=T.t.map(g=>corner[g]),n=T.face,along=minus(corner[q],corner[p]).map(v=>v/l),side=cross(n,along),v=T.t.map(g=>x[g*CHANNELS]*(.3+x[g*CHANNELS+1]));
        const g=[cross(n,minus(C,B)),cross(n,minus(A,C)),cross(n,minus(B,A))];return g.reduce((s,d,m)=>s+dot(d,side)*v[m],0)/(2*T.area);
      };
      const here=(x[p*CHANNELS]*(.3+x[p*CHANNELS+1])+x[q*CHANNELS]*(.3+x[q*CHANNELS+1]))/2;
      if(prim.texture==="fd_main.png"&&here>.05)list.push([Math.abs(slope(tris[i])-slope(o))*.01/here,l]);
    }});
    list.sort((a,b)=>a[0]-b[0]);const total=list.reduce((s,q)=>s+q[1],0);let run=0;const at=f=>{run=0;for(const [v,l] of list){run+=l;if(run>=total*f)return v.toFixed(3);}};
    return ["median",at(.5),"90%",at(.9),"99%",at(.99)].join(" ");
  };
  for(const [i,from,count] of innerSamples)for(let s=from;s<from+count;s++)
    if(!hidden(s))rows.push({t:tris[i].t,b:weights[s],w:tris[i].area/count,s,tri:i});
  const error=(field,c)=>rows.map(({t,b,s})=>b[0]*field[t[0]*CHANNELS+c]+b[1]*field[t[1]*CHANNELS+c]+b[2]*field[t[2]*CHANNELS+c]-out[s*OUT+c]);
  const before=error(start,0);
  // Long thin triangles on flat panels would show as streaks. Where two of them share an edge and a
  // plane, their gradients should agree: the far corner should lie on the other one's slope.
  const SPAN=.03,SMOOTH=.25,bends=[],edges=new Map();
  tris.forEach(({t,face,area:a},i)=>{for(let k=0;k<3;k++){
    const p=t[k],q=t[(k+1)%3],far=t[(k+2)%3],e=p<q?p*G+q:q*G+p,other=edges.get(e);
    if(other===undefined){edges.set(e,i);continue;}
    const o=tris[other];if(dot(face,o.face)<.98)continue;
    const reach=(x,v)=>{ // barycentric coordinates of v in triangle x, and its distance from the shared edge
      const [A,B,C]=x.t.map(g=>corner[g]),n=x.face,d=2*x.area;
      return [dot(cross(minus(C,B),minus(v,B)),n)/d,dot(cross(minus(A,C),minus(v,C)),n)/d,dot(cross(minus(B,A),minus(v,A)),n)/d];
    };
    const v=corner[far],b=reach(o,v),length=size(minus(corner[p],corner[q])),height=2*a/(length||1),height2=2*o.area/(length||1);
    // Divide by the larger height, so slivers cannot blow the equation up.
    const scale=SPAN/Math.max(height,height2,.002)/Math.max(1,...b.map(Math.abs));
    bends.push([o.t[0],o.t[1],o.t[2],far,b[0]*scale,b[1]*scale,b[2]*scale,-scale,(a+o.area)*SMOOTH]);
  }});
  say("crease before fitting",crease());
  // Conjugate gradients on: match the samples + stay near the corner's own value + bend little.
  const keep=Float64Array.from({length:G},(_,g)=>area[g]*(known[g]?.12:.05)+1e-10);
  const multiply=(v,into)=>{
    for(let g=0;g<G;g++)into[g]=keep[g]*v[g];
    for(const {t,b,w} of rows){const e=w*(b[0]*v[t[0]]+b[1]*v[t[1]]+b[2]*v[t[2]]);into[t[0]]+=b[0]*e;into[t[1]]+=b[1]*e;into[t[2]]+=b[2]*e;}
    for(const q of bends){const e=q[8]*(q[4]*v[q[0]]+q[5]*v[q[1]]+q[6]*v[q[2]]+q[7]*v[q[3]]);for(let k=0;k<4;k++)into[q[k]]+=q[4+k]*e;}
  };
  const diagonal=keep.slice();
  for(const {t,b,w} of rows)for(let k=0;k<3;k++)diagonal[t[k]]+=w*b[k]*b[k];
  for(const q of bends)for(let k=0;k<4;k++)diagonal[q[k]]+=q[8]*q[4+k]*q[4+k];
  for(let c=0;c<CHANNELS;c++){
    const v=Float64Array.from({length:G},(_,g)=>x[g*CHANNELS+c]),r=new Float64Array(G),q=new Float64Array(G),d=new Float64Array(G);
    multiply(v,q);for(let g=0;g<G;g++)r[g]=keep[g]*start[g*CHANNELS+c]-q[g];
    for(const {t,b,w,s} of rows)for(let k=0;k<3;k++)r[t[k]]+=w*b[k]*out[s*OUT+c];
    let rho=0;for(let g=0;g<G;g++){d[g]=r[g]/diagonal[g];rho+=r[g]*d[g];}
    const goal=rho*1e-8;
    for(let step=0;step<250&&rho>goal;step++){
      multiply(d,q);let dq=0;for(let g=0;g<G;g++)dq+=d[g]*q[g];
      const alpha=rho/dq;let next=0;
      for(let g=0;g<G;g++){v[g]+=alpha*d[g];r[g]-=alpha*q[g];next+=r[g]*r[g]/diagonal[g];}
      const beta=next/rho;rho=next;for(let g=0;g<G;g++)d[g]=r[g]/diagonal[g]+beta*d[g];
    }
    // Never leave the range seen around a corner: a fit may overshoot where samples are missing.
    for(let g=0;g<G;g++){
      let least=start[g*CHANNELS+c],most=least;for(const h of neighbours[g]){const y=start[h*CHANNELS+c];if(y<least)least=y;if(y>most)most=y;}
      x[g*CHANNELS+c]=Math.max(least-.08,Math.min(most+.08,v[g]));
    }
  }
  say("crease after fitting",crease());
  // ---- flat plates. Three corners of a long thin triangle cannot carry a contact shadow: it would show as a
  // wedge or a fan of creases across a panel that is really even. Inside each flat piece every corner of a long
  // triangle therefore takes a smooth value instead: a weighted straight-line fit through the samples around it,
  // the wider the longer its triangles are. Small triangles keep the fitted contact values.
  const plate=new Int32Array(tris.length).fill(-1),beside=Array.from({length:tris.length},()=>[]),shared2=new Map();
  tris.forEach(({t},i)=>{for(let k=0;k<3;k++){const p=t[k],q=t[(k+1)%3],e=p<q?p*G+q:q*G+p,o=shared2.get(e);if(o===undefined)shared2.set(e,i);else{beside[i].push(o);beside[o].push(i);}}});
  const inPlate=new Map();rows.forEach((r,i)=>{let l=inPlate.get(r.tri);if(!l)inPlate.set(r.tri,l=[]);l.push(i);});
  let plates=0,smoothed=0;
  for(let first=0;first<tris.length;first++){
    if(plate[first]>=0)continue;
    const members=[first],face=tris[first].face;plate[first]=first;let whole=0;
    for(let k=0;k<members.length;k++){const m=members[k];whole+=tris[m].area;for(const o of beside[m])if(plate[o]<0&&dot(tris[o].face,tris[m].face)>.996&&dot(tris[o].face,face)>.96){plate[o]=first;members.push(o);}}
    if(whole<PLATE_AREA)continue;
    const reach=new Map(); // longest triangle edge at each corner of the plate
    for(const m of members){const t=tris[m].t,l=Math.max(...t.map((g,k)=>size(minus(corner[g],corner[t[(k+1)%3]]))));for(const g of t)reach.set(g,Math.max(reach.get(g)||0,l));}
    if(Math.max(...reach.values())<.03)continue;
    plates++;
    const list=members.flatMap(m=>inPlate.get(m)||[]);if(list.length<4)continue;
    const flat=face.map(Math.abs),axis=flat.indexOf(Math.max(...flat)),[iu,iv]=[0,1,2].filter(k=>k!==axis);
    const px=new Float64Array(list.length),py=new Float64Array(list.length);
    list.forEach((r,i)=>{const {s}=rows[r];px[i]=P[s*3+iu];py[i]=P[s*3+iv];});
    const extent=Math.hypot(...[px,py].map(a=>{let lo=FAR,hi=-FAR;for(const v of a){lo=Math.min(lo,v);hi=Math.max(hi,v);}return hi-lo;}));
    for(const [g,l] of reach){
      if(l<.02)continue;
      // Only a value that changes along a straight line looks the same whichever way a plate is cut into triangles.
      const cx=corner[g][iu],cy=corner[g][iv];let h=extent<PLATE_EVEN?1e3:Math.min(PLATE_WIDTH[1],Math.max(PLATE_WIDTH[0],l*.45)),value=null;
      for(let attempt=0;attempt<4&&!value;attempt++,h*=2){
        let w0=0,wx=0,wy=0,wxx=0,wxy=0,wyy=0;const b0=new Float64Array(CHANNELS),bx=new Float64Array(CHANNELS),by=new Float64Array(CHANNELS);let n=0;
        for(let i=0;i<px.length;i++){
          const dx=(px[i]-cx)/h,dy=(py[i]-cy)/h,d=dx*dx+dy*dy;if(d>9)continue;
          const r=rows[list[i]],w=r.w*Math.exp(-d/2);n++;w0+=w;wx+=w*dx;wy+=w*dy;wxx+=w*dx*dx;wxy+=w*dx*dy;wyy+=w*dy*dy;
          for(let c=0;c<CHANNELS;c++){const y=out[r.s*OUT+c];b0[c]+=w*y;bx[c]+=w*dx*y;by[c]+=w*dy*y;}
        }
        if(n<8)continue;
        // Solve for the value at the corner; the small diagonal term leans towards a plain mean where samples lie in a line.
        const lean=extent<PLATE_EVEN?1e-12:.05,a=w0,e=wxx+w0*lean,f=wyy+w0*lean,det=a*(e*f-wxy*wxy)-wx*(wx*f-wxy*wy)+wy*(wx*wxy-e*wy);if(!(det>0))continue;
        value=Array.from({length:CHANNELS},(_,c)=>((e*f-wxy*wxy)*b0[c]-(wx*f-wxy*wy)*bx[c]+(wx*wxy-e*wy)*by[c])/det);
      }
      if(!value)continue;
      const t=Math.min(1,Math.max(0,(l-.02)/.04)),k=t*t*(3-2*t);smoothed++;
      for(let c=0;c<CHANNELS;c++)x[g*CHANNELS+c]+=(Math.max(c<2?0:-1,Math.min(1,value[c]))-x[g*CHANNELS+c])*k;
    }
  }
  say(plates,"flat plates,",smoothed,"corners evened out; crease on plates (99th percentile, change of slope over 1 cm)",crease());
  const after=error(x,0);
  // How well can three corners carry the shadow of a large triangle? Report the worst meshes.
  const fit=new Map();
  rows.forEach((r,i)=>{
    const name=tris[r.tri].prim.name,q=fit.get(name)||{mesh:name,m2:0,before:0,after:0,off:0,rays:0};fit.set(name,q);
    q.m2+=r.w;q.before+=r.w*before[i]**2;q.after+=r.w*after[i]**2;if(Math.abs(after[i])>.12)q.off+=r.w;
  });
  // For comparison: what would be left if these triangles were split into pieces of about 10 cm.
  const cellsOf=new Map();
  rows.forEach(r=>{
    const {t,b}=r,k=tris[r.tri].prim.name+"|"+tris[r.tri].face.map(v=>Math.round(v*4)).join()+"|"+[0,1,2].map(d=>Math.round((corner[t[0]][d]*b[0]+corner[t[1]][d]*b[1]+corner[t[2]][d]*b[2])*10)).join(),y=out[r.s*OUT];
    const q=cellsOf.get(k)||{name:tris[r.tri].prim.name,w:0,y:0,y2:0};cellsOf.set(k,q);q.w+=r.w;q.y+=r.w*y;q.y2+=r.w*y*y;
  });
  for(const q of cellsOf.values())fit.get(q.name).split=(fit.get(q.name).split||0)+Math.max(0,q.y2-q.y*q.y/q.w);
  const fitting=[...fit.values()].map(q=>({mesh:q.mesh,rmsIfSplit:+Math.sqrt(q.split/q.m2).toFixed(3),m2:+q.m2.toFixed(3),rmsBefore:+Math.sqrt(q.before/q.m2).toFixed(3),rmsAfter:+Math.sqrt(q.after/q.m2).toFixed(3),shareOff:+(q.off/q.m2).toFixed(3)})).filter(q=>q.m2>.05).sort((a,b)=>b.rmsAfter*b.m2-a.rmsAfter*a.m2);
  const worst=new Map();rows.forEach((r,i)=>{const w=worst.get(r.tri)||{e:0,a:0};w.e+=r.w*after[i]**2;w.a+=r.w;worst.set(r.tri,w);});
  say("fit done;",buried,"buried corners");

  // ---- materials, one per connected piece of surface: a class index must not be interpolated
  const cells=new Map(),SCALE=2000;
  for(const p of source.primitives)for(let v=0;v<p.position.length;v+=3){
    const k=[0,1,2].map(d=>Math.round(p.position[v+d]*SCALE)).join();let list=cells.get(k);if(!list)cells.set(k,list=[]);if(!list.includes(p))list.push(p);
  }
  const partAt=(q,texture)=>{
    const c=q.map(v=>Math.round(v*SCALE));let other=null;
    for(const dx of [0,-1,1])for(const dy of [0,-1,1])for(const dz of [0,-1,1]){
      const list=cells.get([c[0]+dx,c[1]+dy,c[2]+dz].join());if(!list)continue;
      const same=list.find(p=>p.texture===texture);if(same)return same.part;other||=list[0].part;
    }
    return other;
  };
  const tally={},pieces=[];
  for(const p of prims){
    // Corners at the same place on the same texture chart belong together even across a hard edge.
    const n=p.position.length/3,places=[new Map(),new Map()],up=[0,1].map(()=>Uint32Array.from({length:n},(_,i)=>i));
    const root=(u,a)=>{while(u[a]!==a)a=u[a]=u[u[a]];return a;},find=a=>root(up[0],a),object=a=>root(up[1],a);
    for(let v=0;v<n;v++)[0,1].forEach(k=>{
      const here=at(p.position,v).map(x=>Math.round(x*2e4)).join()+(k||!p.uv?"":"|"+Math.round(p.uv[v*2]*8192)+","+Math.round(p.uv[v*2+1]*8192)),w=places[k].get(here);
      if(w===undefined)places[k].set(here,v);else up[k][root(up[k],v)]=root(up[k],w);
    });
    for(let i=0;i<p.index.length;i+=3)for(const u of up){u[root(u,p.index[i])]=root(u,p.index[i+1]);u[root(u,p.index[i+1])]=root(u,p.index[i+2]);}
    // Whole objects: their extent tells a deep recess or a large lining from a small part.
    const objects=new Map();
    for(let i=0;i<p.index.length;i+=3){
      const r=object(p.index[i]);let q=objects.get(r);if(!q)objects.set(r,q={min:[9,9,9],max:[-9,-9,-9]});
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){const e=p.position[p.index[i+j]*3+k];q.min[k]=Math.min(q.min[k],e);q.max[k]=Math.max(q.max[k],e);}
    }
    const islands=new Map(),image=images[p.texture];
    for(let i=0;i<p.index.length;i+=3){
      const r=find(p.index[i]);let q=islands.get(r);
      if(!q)islands.set(r,q={object:objects.get(object(p.index[i])),area:0,colour:[0,0,0],uv:[0,0],min:[9,9,9],max:[-9,-9,-9],triangles:0,votes:new Map()});
      const t=[p.index[i],p.index[i+1],p.index[i+2]],[a,b,c]=t.map(v=>at(p.position,v)),s=size(cross(minus(b,a),minus(c,a)))/2+1e-12;q.area+=s;q.triangles++;
      for(const e of [a,b,c])for(let k=0;k<3;k++){q.min[k]=Math.min(q.min[k],e[k]);q.max[k]=Math.max(q.max[k],e[k]);}
      if(p.fixed&&q.triangles<=12){const name=partAt(a,p.texture);if(name)q.votes.set(name,(q.votes.get(name)||0)+1);}
      for(const w of [[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]]){
        let u=0,v=0;if(p.uv)t.forEach((e,k)=>{u+=p.uv[e*2]*w[k];v+=p.uv[e*2+1]*w[k];});q.uv[0]+=u*s/4;q.uv[1]+=v*s/4;
        const o=image?(((Math.floor(v*image.h)%image.h)+image.h)%image.h*image.w+((Math.floor(u*image.w)%image.w)+image.w)%image.w)*4:0;
        for(let k=0;k<3;k++)q.colour[k]+=(image?image.data[o+k]:p.colour?p.colour[t[0]*4+k]*255:p.factor[k]*255)*s/4;
      }
    }
    for(const q of islands.values()){
      const part=[...q.votes].sort((a,b)=>b[1]-a[1])[0]?.[0]||p.part;
      q.material=materialOf({texture:p.texture,material:p.material,part,colour:q.colour.map(v=>v/q.area),uv:q.uv.map(v=>v/q.area),size:minus(q.object.max,q.object.min),centre:q.min.map((v,k)=>(v+q.max[k])/2)});
      const s=tally[q.material]||={pieces:0,cm2:0};s.pieces++;s.cm2+=q.area*1e4;pieces.push(q.piece={part,mesh:p.name,...q});
    }
    p.kind=Array.from({length:n},(_,v)=>islands.get(find(v))?.material||"plastic");
    // Most frequent brightness of the blue-grey paint on each larger plate of the glareshield face, legends and cut-outs left out.
    if(p.texture==="fd_main.png")for(let i=0;i<p.index.length;i+=3){
      const q=islands.get(find(p.index[i]));if(q.material!=="panel"||q.area<.002||q.min.some((x,k)=>x<FACE[0][k])||q.max.some((x,k)=>x>FACE[1][k]))continue;
      const c=[0,1,2].map(k=>[p.uv[p.index[i+k]*2]*image.w,p.uv[p.index[i+k]*2+1]*image.h]),texels=Math.abs((c[1][0]-c[0][0])*(c[2][1]-c[0][1])-(c[2][0]-c[0][0])*(c[1][1]-c[0][1]))/2;
      const h=q.paints||=new Float64Array(26),most=Math.min(300,Math.ceil(texels/24));
      for(let s=0;s<most;s++){
        const a=Math.sqrt((s+.5)/most),b=(radical(s,2)+hash(i))%1,w=[1-a,a*(1-b),a*b],x=Math.floor(w[0]*c[0][0]+w[1]*c[1][0]+w[2]*c[2][0]),y=Math.floor(w[0]*c[0][1]+w[1]*c[1][1]+w[2]*c[2][1]);
        const o=(((y%image.h)+image.h)%image.h*image.w+((x%image.w)+image.w)%image.w)*4,[r,g,l]=image.data.subarray(o,o+3),m=texels/most;h[25]+=m;
        if(l-r>9&&l>=g&&r+g+l>72)h[Math.min(23,Math.floor(((g/255+.055)/1.055)**2.4*120))]+=m;
      }
    }
    for(const q of islands.values()){
      q.paint=1;
      if(q.material==="diffuser")q.paint=DIFFUSER_PAINT;
      if(!q.paints)continue;
      const h=q.paints.subarray(0,24),blue=h.reduce((a,b)=>a+b,0);let top=0,peak=0; // two neighbouring steps hold the paint
      for(let k=0;k<23;k++)if(h[k]+h[k+1]>peak){peak=h[k]+h[k+1];top=(h[k]*(k+.5)+h[k+1]*(k+1.5))/peak/120;}
      if(blue>h.length&&blue>.4*q.paints[25]&&peak>.35*blue&&top<PAINT*.85)q.paint=Math.min(PAINT_MOST,PAINT_AIM/top);
      delete q.paints;q.piece.paint=q.paint;
    }
    p.paint=Float32Array.from({length:n},(_,v)=>islands.get(find(v))?.paint||1);
  }
  for(const s of Object.values(tally))s.cm2=Math.round(s.cm2);
  say("materials",JSON.stringify(tally));

  // ---- write
  // Fewer steps than a byte allows: interpolation hides them and the download shrinks by a third.
  const steps=(v,n)=>Math.round(Math.max(0,Math.min(1,v))*n)*255/n,byte=v=>steps(v,255),blobs=[],meshes=[];let offset=0,vertices=0;
  const put=bytes=>{const range={byteOffset:offset,byteLength:bytes.length};blobs.push(Buffer.from(bytes));offset+=bytes.length;const pad=(4-offset%4)%4;if(pad){blobs.push(Buffer.alloc(pad));offset+=pad;}return range;};
  // The window direction varies slowly in space. Corners within 2.5 cm that face the same way share
  // one, which averages the noise of many small parts away and halves the size of this attribute.
  const SKY=[-.75,.62,0]; // middle of the windscreen: what a point that sees no window leans towards
  const places=new Map(),direction=Array.from({length:G},(_,g)=>{
    const key=corner[g].map(v=>Math.round(v*40)).join()+"|"+normal[g].map(v=>Math.round(v*1.4)).join()+"|"+groupMover[g];
    let q=places.get(key);if(!q)places.set(key,q=[0,0,0]);
    const towards=minus(SKY,corner[g]),l=size(towards)||1;for(let k=0;k<3;k++)q[k]+=x[g*CHANNELS+2+k]+.025*towards[k]/l;
    return q;
  });
  for(const p of prims){
    const n=p.groups.length,A=new Uint8Array(n*4),B=new Uint8Array(n*4);vertices+=n;
    for(let v=0;v<n;v++){
      const g=p.groups[v],o=g*CHANNELS,[rough,metal,detail]=MATERIALS[p.kind[v]],d=direction[g],m=size(d)||1;
      // Light bounced once more off surfaces of about 21 % albedo opens the corners a little.
      A[v*4]=steps(x[o]/(1-.21*(1-x[o])),63);A[v*4+1]=steps(x[o+1],127);A[v*4+2]=byte(rough);A[v*4+3]=byte(metal);
      for(let k=0;k<3;k++)B[v*4+k]=steps(d[k]/m*.5+.5,31);
      B[v*4+3]=packClass(detail,p.paint[v]);
    }
    // A code must not be interpolated: every triangle has one.
    for(let i=0;i<p.index.length;i+=3)if(B[p.index[i]*4+3]!==B[p.index[i+1]*4+3]||B[p.index[i]*4+3]!==B[p.index[i+2]*4+3])throw new Error(p.name+": a triangle mixes detail classes");
    meshes.push({name:p.name,primitive:p.primitive,count:n,surfaceA:put(MeshoptEncoder.encodeGltfBuffer(A,n,4,"ATTRIBUTES")),surfaceB:put(MeshoptEncoder.encodeGltfBuffer(B,n,4,"ATTRIBUTES"))});
  }
  const bin=Buffer.concat(blobs);
  const json={version:1,modelHash,sha256:sha256(bin),bytes:bin.length,gpuBytes:vertices*8,vertices,
    encoding:"EXT_meshopt_compression ATTRIBUTES, 4 bytes per vertex, no filter; meshopt vertex stream version 0",
    steps:{ambientOcclusion:64,windowVisibility:128,windowDirection:32},
    attributes:{surfaceA:["ambientOcclusion","windowVisibility","roughness","metalness"],surfaceB:["windowDirectionX","windowDirectionY","windowDirectionZ","detailClass+8*paintStep, see unpackClass() in src/materials-logic.mjs"]},
    aoReachMetres:AO_REACH,bounceAlbedo:.21,raysPerCorner:RAYS,
    detailClasses:["none","painted metal","moulded plastic or rubber","leather","woven fabric or carpet","brushed or cast metal","smooth glass or lens"],
    materials:Object.fromEntries(Object.entries(MATERIALS).map(([k,[roughness,metalness,detailClass]])=>[k,{roughness,metalness,detailClass,...(tally[k]||{pieces:0,cm2:0})}])),
    meshes,
    sources:[{what:"geometry, part names and texture colours",from:"cockpit.opt.glb, cockpit.opt.json and cockpit.glb of this repository",licence:"GPL-2.0"},
      {what:"occlusion, window light and material values",from:"computed by scripts/bake-surface.mjs; no photograph, scan or third-party texture is an input",licence:"GPL-2.0-only"}]};
  fs.mkdirSync(OUTDIR,{recursive:true});
  fs.writeFileSync(path.join(OUTDIR,"cockpit.surface.bin"),bin);fs.writeFileSync(path.join(OUTDIR,"cockpit.surface.json"),JSON.stringify(json)+"\n");
  say("wrote",bin.length,"bytes for",vertices,"vertices,",vertices*8,"bytes in GPU memory");
  if(args.includes("--debug")){
    const dir=path.resolve(option("debug"));fs.mkdirSync(dir,{recursive:true});
    const big=[...worst].map(([i,w])=>({mesh:tris[i].prim.name,part:partAt(corner[tris[i].t[0]],tris[i].prim.texture),cm2:+(w.a*1e4).toFixed(0),rms:+Math.sqrt(w.e/w.a).toFixed(3),at:[0,1,2].map(k=>+((corner[tris[i].t[0]][k]+corner[tris[i].t[1]][k]+corner[tris[i].t[2]][k])/3).toFixed(2))})).sort((a,b)=>b.cm2*b.rms**2-a.cm2*a.rms**2).slice(0,60);
    fs.writeFileSync(path.join(dir,"fit.json"),JSON.stringify({fitting,big},null,1));
    fs.writeFileSync(path.join(dir,"pieces.json"),JSON.stringify(pieces.map(({votes,object,...q})=>q)));
    console.table(fitting.slice(0,20));
  }
}
export {buildBvh,trace,traceScene,bake,throughWindow,materialOf,readGlb,MATERIALS,OUT,FAR};
if(isMainThread&&process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
