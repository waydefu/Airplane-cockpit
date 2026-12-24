// SPDX-License-Identifier: GPL-2.0-only
// The flight deck windows from outside, as numbers: outline and plane of the six panes, the shapes that can be made out
// behind them, and what is lit in there. No three.js, no DOM. cockpit-glass.mjs draws with it.
import {hasAc} from "./electrical-logic.mjs";
import {effectiveLighting} from "./lighting-logic.mjs";

/** Panes on one side, from the nose aft: windshield, sliding pane, fixed pane; the other side is the same, mirrored. */
export const PANES=3;
/** Most corners that a pane of the model has, once those closer together than SAME are taken as one. */
export const CORNERS=9;
const SAME=.012;

/**
 * What can be made out behind the glass, in cockpit metres (+x aft, +y up, +z left), measured on the model of the flight
 * deck (cockpit.opt.glb). planes: [normal, distance] of floor, rear wall and ceiling; the panes close the rest.
 * shield: the top of the glareshield, y=from+rise*x as far aft as x=end. panel: x of the displays below it.
 * middle: half the width of the overhead panel and of the door in the rear wall; door: its upper edge.
 * screens: middle and half the side, y and z. seats: of the left seat, headrest and back, each [middle, half the size].
 */
export const INSIDE=Object.freeze({
  planes:[[[0,-1,0],.48],[[1,0,0],1.25],[[-.376,.927,0],.90]],
  shield:{from:.605,rise:.235,end:-.36},panel:-.55,middle:.30,door:.93,
  screens:{y:.22,z:[.555,.355,-.015],half:.078},
  seats:[[[.585,.585,.535],[.09,.125,.185]],[[.61,.16,.535],[.085,.31,.225]]]
});

const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);};
/**
 * The panes of the left side from the triangles of the glass: corners is a list of [x,y,z], three for each triangle.
 * Returns PANES times {normal, distance, middle, edges}: a point p of the plane has dot(normal,p)=distance, and lies
 * dot(edge,p)+edge[3] inside each of the CORNERS edges. Throws when the glass is not what it should be.
 */
export function panesOf(corners){
  const groups=[];
  for(let i=0;i<corners.length;i+=3){
    const t=corners.slice(i,i+3);if(t[0][2]+t[1][2]+t[2][2]<0)continue;
    // Triangles that share a corner belong to one pane; one triangle may join two groups that had none in common so far.
    const touching=groups.filter(g=>g.points.some(p=>t.some(q=>Math.hypot(...sub(p,q))<1e-3))),all={sum:cross(sub(t[1],t[0]),sub(t[2],t[0])),points:t};
    for(const g of touching){all.sum=all.sum.map((x,k)=>x+g.sum[k]);all.points.push(...g.points);groups.splice(groups.indexOf(g),1);}
    groups.push(all);
  }
  if(groups.length!==PANES)throw new Error("The flight deck has "+groups.length+" panes on one side");
  const panes=groups.map(({sum,points})=>{
    const own=[];for(const p of points)if(!own.some(q=>Math.hypot(...sub(p,q))<SAME))own.push(p);
    if(own.length>CORNERS)throw new Error("A pane has "+own.length+" corners");
    const normal=unit(sum),middle=[0,1,2].map(k=>own.reduce((s,p)=>s+p[k],0)/own.length),right=unit(cross([0,1,0],normal)),up=cross(normal,right);
    const angle=p=>Math.atan2(dot(sub(p,middle),up),dot(sub(p,middle),right));own.sort((a,b)=>angle(a)-angle(b));
    const edges=own.map((p,i)=>{const e=unit(cross(normal,sub(own[(i+1)%own.length],p)));return [...e,-dot(e,p)];});
    while(edges.length<CORNERS)edges.push(edges.at(-1)); // every pane has as many, so that the shader need not count
    return {normal,distance:dot(normal,middle),middle,edges};
  });
  return panes.sort((a,b)=>a.middle[0]-b.middle[0]);
}

/** Light on the flight deck that can be seen from outside, 0 to 1, from what has power and is switched on. */
export function deckLights(state,out={}){
  const {dome,flood}=effectiveLighting(state);
  out.dome=dome;out.flood=flood;out.screens=hasAc(state)?1:0;return out;
}
