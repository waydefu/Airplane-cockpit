// SPDX-License-Identifier: GPL-2.0-only
// Turns the public data into even grids: ground without roofs, a clean sea, calm rivers, a level airport, colours
// without water and haze. Everything works on one level of detail at a time, on a raster that covers all its tiles.
import {drop} from "../../src/region-logic.mjs";

export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};

/** A raster: value (c,r) lies at x = west + c·step, y = north − r·step. */
export const raster=(west,north,step,w,h,Kind=Float32Array)=>({west,north,step,w,h,data:new Kind(w*h)});
export function sample(g,x,y){
  const u=clamp((x-g.west)/g.step,0,g.w-1.0001),v=clamp((g.north-y)/g.step,0,g.h-1.0001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*g.w+i,d=g.data;
  return (d[k]*(1-a)+d[k+1]*a)*(1-b)+(d[k+g.w]*(1-a)+d[k+g.w+1]*a)*b;
}
export const nearest=(g,x,y)=>g.data[clamp(Math.round((g.north-y)/g.step),0,g.h-1)*g.w+clamp(Math.round((x-g.west)/g.step),0,g.w-1)];

/** Running mean, minimum or maximum over a square of 2·radius+1 values. */
export function filter(data,w,h,radius,kind){
  if(radius<1)return Float32Array.from(data);
  const pass=(src,lines,count,stride,step)=>{
    const out=new Float32Array(src.length),queue=new Int32Array(count),sign=kind==="max"?-1:1;
    for(let l=0;l<lines;l++){
      const o=l*step;
      if(kind==="mean"){
        let sum=0,n=0;for(let i=0;i<Math.min(radius,count);i++){sum+=src[o+i*stride];n++;}
        for(let i=0;i<count;i++){
          if(i+radius<count){sum+=src[o+(i+radius)*stride];n++;}
          if(i-radius-1>=0){sum-=src[o+(i-radius-1)*stride];n--;}
          out[o+i*stride]=sum/n;
        }
      }else{
        let a=0,b=0;
        for(let i=0;i<count+radius;i++){
          if(i<count){const v=sign*src[o+i*stride];while(b>a&&sign*src[o+queue[b-1]*stride]>=v)b--;queue[b++]=i;}
          if(i>=radius){while(queue[a]<i-2*radius)a++;out[o+(i-radius)*stride]=src[o+queue[a]*stride];}
        }
      }
    }
    return out;
  };
  return pass(pass(data,h,w,1,w),w,h,w,1);
}

/** Fills places without weight from their surroundings, near ones first; layers share one weight (0 or more). */
export function fill(layers,weight,w,h){
  if(w<2||h<2)return;
  const W=w+1>>1,H=h+1>>1,low=layers.map(()=>new Float32Array(W*H)),lw=new Float32Array(W*H);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x,q=(y>>1)*W+(x>>1),f=weight[k];if(f){lw[q]+=f;layers.forEach((l,i)=>{low[i][q]+=l[k]*f;});}}
  let holes=false;
  for(let q=0;q<W*H;q++)if(lw[q]){low.forEach(l=>{l[q]/=lw[q];});lw[q]=Math.min(1,lw[q]);}else holes=true;
  if(holes)fill(low,lw,W,H);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const k=y*w+x,f=weight[k];if(f>=1)continue;
    const u=clamp((x-.5)/2,0,W-1),v=clamp((y-.5)/2,0,H-1),i=u|0,j=v|0,i1=Math.min(W-1,i+1),j1=Math.min(H-1,j+1),a=u-i,b=v-j;
    layers.forEach((l,n)=>{const s=low[n],value=(s[j*W+i]*(1-a)+s[j*W+i1]*a)*(1-b)+(s[j1*W+i]*(1-a)+s[j1*W+i1]*a)*b;l[k]=l[k]*f+value*(1-f);});
  }
}

const WATER=80;
/**
 * 1 where there is open sea: water that is at least `width` metres wide and joined to the edge of the raster.
 * Rivers, lakes and narrow harbours stay out of it, and so do specks in the open sea that the satellite took for land.
 */
