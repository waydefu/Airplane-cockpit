// node film/logo9/bake.mjs: takes the aircraft of the site as it stands on the taxiway and writes its triangles, in its own frame, for the stage of the mark.
import {reel} from "../reel.mjs";import fs from "node:fs";
const r=await reel({width:320,height:134,at:"askTaxi:12",time:4.83,settle:60});
const d=await r.p.evaluate(()=>{
  const out=[];const root=film.stage.scene.getObjectByName("aircraft");
  const kinds=[];root.traverse(m=>{if(!m.isMesh)return;kinds.push([m.name,m.isBatchedMesh?m._instanceInfo.length:1,m.visible]);
    if(!m.isBatchedMesh||!m.visible)return;
    const g=m.geometry,P=g.attributes.position,N=g.attributes.normal,S=g.attributes.surface,I=g.index;const pos=[],nor=[],sur=[],a=new P.constructor(new Float32Array(3),3);
    const M=m.matrix.clone(),v={x:0,y:0,z:0};
    m._instanceInfo.forEach((info,id)=>{if(!info.active||!info.visible)return;m.getMatrixAt(id,M);const e=M.elements,gi=m._geometryInfo[info.geometryIndex];
      const st=gi.start,n=gi.count;for(let i=st;i<st+n;i++){const k=I.getX(i),x=P.getX(k),y=P.getY(k),z=P.getZ(k),nx=N.getX(k),ny=N.getY(k),nz=N.getZ(k);
        pos.push(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]);
        const X=e[0]*nx+e[4]*ny+e[8]*nz,Y=e[1]*nx+e[5]*ny+e[9]*nz,Z=e[2]*nx+e[6]*ny+e[10]*nz,l=Math.hypot(X,Y,Z)||1;nor.push(X/l,Y/l,Z/l);sur.push(S?Math.round(S.getZ(k)*255):0);}});
    const b64=t=>{let s="";const u=new Uint8Array(t.buffer);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s);};
    let lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];for(let i=0;i<pos.length;i+=3)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],pos[i+j]);hi[j]=Math.max(hi[j],pos[i+j]);}
    out.push({name:m.name,n:pos.length/3,lo,hi,pos:b64(new Float32Array(pos)),nor:b64(new Float32Array(nor)),sur:b64(new Float32Array(sur))});});
  return {out,kinds,keys:Object.keys(film.stage)};});
console.log(d.kinds,d.keys);const list=[];for(const o of d.out){console.log(o.name,o.n/3,o.lo.map(x=>x.toFixed(2)),o.hi.map(x=>x.toFixed(2)));const f=o.name.replace(/\W/g,"-");for(const k of ["pos","nor","sur"])fs.writeFileSync(`film/logo9/${f}.${k}`,Buffer.from(o[k],"base64"));list.push({name:f,n:o.n});}
fs.writeFileSync("film/logo9/aircraft.json",JSON.stringify(list));await r.close();
