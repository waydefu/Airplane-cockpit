// SPDX-License-Identifier: GPL-2.0-only
// Lays the aircraft skin out again: every connected piece of the upstream texture layout becomes a chart, gets a size
// that fits its importance, and is packed into a few square sheets. Upstream needs a 4096 sheet and three more.
const subtract=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const areaOf=t=>Math.hypot(...cross(subtract(t.corners[1].p,t.corners[0].p),subtract(t.corners[2].p,t.corners[0].p)))/2;
const uvArea=t=>{const [a,b,c]=t.corners.map(k=>k.uv);return Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;};

/** Cuts triangles at a plane across an axis (0 is x), so that a chart gets shorter: it then fits on a sheet, or leaves less of its square empty. */
export function cutAt(triangles,at,axis=0){
  const out=[],mix=(a,b)=>{
    const f=(at-a.p[axis])/(b.p[axis]-a.p[axis]),blend=k=>a[k].map((x,i)=>x+(b[k][i]-x)*f),n=blend("n"),l=Math.hypot(...n);
    const p=blend("p");p[axis]=at;return {p,n:n.map(x=>x/l),uv:blend("uv")};
  };
  for(const t of triangles)for(const side of [-1,1]){
    const inside=c=>(c.p[axis]-at)*side>=0,polygon=[];
    if(t.corners.every(c=>(c.p[axis]-at)*side<=0))continue;
    t.corners.forEach((a,k)=>{const b=t.corners[(k+1)%3];if(inside(a))polygon.push(a);if(inside(a)!==inside(b)&&a.p[axis]!==at&&b.p[axis]!==at)polygon.push(mix(a,b));});
    for(let k=1;k<polygon.length-1;k++)out.push({...t,piece:(t.piece||0)*3+side,corners:[polygon[0],polygon[k],polygon[k+1]]});
  }
  return out;
}

/**
 * Groups triangles into charts. millimetres(triangle) is the wanted size of one texel. Charts of one place in the
 * upstream picture share one here if kind(triangles) is the same.
 */
export function makeCharts(triangles,millimetres,sheet,kind=list=>list.length){
  const parent=triangles.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;},seen=new Map();
  triangles.forEach((t,i)=>{for(const c of t.corners){
    const k=[t.object,t.texture,t.piece||0,...c.p.map(x=>Math.round(x*5000)),...c.uv.map(x=>Math.round(x*20000))].join();
    const other=seen.get(k);if(other===undefined)seen.set(k,i);else parent[find(i)]=find(other);
  }});
  const groups=new Map();triangles.forEach((t,i)=>{const r=find(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(t);});
  const charts=[],same=new Map();
  for(const list of groups.values()){
    const low=[Infinity,Infinity],high=[-Infinity,-Infinity];let area=0,flat=0,target=0;
    for(const t of list){
      const a=areaOf(t);area+=a;flat+=uvArea(t);target+=a*millimetres(t);
      for(const c of t.corners)for(let k=0;k<2;k++){low[k]=Math.min(low[k],c.uv[k]);high[k]=Math.max(high[k],c.uv[k]);}
    }
    target/=area*1000;
    const size=[high[0]-low[0],high[1]-low[1]],reach=Math.sqrt(area)/target*4;
    const scale=Math.min(Math.sqrt(area/Math.max(flat,1e-9))/target,reach/Math.max(size[0],size[1],1e-6),(sheet-2*MARGIN-1)/Math.max(size[0],size[1],1e-6));
    // Repeated parts (fan blades, wheels) use the same picture upstream and share one chart here as well. Colour counts:
    // the lamps in the wing tips are the same shape in red and green.
    const key=[list[0].texture,list[0].colour.material,...list[0].colour,kind(list),...low.map(x=>Math.round(x*5000)),...size.map(x=>Math.round(x*5000))].join();
    const twin=same.get(key),chart=twin||{low,scale,width:Math.ceil(size[0]*scale)+1+2*MARGIN,height:Math.ceil(size[1]*scale)+1+2*MARGIN,object:list[0].object,triangles:list,area};
    if(!twin){same.set(key,chart);charts.push(chart);}
    else if(twin.triangles.length!==list.length){ // one of them shows what is hidden on the other
      const place=t=>t.corners.flatMap(c=>c.uv.map(x=>Math.round(x*5000))).join(),has=new Set(twin.triangles.map(place));twin.triangles.push(...list.filter(t=>!has.has(place(t))));
    }
    for(const t of list)t.chart=chart;
  }
  return charts;
}
/** Texels kept free around every chart, enough for four mipmap levels. */
export const MARGIN=4;