export function findSea(cover,projection,{west,north,step,w,h},width=900){
  const water=new Uint8Array(w*h);
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const [lon,lat]=projection.inverse(west+c*step,north-r*step),at=cover.near(lon,lat),v=at?at[0][at[1]]:0;
    water[r*w+c]=v===WATER||v===0?1:0;
  }
  const n=Math.round(width/2/step),core=filter(water,w,h,n,"min"),joined=new Uint8Array(w*h),line=[];
  const add=k=>{if(core[k]&&!joined[k]){joined[k]=1;line.push(k);}};
  for(let c=0;c<w;c++){add(c);add((h-1)*w+c);}for(let r=0;r<h;r++){add(r*w);add(r*w+w-1);}
  while(line.length){const k=line.pop(),c=k%w;if(c)add(k-1);if(c<w-1)add(k+1);if(k>=w)add(k-w);if(k<w*(h-1))add(k+w);}
  const wide=filter(joined,w,h,n+1,"max"),sea=raster(west,north,step,w,h,Uint8Array);
  // Land of less than three pixels (240 m) in the sea is noise more often than an islet.
  const land=water.map((v,k)=>v&&wide[k]?0:1),solid=filter(filter(land,w,h,1,"min"),w,h,2,"max");
  for(let k=0;k<w*h;k++)sea.data[k]=wide[k]&&(water[k]||!solid[k])?1:0;
  return sea;
}

// Classes of the ground in the files; src/land-pack-logic.mjs gives them their names.
const CLASS={10:2,95:2,20:3,30:4,100:4,40:5,50:6,60:7,70:7,90:8};
/** Class (0 sea, 1 river or lake, 2… land) and share of water of every cell of a raster; cells are areas, not points. */
export function readCover(cover,sea,projection,west,north,step,w,h){
  const kind=raster(west,north,step,w,h,Uint8Array),water=raster(west,north,step,w,h),n=Math.max(1,Math.round(step/cover.pixel)),count=new Uint16Array(9);
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    count.fill(0);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=west+(c+(i+.5)/n)*step,y=north-(r+(j+.5)/n)*step,[lon,lat]=projection.inverse(x,y),at=cover.near(lon,lat),v=at?at[0][at[1]]:0;
      // The mask of the sea is coarse; the coast itself comes from the full picture.
      count[v===WATER||v===0?(nearest(sea,x,y)||v===0?0:1):CLASS[v]??4]++;
    }
    const wet=count[0]+count[1];let best=2;for(let k=3;k<9;k++)if(count[k]>count[best])best=k;
    kind.data[r*w+c]=wet*2>=n*n?(count[0]>=count[1]?0:1):best;water.data[r*w+c]=wet/(n*n);
  }
  return {kind,water};
}

/** Mean height of the ground around every corner of the cells, straight from a source; NaN where it knows less than half. */
function readHeights(source,projection,{west,north,step,w,h}){
  const out=new Float32Array(w*h),n=Math.max(1,Math.round(step/source.pixel));
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    let sum=0,found=0;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const z=source.at(...projection.inverse(west+(c+(i+.5)/n-.5)*step,north-(r+(j+.5)/n-.5)*step));if(z===z){sum+=z;found++;}}
    out[r*w+c]=found*2>=n*n?sum/found:NaN;
  }
  return out;
}

/** How far a place lies outside the level box of an airport: 0 within it, 1 where the blend on that side has ended. */
export const outside=({u:[u0,u1],v:[v0,v1],blend},u,v)=>Math.hypot(Math.max((u0-u)/blend.u[0],0,(u-u1)/blend.u[1]),Math.max((v0-v)/blend.v[0],0,(v-v1)/blend.v[1]));

/**
 * Heights above the sea at the corners of the cells. The sea is exactly 0 and land at least 0.5 m, so that the coast
 * is where the mask has it. sources: the chosen one and, if it does not reach everywhere, one that does; they are joined
 * over some hundred metres. A source with `surface` comes from radar and includes roofs, which are taken off in the plain.
 */
