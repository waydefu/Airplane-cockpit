// SPDX-License-Identifier: GPL-2.0-only
// The two calculated patterns of the ground, see ground-grain.mjs: stones and cracks. Both repeat without a seam. No three.js, no DOM.
import {APRON_SLAB} from "./environment-logic.mjs";

/** Metres that a pattern covers (tile, cracks) and its side in pixels (stones, lines). In memory with the smaller copies: 0.35 MB each. */
export const GRAIN=Object.freeze({tile:.8,stones:256,cracks:11,lines:512});
/** The most that rough ground sends back as a glare, as a share of the light from the sun or the masts (示意). Without it a flat view towards the masts was all white. */
export const GLARE=Object.freeze({sun:.5,lamp:.14});
/**
 * GLSL: how much of the place p, metres along and beside the runway, is joint between slabs of concrete; w: metres of a pixel. A joint thinner
 * than a pixel becomes a paler line of one pixel, and fades once whole slabs shrink to pixels.
 */
export const JOINTS=/*glsl*/`
float joints(vec2 p,vec2 w){
  const float slab=${APRON_SLAB.toFixed(1)};vec2 e=fract(p/slab)*slab;e=min(e,slab-e);
  e=(1.-smoothstep(vec2(.006,.009),vec2(.013,.018)+w,e))*vec2(.022,.030)/(vec2(.022,.030)+w);return max(e.x,e.y);
}`;
const clamp=x=>x<0?0:x>255?255:Math.round(x);

/** Points, one in each of cells × cells squares, and for a place the distance to the two nearest and which is nearest. */
function scatter(cells,random){
  const x=Float32Array.from({length:cells*cells},random),y=Float32Array.from({length:cells*cells},random),out={first:0,second:0,which:0};
  return (px,py)=>{
    const i=Math.floor(px),j=Math.floor(py);let a=9,b=9,which=0;
    for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){
      const k=((j+v+cells)%cells)*cells+(i+u+cells)%cells,dx=i+u+x[k]-px,dy=j+v+y[k]-py,d=dx*dx+dy*dy;
      if(d<a){b=a;a=d;which=k;}else if(d<b)b=d;
    }
    out.first=Math.sqrt(a);out.second=Math.sqrt(b);out.which=which;return out;
  };
}
/** Four bytes a pixel: slope along x and y around 128, tone around 128, and how deep it lies between the stones (255: deep). */
export function stonePattern(size,random){
  const cells=Math.round(size/5),near=scatter(cells,random),tones=Float32Array.from({length:cells*cells},random),height=new Float32Array(size*size),tone=new Float32Array(size*size),data=new Uint8Array(size*size*4);
  let mean=0;
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const {first,second,which}=near(x/size*cells,y/size*cells),gap=Math.min(1,(second-first)*3.2),own=tones[which];
    height[i]=gap*(.45+.55*own);tone[i]=(own-.5)*.75+(gap-.8)*.55;mean+=tone[i]/(size*size);
  }
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const at=(u,v)=>height[((y+v+size)%size)*size+(x+u+size)%size];
    data[i*4]=clamp(128+(at(1,0)-at(-1,0))*70);data[i*4+1]=clamp(128+(at(0,1)-at(0,-1))*70);
    data[i*4+2]=clamp(128+(tone[i]-mean)*150);data[i*4+3]=clamp(255*(1-height[i]));
  }
  return data;
}
/** One byte a pixel: 255 on a crack. Few, long and crooked. */
export function crackPattern(size,random){
  const cells=4,near=scatter(cells,random),wave=Array.from({length:6},()=>random()*2*Math.PI),keep=Float32Array.from({length:cells*cells},random),data=new Uint8Array(size*size),turn=2*Math.PI/size;
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const bend=(a,b,w)=>Math.sin(a*turn*5+w[0]+1.4*Math.sin(b*turn*3+w[1]))*.10+Math.sin(a*turn*17+b*turn*13+w[2])*.028;
    const px=x/size*cells+bend(y,x,wave),py=y/size*cells+bend(x,y,wave.slice(3)),{first,second,which}=near((px+cells)%cells,(py+cells)%cells);
    data[i]=clamp(255*Math.max(0,1-(second-first)/.022)*(keep[which]>.45?1:0));
  }
  return data;
}