class Skyline{
  constructor(size){this.size=size;this.steps=[[0,0,size]];} // x, height, width
  copy(){const c=new Skyline(this.size);c.steps=this.steps.map(s=>[...s]);return c;}
  place(w,h){
    let best=null;
    for(let i=0;i<this.steps.length;i++){
      const x=this.steps[i][0];if(x+w>this.size)break;
      let y=0,left=w,waste=0;for(let j=i;left>0;j++){y=Math.max(y,this.steps[j][1]);left-=this.steps[j][2];}
      left=w;for(let j=i;left>0;j++){const step=Math.min(left,this.steps[j][2]);waste+=(y-this.steps[j][1])*step;left-=step;}
      if(y+h<=this.size&&(!best||y+h+waste/w*.5<best.cost))best={x,y,cost:y+h+waste/w*.5};
    }
    if(!best)return null;
    const {x,y}=best,next=[];
    for(const [sx,sh,sw] of this.steps){
      const a=Math.max(sx,x),b=Math.min(sx+sw,x+w);
      if(a>=b){next.push([sx,sh,sw]);continue;}
      if(sx<x)next.push([sx,sh,x-sx]);
      if(sx+sw>x+w)next.push([x+w,sh,sx+sw-x-w]);
    }
    next.push([x,y+h,w]);next.sort((p,q)=>p[0]-q[0]);
    this.steps=next.reduce((l,s)=>{const last=l.at(-1);if(last&&last[1]===s[1])last[2]+=s[2];else l.push(s);return l;},[]);
    return [x,y];
  }
}
/**
 * Packs charts into `count` sheets. Objects stay on one sheet (one draw call each) unless listed in `spread`.
 * Sets chart.sheet, chart.x, chart.y and chart.turned. Returns the used share of each sheet, or null if it does not fit.
 */
export function pack(charts,count,size,spread){
  const sheets=Array.from({length:count},()=>new Skyline(size)),byObject=new Map();
  for(const c of charts){const k=spread(c)?"*":c.object;if(!byObject.has(k))byObject.set(k,[]);byObject.get(k).push(c);}
  const tall=c=>Math.max(c.width,c.height),total=l=>l.reduce((s,c)=>s+c.width*c.height,0);
  const order=[...byObject].sort(([a,x],[b,y])=>(b==="*")-(a==="*")||total(y)-total(x));
  const put=(sheet,chart)=>{
    // Lying down first: long low charts stack well.
    for(const turned of chart.height>chart.width?[true,false]:[false,true]){
      const at=sheet.place(turned?chart.height:chart.width,turned?chart.width:chart.height);
      if(at){chart.turned=turned;[chart.x,chart.y]=at;return true;}
    }
    return false;
  };
  for(const [name,list] of order){
    list.sort((a,b)=>Math.min(b.width,b.height)-Math.min(a.width,a.height)||tall(b)-tall(a));
    if(name==="*"){for(const c of list){const s=sheets.findIndex((sheet)=>put(sheet,c));if(s<0)return null;c.sheet=s;}continue;}
    let done=false;
    for(let s=0;s<count&&!done;s++){
      const trial=sheets[s].copy();
      if(list.every(c=>put(trial,c))){sheets[s]=trial;list.forEach(c=>{c.sheet=s;});done=true;}
    }
    if(!done)return null;
  }
  const used=Array(count).fill(0);for(const c of charts)used[c.sheet]+=c.width*c.height/size/size;
  return used;
}
/** Position on the sheet, in texels, of an upstream texture coordinate. */
export function toSheet(chart,uv){
  const a=(uv[0]-chart.low[0])*chart.scale+MARGIN+.5,b=(uv[1]-chart.low[1])*chart.scale+MARGIN+.5;
  return chart.turned?[chart.x+b,chart.y+a]:[chart.x+a,chart.y+b];
}