export function buildHeights([source,rest],projection,airports,{kind,water},west,north,step,w,h){
  const g=raster(west,north,step,w,h),surface=new Float32Array(w*h).fill(source.surface?1:0);g.data=readHeights(source,projection,g);
  if(rest){
    const other=readHeights(rest,projection,g),radius=Math.max(1,Math.round(200/step));
    // The sea, harbours and river mouths need no data: a shore is not the end of what the source knows.
    const known=g.data.map((z,k)=>z===z||kind.data[k]<=1?1:0),share=filter(filter(known,w,h,radius,"min"),w,h,radius,"mean");
    for(let k=0;k<w*h;k++){const f=g.data[k]===g.data[k]?share[k]:0;g.data[k]=f?other[k]+(g.data[k]-other[k])*f:other[k];surface[k]=rest.surface?1-f:0;}
  }
  const built=filter(kind.data.map(v=>v===6||v===1?1:0),w,h,Math.round(60/step),"mean");
  const d=g.data,reach=Math.min(12,Math.max(1,Math.round(200/step))),low=filter(filter(d,w,h,reach,"min"),w,h,reach,"mean");
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const k=r*w+c,x=west+c*step,y=north-r*step,raw=d[k],ground=Math.max(.5,low[k]),plain=1-smooth(16,30,low[k]);let z=raw;
    // What stands out by more than a house is a hill, or in the middle of the town by more than a tower.
    const tower=16+60*built[k];z+=(ground-z)*surface[k]*plain*(1-smooth(tower,tower*2,raw-low[k]));
    // Rivers lie in the lowest ground around them; in the mountains the radar already saw their surface.
    const wet=clamp(sample(water,x-step/2,y+step/2)*2-.5);z+=(Math.min(z,ground-.5)-z)*wet*plain;
    z=Math.max(.5,z);
    for(const a of airports){
      const [u,v]=a.place.fromRegion(x,y),f=a.flat,away=outside(f,u,v);
      if(away<1){const level=a.elevations[0]+(a.elevations[1]-a.elevations[0])*clamp(u/a.place.length);z=level+(z-level)*smooth(0,1,away);}
      // What a mesh shows there, the embankment of a motorway, must not stick out of the ground a second time.
      if(a.highest)z=Math.max(.5,Math.min(z,a.highest(u,v)));
    }
    // The four cells around a corner: only where all are sea does the ground lie at sea level.
    const cells=[[0,0],[-1,0],[0,-1],[-1,-1]].map(([i,j])=>kind.data[clamp(r+j,0,h-1)*w+clamp(c+i,0,w-1)]);
    d[k]=cells.filter(v=>v===0).length>=2?0:z;
  }
  return g;
}

/**
 * Water lies flat: every corner amid rivers and lakes takes a height from the lowest quarter of the water within two
 * cells, because a wide cell at the shore holds some of the slope above it. Not the lowest: that may lie below a dam.
 * lakes: reservoirs {west, south, east, north, level, reach}, whose water is uneven in the sources. Their
 * water within `reach` metres of the level gets exactly that level, and no shore next to it lies lower.
 * At last no water climbs by more than STEEP from corner to corner: what does is a wide cell in a narrow valley. It is
 * always the upper water that comes down, never a reservoir.
 */
