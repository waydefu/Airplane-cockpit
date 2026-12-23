// SPDX-License-Identifier: GPL-2.0-only
// Patterns for what is smaller than a pixel of the satellite: crowns of trees, blocks of houses with their streets, grass,
// and the lamps at night. Made up (示意), the same everywhere; only which pattern lies where comes from the land classes.
// Pure rules: every pattern repeats without a seam after PERIOD metres, which fits a whole number of times into every tile.

export const PERIOD=640,SIZE=512;
const METRES=PERIOD/SIZE;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function chance(seed){let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,n)=>((x%n)+n)%n;

/** Smooth random hills, 0 to 1, that repeat after SIZE pixels. */
function hills(cells,seed){
  const next=chance(seed),v=Float32Array.from({length:cells*cells},next),at=(x,y)=>v[wrap(y,cells)*cells+wrap(x,cells)];
  return (x,y)=>{
    const p=x/SIZE*cells,q=y/SIZE*cells,i=Math.floor(p),j=Math.floor(q),a=smooth(0,1,p-i),b=smooth(0,1,q-j);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
}
/** Draws a filled rectangle, across the seam if need be. put(k,u,v): u and v from 0 to 1 inside it. */
function box(x0,y0,x1,y1,put){
  for(let y=Math.round(y0);y<Math.round(y1);y++)for(let x=Math.round(x0);x<Math.round(x1);x++)put(wrap(y,SIZE)*SIZE+wrap(x,SIZE));
}

/**
 * {relief, lamps}, both SIZE × SIZE, four bytes a pixel.
 * relief: height of the crowns (0–255 is 0–16 m), height of the houses (0–255 is 0–40 m), brightness of roofs and streets,
 * brightness of grass and soil (both: 128 is the mean). lamps: colour of the light, sparse.
 */
export function createDetail(){
  const relief=new Uint8Array(SIZE*SIZE*4),lamps=new Uint8Array(SIZE*SIZE*4),next=chance(20260);
  // Trees: round crowns of different sizes that touch each other, in taller and lower groups.
  const crowns=new Float32Array(SIZE*SIZE),groups=hills(12,5),groups2=hills(34,6);
  for(let i=0;i<9000;i++){
    const x=next()*SIZE,y=next()*SIZE,radius=(2.4+3.6*next()**1.5)/METRES,top=.42+.36*groups(x,y)+.22*next(),m=Math.ceil(radius);
    for(let q=-m;q<=m;q++)for(let p=-m;p<=m;p++){
      const px=Math.floor(x)+p,py=Math.floor(y)+q,d=Math.hypot(px+.5-x,py+.5-y)/radius;if(d>=1)continue;
      const k=wrap(py,SIZE)*SIZE+wrap(px,SIZE);crowns[k]=Math.max(crowns[k],top*Math.sqrt(1-d*d*.85));
    }
  }
  // Houses: blocks between streets; rows of narrow houses with a lane behind, now and then a tall one or a yard with trees.
  const houses=new Float32Array(SIZE*SIZE),tone=new Float32Array(SIZE*SIZE).fill(.52),lit=[];
  const cuts=(widths,road)=>{const list=[];let at=0,i=0;while(at<PERIOD-1){const width=Math.min(widths[i++%widths.length],PERIOD-at);list.push([at+road(i),at+width]);at+=width;}return list;};
  const columns=cuts([92,78,104,70,96,88,112],i=>i%3===1?18:8),rows=cuts([56,48,62,50,58,46],i=>i%4===1?16:7);
  for(const [x0,x1] of columns)for(const [y0,y1] of rows){
    const yard=next()<.10,lane=(y0+y1)/2;
    if(yard){box(x0/METRES,y0/METRES,x1/METRES,y1/METRES,k=>{tone[k]=.7;houses[k]=crowns[k]*.2;});continue;}
    for(const [from,to] of [[y0+1.5,lane-2],[lane+2,y1-1.5]])for(let x=x0+1.5;x<x1-6;){
      const tall=next()<.16,width=Math.min(tall?16+12*next():7+9*next(),x1-1.5-x),height=tall?.55+.45*next():.24+.2*next(),bright=next();
      const roof=bright<.2?.4+.2*next():bright<.72?.8+.5*next():1.5+.8*next(),end=to-(next()<.25?4*next():0);
      box(x/METRES,from/METRES,(x+width)/METRES,end/METRES,k=>{houses[k]=height;tone[k]=roof;});
      // Sheds, tanks and stair heads on the roof.
      if(next()<.7){const shed=next()<.5?.6:1.35,a=x+width*(.1+.5*next()),b=from+(end-from)*(.1+.5*next());box(a/METRES,b/METRES,(a+3+4*next())/METRES,(b+3+3*next())/METRES,k=>{houses[k]=height+.08;tone[k]=roof*shed;});}
      for(let i=next()<.6?2:1;i>0;i--)lit.push([x+width*next(),next()<.5?from-1:end+1,.35+.4*next(),0]);
      x+=width+(next()<.15?3:.0);
    }
  }
  columns.forEach(([x0],i)=>{for(let y=0;y<PERIOD;y+=i%3===0?26:34)lit.push([x0-4,y,i%3===0?1:.6,1]);});
  rows.forEach(([y0],i)=>{for(let x=0;x<PERIOD;x+=i%4===0?26:34)lit.push([x,y0-3.5,i%4===0?1:.6,1]);});
  const between=(from,x,y)=>{
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,at=(p,q)=>from[wrap(q,SIZE)*SIZE+wrap(p,SIZE)];
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
  const fine=chance(77),soil=hills(20,8),soil2=hills(70,9);
  let mean=0;for(const t of tone)mean+=t/tone.length;
  // Streets are not ruled lines: bend the whole pattern a little, lamps and all.
  const bendX=hills(5,31),bendY=hills(6,32),bent=(x,y)=>[(bendX(x,y)-.5)*46/METRES,(bendY(x,y)-.5)*46/METRES];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const k=y*SIZE+x,[bx,by]=bent(x,y),grain=.55*soil(x,y)+.3*soil2(x,y)+.15*fine();
    relief[4*k]=255*clamp(crowns[k]*(.8+.4*groups2(x,y)));relief[4*k+1]=255*clamp(between(houses,x+bx,y+by));
    relief[4*k+2]=clamp(Math.round(128*between(tone,x+bx,y+by)/mean),0,255);relief[4*k+3]=clamp(Math.round(128+(grain-.5)*190),0,255);
  }
  for(const [x,y,strength,street] of lit){
    const colour=street?[255,176,92]:next()<.35?[214,232,255]:[255,214,150],[bx,by]=bent(x/METRES,y/METRES),cx=x/METRES-bx,cy=y/METRES-by;
    for(let q=-2;q<=2;q++)for(let p=-2;p<=2;p++){
      const k=4*(wrap(Math.floor(cy)+q,SIZE)*SIZE+wrap(Math.floor(cx)+p,SIZE)),near=strength*Math.exp(-(p*p+q*q)*(street?.55:1.1));
      for(let c=0;c<3;c++)lamps[k+c]=Math.min(255,lamps[k+c]+colour[c]*near);
    }
  }
  for(let k=3;k<lamps.length;k+=4)lamps[k]=255;
  return {relief,lamps};
}