/**
 * Which triangle covers each texel of a sheet, and where: {owner, b, c}. owner holds the place in `list` plus one, 0 where
 * there is none; b and c are the weights of the second and third corner. Texels just outside a triangle count as well,
 * so that thin triangles are not missed; the nearest triangle wins. step 2 gives a sheet of half the size.
 */
export function coverage(charts,sheet,size,list,step=1){
  const side=size/step,owner=new Int32Array(side*side),wb=new Float32Array(side*side),wc=new Float32Array(side*side);
  const nearest=new Float32Array(side*side).fill(1e9),place=new Map(list.map((t,i)=>[t,i+1]));
  for(const chart of charts){
    if(chart.sheet!==sheet)continue;
    for(const t of chart.triangles){
      const id=place.get(t),[p,q,r]=t.corners.map(c=>toSheet(chart,c.uv).map(x=>x/step));
      const x0=Math.max(0,Math.floor(Math.min(p[0],q[0],r[0])-1)),x1=Math.min(side-1,Math.ceil(Math.max(p[0],q[0],r[0])));
      const y0=Math.max(0,Math.floor(Math.min(p[1],q[1],r[1])-1)),y1=Math.min(side-1,Math.ceil(Math.max(p[1],q[1],r[1])));
      const d=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]),flat=Math.abs(d)<1e-6;
      const longest=Math.max(Math.hypot(p[0]-q[0],p[1]-q[1]),Math.hypot(q[0]-r[0],q[1]-r[1]),Math.hypot(r[0]-p[0],r[1]-p[1]));
      const slack=flat?1e9:.75*longest/Math.abs(d); // three quarters of a texel in barycentric units
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const px=x+.5-p[0],py=y+.5-p[1],k=y*side+x;
        const b=flat?0:(px*(r[1]-p[1])-py*(r[0]-p[0]))/d,c=flat?0:(py*(q[0]-p[0])-px*(q[1]-p[1]))/d;
        const outside=Math.max(0,b+c-1,-b,-c);
        if(outside<=slack&&outside<nearest[k]){nearest[k]=outside;owner[k]=id;wb[k]=b;wc[k]=c;}
      }
    }
  }
  return {owner,b:wb,c:wc};
}
/** Weights of the nearest point inside the triangle. */
export function insideWeights(b,c){
  const a=Math.max(0,1-b-c);b=Math.max(0,b);c=Math.max(0,c);const s=a+b+c;return [a/s,b/s,c/s];
}
/** Position, unit normal and upstream texture coordinate at a point of a triangle. */
export function pointOn(t,[a,b,c]){
  const [p,q,r]=t.corners,at=(k,n)=>Array.from({length:n},(_,i)=>p[k][i]*a+q[k][i]*b+r[k][i]*c),n=at("n",3),l=Math.hypot(...n)||1;
  return {p:at("p",3),n:n.map(x=>x/l),uv:at("uv",2)};
}
/** Fills texels without an owner from their neighbours, coarse to fine, so mipmaps never mix in a foreign colour. */
export function fillGaps(data,channels,owned,size){
  const levels=[];let level={data:Float32Array.from(data),weight:Float32Array.from(owned,x=>x?1:0),size};
  while(level.size>1){
    levels.push(level);
    const half=level.size/2,next={data:new Float32Array(half*half*channels),weight:new Float32Array(half*half),size:half};
    for(let y=0;y<level.size;y++)for(let x=0;x<level.size;x++){
      const k=y*level.size+x,h=(y>>1)*half+(x>>1),w=level.weight[k];if(!w)continue;
      next.weight[h]+=w;for(let c=0;c<channels;c++)next.data[h*channels+c]+=level.data[k*channels+c]*w;
    }
    for(let h=0;h<half*half;h++)if(next.weight[h]){for(let c=0;c<channels;c++)next.data[h*channels+c]/=next.weight[h];next.weight[h]=1;}
    level=next;
  }
  for(let i=levels.length-1;i>=0;i--){
    const {data:fine,weight,size:n}=levels[i],coarse=i+1<levels.length?levels[i+1]:level;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=y*n+x;if(weight[k])continue;
      const h=(y>>1)*coarse.size+(x>>1);for(let c=0;c<channels;c++)fine[k*channels+c]=coarse.data[h*channels+c];
    }
  }
  return levels[0].data;
}