const STEEP=.1;
export function levelWater({data:d,west,north,step,w,h},{data:kind},lakes=[]){
  const cells=[[0,0],[-1,0],[0,-1],[-1,-1]],wet=new Uint8Array(w*h),fixed=new Uint8Array(w*h),old=d.slice();
  for(let r=1;r<h;r++)for(let c=1;c<w;c++){const k=r*w+c;wet[k]=d[k]&&cells.filter(([i,j])=>kind[k+j*w+i]<=1).length>=3?1:0;}
  for(let r=2;r<h-2;r++)for(let c=2;c<w-2;c++){
    const k=r*w+c;if(!wet[k])continue;
    const all=[];for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(wet[k+j*w+i])all.push(old[k+j*w+i]);
    if(all.length>4)d[k]=all.sort((a,b)=>a-b)[all.length>>2];
  }
  for(const lake of lakes){
    const c0=Math.max(1,Math.ceil((lake.west-west)/step)),c1=Math.min(w-2,Math.floor((lake.east-west)/step)),r0=Math.max(1,Math.ceil((north-lake.north)/step)),r1=Math.min(h-2,Math.floor((north-lake.south)/step)),flat=[];
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){const k=r*w+c;if(wet[k]&&Math.abs(d[k]-lake.level)<=lake.reach)flat.push(k);}
    for(const k of flat)for(let j=-w;j<=w;j+=w)for(let i=-1;i<=1;i++)if(!wet[k+j+i]&&d[k+j+i]>lake.level-lake.reach)d[k+j+i]=Math.max(d[k+j+i],lake.level);
    for(const k of flat){d[k]=lake.level;fixed[k]=1;}
  }
  const line=[],around=[1,-1,w,-w,w+1,w-1,1-w,-1-w].map((move,n)=>[move,STEEP*step*(n<4?1:Math.SQRT2)]);
  for(let k=0;k<w*h;k++)if(wet[k])line.push(k);
  while(line.length){
    const k=line.pop();
    for(const [move,rise] of around){const j=k+move;if(wet[j]&&!fixed[j]&&d[j]>d[k]+rise+1e-3){d[j]=d[k]+rise;line.push(j);}}
  }
}

/**
 * Moves every height of the land towards the mean of its surroundings, by at most `limit` metres: takes the finest
 * roughness of the survey away, which takes a tenth of the bytes of the heights and is hard to see, and leaves the ridges.
 */
export function soften({data:d,w,h},limit){
  const old=d.slice();
  for(let r=1;r<h-1;r++)for(let c=1;c<w-1;c++){
    const k=r*w+c;if(!old[k])continue;
    let sum=0,n=0;for(let j=-w;j<=w;j+=w)for(let i=-1;i<=1;i++)if(old[k+j+i]){sum+=old[k+j+i];n++;}
    d[k]=old[k]+clamp(sum/n-old[k],-limit,limit);
  }
}

/**
 * Takes the relief out of the colours; the page puts its own light on the slopes. The pictures were corrected for the
 * sun by their makers, but too much: slopes away from the morning sun are too bright here, and bluish. Forest is much the
 * same everywhere, so it shows how each colour follows the slope: a straight line through the three parts of the
 * direction of the ground, found by least squares, says by how much to divide.
 */
function flatten(layers,ground,kind,west,north,step,w,h){
  const s=ground.step,e=new Float32Array(w*h),n=new Float32Array(w*h),up=k=>Math.sqrt(Math.max(0,1-e[k]*e[k]-n[k]*n[k])),forest=[];
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const x=west+(c+.5)*step,y=north-(r+.5)*step,a=(sample(ground,x-s/2,y)-sample(ground,x+s/2,y))/s,b=(sample(ground,x,y-s/2)-sample(ground,x,y+s/2))/s,k=r*w+c,l=1/Math.hypot(a,b,1);
    e[k]=a*l;n[k]=b*l;
    if(nearest(kind,x-kind.step/2,y+kind.step/2)===2&&layers[1][k]<.12)forest.push(k);
  }
  if(forest.length<1000)return null;
  return layers.map(layer=>{
    const sum=Array.from({length:4},()=>new Float64Array(5));
    for(const k of forest){const row=[1,e[k],n[k],up(k),layer[k]];for(let i=0;i<4;i++)for(let j=0;j<5;j++)sum[i][j]+=row[i]*row[j];}
    for(let i=0;i<4;i++)sum[i][i]+=1e-6*forest.length;
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(j!==i){const f=sum[j][i]/sum[i][i];for(let q=i;q<5;q++)sum[j][q]-=f*sum[i][q];}
    const [b,fe,fn,fu]=sum.map((row,i)=>row[4]/row[i]),level=b+fu;
    for(let k=0;k<w*h;k++)layer[k]/=clamp((b+fe*e[k]+fn*n[k]+fu*up(k))/level,.6,1.6);
    return [fe/level,fn/level];
  });
}

