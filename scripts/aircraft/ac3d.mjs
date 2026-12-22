// SPDX-License-Identifier: GPL-2.0-only
// Reads AC3D models (the format of the FlightGear source) into plain triangles with smooth normals.
import fs from "node:fs";
import {ORIGIN} from "../../src/aircraft-parts.mjs";

/** Upstream frame (x aft, y up, z left, origin near the centre of the airframe) to cockpit world metres. */
export const toWorld=(x,y,z)=>[x+ORIGIN[0],y+ORIGIN[1],z+ORIGIN[2]];

const numbers=text=>text.trim().split(/\s+/).map(Number);

/**
 * Objects of an AC3D file: {name, texture, crease, verts:[[x,y,z]], faces:[{colour, smooth, refs:[[vertex,u,v]]}]}.
 * colour is [r,g,b] from 0 to 1 and carries the name of the upstream material as colour.material.
 */
export function readAc3d(file){
  const lines=fs.readFileSync(file,"latin1").split(/\r?\n/),objects=[],colours=[];
  let i=0,object=null,offset=[0,0,0];
  while(i<lines.length){
    const line=lines[i++];
    if(line.startsWith("MATERIAL"))colours.push(Object.assign(numbers(line.split(" rgb ")[1].split("amb")[0]),{material:line.split('"')[1]}));
    else if(line.startsWith("OBJECT")){object={name:"",texture:"",crease:40,verts:[],faces:[]};offset=[0,0,0];objects.push(object);}
    else if(line.startsWith("name "))object.name=line.slice(5).replace(/"/g,"");
    else if(line.startsWith("texture "))object.texture=line.slice(8).replace(/"/g,"");
    else if(line.startsWith("crease "))object.crease=+line.slice(7);
    else if(line.startsWith("loc "))offset=numbers(line.slice(4));
    else if(line.startsWith("numvert ")){
      for(let k=+line.split(" ")[1];k>0;k--){const v=numbers(lines[i++]);object.verts.push(toWorld(v[0]+offset[0],v[1]+offset[1],v[2]+offset[2]));}
    }else if(line.startsWith("SURF")){
      const flags=parseInt(line.slice(5));let colour=0;
      while(!lines[i].startsWith("refs")){if(lines[i].startsWith("mat"))colour=+lines[i].split(" ")[1];i++;}
      const refs=[];
      for(let k=+lines[i++].split(" ")[1];k>0;k--)refs.push(numbers(lines[i++]));
      // The low four bits tell polygons (0) from lines; 16 marks smooth shading.
      if((flags&15)===0&&refs.length>2)object.faces.push({colour:colours[colour],smooth:!!(flags&16),refs});
    }
  }
  return objects.filter(o=>o.faces.length);
}

/** Area-weighted normal (Newell), also right for concave polygons. */
function faceNormal(points){
  const n=[0,0,0];
  points.forEach((a,k)=>{const b=points[(k+1)%points.length];
    n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1]);});
  return n;
}
const length=v=>Math.hypot(v[0],v[1],v[2]);

/**
 * Triangles of several objects that share one skin. Corners at the same place are smoothed together when their faces
 * meet at less than the crease angle, across object borders too, so a closed door shows no change of shading.
 * Returns [{object, colour, corners:[{p,n,uv}]}].
 */
export function triangulate(objects,Earcut){
  const at=new Map(),key=p=>Math.round(p[0]*2000)+","+Math.round(p[1]*2000)+","+Math.round(p[2]*2000),faces=[];
  for(const object of objects)for(const face of object.faces){
    const points=face.refs.map(r=>object.verts[r[0]]),normal=faceNormal(points),size=length(normal);
    if(size<1e-10)continue;
    const f={object,face,points,unit:normal.map(x=>x/size),normal};faces.push(f);
    if(face.smooth)for(const p of points){const k=key(p);if(!at.has(k))at.set(k,[]);at.get(k).push(f);}
  }
  const triangles=[];
  for(const {object,face,points,unit,normal} of faces){
    const limit=Math.cos(object.crease*Math.PI/180);
    const corners=points.map((p,k)=>{
      let n=normal;
      if(face.smooth){
        n=[0,0,0];
        for(const other of at.get(key(p)))if(unit[0]*other.unit[0]+unit[1]*other.unit[1]+unit[2]*other.unit[2]>limit)for(let c=0;c<3;c++)n[c]+=other.normal[c];
        if(length(n)<1e-10)n=normal;
      }
      const size=length(n);
      return {p,n:n.map(x=>x/size),uv:[face.refs[k][1],1-face.refs[k][2]]};
    });
    // Concave polygons need real triangulation, seen along the normal.
    const drop=[0,1,2].reduce((a,c)=>Math.abs(unit[c])>Math.abs(unit[a])?c:a,0),a=(drop+1)%3,b=(drop+2)%3;
    const index=points.length===3?[0,1,2]:Earcut.triangulate(points.flatMap(p=>[p[a],p[b]]),null,2);
    for(let k=0;k<index.length;k+=3){
      const t=[corners[index[k]],corners[index[k+1]],corners[index[k+2]]];
      const n=faceNormal(t.map(c=>c.p));
      if(length(n)<1e-10)continue;
      if(n[0]*unit[0]+n[1]*unit[1]+n[2]*unit[2]<0)t.reverse();
      triangles.push({object:object.name,texture:object.texture,colour:face.colour,corners:t});
    }
  }
  return triangles;
}
