// SPDX-License-Identifier: GPL-2.0-only
// The shapes the sky is drawn on: a triangle over the whole picture, a round sheet for the layer of clouds seen from above, the stars.
import * as THREE from "three";

/** One triangle that covers the whole picture, for EVERYWHERE in sky-shaders.mjs. */
export function everywhere(){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));return g;}
/** A round sheet around the eye whose rings grow with the distance, seen from above only. */
export function sheet(from=.02,to=420,rings=46,sides=64){
  const p=[],index=[];
  for(let j=0;j<=rings;j++)for(let i=0;i<=sides;i++){
    const r=(j?from*(to/from)**((j-1)/(rings-1)):0)*1000,a=i/sides*2*Math.PI,k=j*(sides+1)+i;p.push(Math.cos(a)*r,0,-Math.sin(a)*r);
    if(j<rings&&i<sides)index.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setIndex(index);return g;
}
/** Directions and sizes of the stars: always the same, not those of the real sky. */
export function starField(n=700){
  const p=[],s=[],g=new THREE.BufferGeometry();let q=1;const r=()=>(q=q*16807%2147483647)/2147483647;
  for(let i=0;i<n;i++){const y=.05+.92*r(),a=r()*6.2832,h=Math.sqrt(1-y*y);p.push(Math.cos(a)*h,y,Math.sin(a)*h);s.push(r()**3.2);}
  g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("size",new THREE.Float32BufferAttribute(s,1));return g;
}