/** How bright the stored colours are: a pixel of 1 (linear) is a ground reflectance of 1/COLOUR_GAIN. */
export const COLOUR_GAIN=2.8;
/** What the air between ground and satellite adds to red, green and blue; our own estimate from the darkest forest. */
const VEIL=[.004,.006,.012];
/** Colours of both years: of each place the clearer one, water filled from the shore, as reflectance × gain, linear. */
export function buildColour(years,{kind,water},ground,projection,west,north,step,w,h){
  const n=w*h,pictures=years.map(()=>[0,1,2].map(()=>new Float32Array(n))),empty=years.map(()=>new Uint8Array(n)),out=[0,0,0,0],weight=new Float32Array(n);
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const place=projection.inverse(west+(c+.5)*step,north-(r+.5)*step);
    years.forEach((y,i)=>{if(y.smooth(...place,out))for(let s=0;s<3;s++)pictures[i][s][r*w+c]=out[s]/1e4;else empty[i][r*w+c]=1;});
  }
  // Haze and thin cloud are blue: compare the blue of the years over about 150 m.
  const radius=Math.max(1,Math.round(75/step)),blue=pictures.map((p,i)=>filter(p[2].map((v,k)=>empty[i][k]?1:v),w,h,radius,"mean")),mixed=pictures[0];
  for(let k=0;k<n;k++){
    const a=empty[0][k]?0:empty[1][k]?1:1/(1+Math.exp((blue[0][k]-blue[1][k])/.004));
    for(let s=0;s<3;s++)mixed[s][k]=mixed[s][k]*a+pictures[1][s][k]*(1-a);
    const x=west+(k%w+.5)*step,y=north-(Math.floor(k/w)+.5)*step,wet=sample(water,x-water.step/2,y+water.step/2),type=nearest(kind,x-kind.step/2,y+kind.step/2);
    // Forest is dark: a bright blue there is what is left of a cloud.
    const cloud=type===2?smooth(.07,.1,mixed[2][k]):0;
    weight[k]=empty[0][k]&&empty[1][k]?0:(1-smooth(.02,.3,wet))*(1-cloud);if(weight[k]<.02)weight[k]=0;
  }
  fill(mixed,weight,w,h);
  const relief=flatten(mixed,ground,kind,west,north,step,w,h);
  if(relief)console.log("   relief taken out of red, green, blue (east/north): "+relief.map(f=>f.map(v=>v.toFixed(2)).join("/")).join("  "));
  mixed.forEach((layer,i)=>{for(let k=0;k<n;k++)layer[k]=Math.max(.004,layer[k]-VEIL[i])*COLOUR_GAIN;});
  return mixed;
}

/**
 * Cells that can be seen from any of the places [x,y,height above the sea], with a tenth of a degree to spare.
 * heights: a raster around all of them. Within `near` metres everything counts as seen.
 */
export function findSeen(heights,places,far,near=6000){
  const seen=raster(heights.west,heights.north,heights.step,heights.w,heights.h,Uint8Array),spare=.1*Math.PI/180;
  for(const [x,y,height] of places)for(let q=0;q<7200;q++){
    const a=q*Math.PI/3600,s=Math.sin(a),c=Math.cos(a);let top=-9;
    for(let t=heights.step;t<far;t+=Math.max(heights.step*.7,t*.0008)){
      const px=x+s*t,py=y+c*t,col=Math.round((px-seen.west)/seen.step),row=Math.round((seen.north-py)/seen.step);if(col<0||row<0||col>=seen.w||row>=seen.h)break;
      const slope=(sample(heights,px,py)-height-drop(t))/t;if(slope>top)top=slope;
      if(slope>=top-spare||t<near)seen.data[row*seen.w+col]=1;
    }
  }
  return seen;
}
