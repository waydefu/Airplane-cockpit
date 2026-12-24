// SPDX-License-Identifier: GPL-2.0-only
// Water on the windscreen: how large drops are, and the picture of the ones that lie still. Pure rules, no three.js; rain.mjs draws it.
//
// A rain drop spreads on glass. With a contact angle of 50 degrees the cap of the same volume is 1.75 times as wide as the drop
// was in the air: 0.3 to 2 mm of rain become 0.5 to 3.5 mm, and neighbours that touch become more. From about 5 mm on the weight
// wins over what holds a drop to a pane that leans as ours do, and it runs. The angles are 示意: see docs/REFERENCES.zh-TW.md.
export const RAD=Math.PI/180;
/** Width of a drop on the glass by its width in the air, for a contact angle in degrees: a cap of the same volume. */
export function spread(angle){const c=Math.cos(angle*RAD),s=Math.sin(angle*RAD);return 2*(s**3/(2*(2-3*c+c**3)))**(1/3);}
/**
 * Millimetres: the widest drop that stays on a pane that leans `lean` degrees from level. Its weight against the surface
 * tension along its rim, whose front stands steeper (`front`) than its back (`back`).
 */
export function widestStill(lean,{front=60,back=40,angle=50}={}){
  const TENSION=.0728,WEIGHT=9810,SHAPE=48/Math.PI**3,c=Math.cos(angle*RAD),s=Math.sin(angle*RAD),volume=Math.PI*(2-3*c+c**3)/(3*s**3); // N/m, N/m³; volume for a radius of 1
  return 2000*Math.sqrt(SHAPE*TENSION*(Math.cos(back*RAD)-Math.cos(front*RAD))/(WEIGHT*volume*Math.sin(lean*RAD)));
}

/** Metres: side of the picture of the lying drops, which repeats. Its points: SIZE by SIZE, half a millimetre each. */
export const TILE=.25,SIZE=512;
/** Widths in mm: share of the drops, from, to. Many small ones and few large ones, as in rain. */
export const WIDTHS=Object.freeze([[.38,.7,1.5],[.34,1.5,2.7],[.21,2.7,4],[.07,4,5]].map(Object.freeze));
export const COUNT=2600;
/** A running drop: half its width in metres, least and most. The thread it leaves is thinner, falls to beads and is gone after a hand's breadth. */
export const RUNNER=Object.freeze({least:.0017,most:.0026,thread:.0007,bead:.0009,longest:.12});
/** m/s: at the first the wind begins to take the drops off the glass, at the second none is left. 20 and 75 kt, 示意. */
export const BLOWN=Object.freeze([10.3,38.6]);

/** The drops of the picture, the largest first: {x, y, width, id, turn}, metres; none touches another or the edge of the picture. */
export function lyingDrops(random){
  const widths=[];
  for(const [share,from,to] of WIDTHS)for(let i=Math.round(share*COUNT);i>0;i--)widths.push((from+(to-from)*random())/1000);
  widths.sort((a,b)=>b-a);
  const cells=40,grid=Array.from({length:cells*cells},()=>[]),drops=[];
  for(const width of widths)for(let tries=0;tries<8;tries++){
    const edge=width*.6+.0005,x=edge+random()*(TILE-2*edge),y=edge+random()*(TILE-2*edge),gx=x/TILE*cells|0,gy=y/TILE*cells|0;let free=true;
    for(let j=Math.max(0,gy-1);j<=Math.min(cells-1,gy+1);j++)for(let i=Math.max(0,gx-1);i<=Math.min(cells-1,gx+1);i++)
      for(const d of grid[j*cells+i])if(Math.hypot(d.x-x,d.y-y)<(d.width+width)*.56+.0004)free=false;
    if(!free)continue;
    const drop={x,y,width,id:random(),turn:random()*6.283};grid[gy*cells+gx].push(drop);drops.push(drop);break;
  }
  return drops;
}
/** Four bytes a point: the way from the middle of the nearest drop, across and up, 1 at its rim; a number of its own; how much of the point is water. */
export function dropPicture(random){
  const out=new Uint8Array(SIZE*SIZE*4),near=new Float32Array(SIZE*SIZE).fill(1e9),step=TILE/SIZE,AROUND=3;
  for(let i=0;i<out.length;i+=4)out[i]=out[i+1]=128;
  for(const {x,y,width,id,turn} of lyingDrops(random)){
    const r=width/2/step,cx=x/step,cy=y/step,w=Math.ceil(r*1.15+AROUND),odd=Math.min(1,width/.004)*.13; // large ones are less round
    for(let j=Math.max(0,Math.floor(cy)-w);j<=Math.min(SIZE-1,cy+w);j++)for(let i=Math.max(0,Math.floor(cx)-w);i<=Math.min(SIZE-1,cx+w);i++){
      const dx=i+.5-cx,dy=j+.5-cy,a=Math.atan2(dy,dx),rim=r*(1+odd*(Math.sin(2*a+turn)+.6*Math.sin(3*a+turn*2.7))),l=Math.hypot(dx,dy),k=j*SIZE+i,o=k*4;
      if(l-rim>=near[k])continue;
      near[k]=l-rim;const f=1/Math.max(l,rim);
      out[o]=128+dx*f*126;out[o+1]=128+dy*f*126;out[o+2]=id*255;out[o+3]=Math.max(0,Math.min(1,rim-l+.5))*Math.min(1,2*r)*255;
    }
  }
  return out;
}
