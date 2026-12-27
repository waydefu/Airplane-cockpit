// SPDX-License-Identifier: GPL-2.0-only
// The shapes that carry the pictures made for the eye on the stand: the ground as a disc of rings and sectors on the true plane, and
// strips around the horizon. environment.mjs gives them their pictures.
import * as THREE from "three";
import {PANO,RAD,STAND,groundRings,panoRel,sectorAngles} from "./environment-logic.mjs";

const FRONT=128,REAR=32,RINGS=96; // sectors before and behind the wing, rings
/** Sectors of the ground, and triangles of one of them. */
export const SECTORS=FRONT+REAR,SECTOR=2*(RINGS+1);

/** A shape with places for a picture. */
export function pictured(position,uv,index){
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  if(index)g.setIndex(index);g.computeBoundingSphere();return g;
}
/** The ground: its picture is laid out as seen from the stand, but it lies on the true plane. */
export function groundDisc(){
  const angles=sectorAngles(FRONT,REAR),rings=groundRings(RINGS),n=SECTORS+1,p=[],t=[],index=[];
  const across=s=>s<=FRONT?s/FRONT*PANO.frontShare:PANO.frontShare+(s-FRONT)/REAR*(1-PANO.frontShare);
  for(let j=0;j<=RINGS+1;j++)for(let i=0;i<n;i++){ // the last ring closes the centre
    const a=angles[i]*RAD,r=j>RINGS?0:rings[j];p.push(-Math.cos(a)*r,STAND.groundY,-Math.sin(a)*r);t.push(across(i),Math.min(1,j/RINGS));
  }
  // Sector by sector: one draw can leave out those behind the eye.
  for(let i=0;i<SECTORS;i++)for(let j=0;j<=RINGS;j++){const k=j*n+i;index.push(k,k+1,k+n+1,k,k+n+1,k+n);}
  return pictured(p,t,index);
}
/** A piece of the horizon, from one column of the picture to another, in n parts. */
export function horizonStrip(from,to,n){
  const p=[],t=[],index=[],r=900,rows=10;
  for(let i=0;i<=n;i++){
    const u=from+(to-from)*i/n,a=panoRel(u>=1?0:u)*RAD; // the last column must land exactly on the first
    for(let j=0;j<=rows;j++){
      const v=j/rows,el=(PANO.elMax-(PANO.elMax-PANO.elMin)*v)*RAD;p.push(-Math.cos(a)*r,STAND.groundY+STAND.eyeHeight+Math.tan(el)*r,-Math.sin(a)*r);t.push(u,v);
      if(i<n&&j<rows){const k=i*(rows+1)+j;index.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);}
    }
  }
  return pictured(p,t,index);
}
