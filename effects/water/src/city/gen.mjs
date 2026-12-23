// SPDX-License-Identifier: GPL-2.0-only
// The town as plain arrays: heights, water, streets, lamps, buildings, traffic paths. No GL and no DOM: runs in node. Same input, same town.
// One name per line: the one-file builder reads only the first. In metres; the origin lies 5.5 m above the sea
export const HALF=20480;
export const GRID=513;
export const LAND=1024;
export const SEA=-5.5;
export const TOWER=Object.freeze({x:1188,z:3674});
export const AIR=Object.freeze({c:[Math.sin(92*Math.PI/180),-Math.cos(92*Math.PI/180)],runway:[-60,-300,2605,60],apron:[-640,560,-92,138],taxi:-132,links:[-1350,-620,0,580,1230]});
/** Runway frame (a along bearing 092, b to its right) to world x, z, and back. */
export const fromRunway=(a,b)=>[a*AIR.c[0]-b*AIR.c[1],a*AIR.c[1]+b*AIR.c[0]];
export const toRunway=(x,z)=>[x*AIR.c[0]+z*AIR.c[1],z*AIR.c[0]-x*AIR.c[1]];
/** Southern edge of the airport (b) along the runway: slanted in the west as on the chart, the town comes close there. */
export const fenceAt=a=>a<-780?-140+(a+1300)*.4423:a<-610?90+(a+780)*.676:a<1200?205:-150;
/** Distance into the airport, about; negative outside. */
const insideAirport=(x,z)=>{const [a,b]=toRunway(x,z);return Math.min(1480-Math.abs(a+60),b+420,(fenceAt(a)-b)*.9);};
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export function random(seed){let q=seed>>>0;return ()=>{q=q+0x6D2B79F5>>>0;let t=Math.imul(q^q>>>15,1|q);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const hash=(x,y,k=0)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(k,1274126177)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
const noise=(x,y,k)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g);return (hash(i,j,k)*(1-a)+hash(i+1,j,k)*a)*(1-b)+(hash(i,j+1,k)*(1-a)+hash(i+1,j+1,k)*a)*b;};

/** Data planes by name. Without DecompressionStream: null, and the town is made up from noise. */
export async function unpack(planes,blob){
  if(typeof DecompressionStream!=="function")return null;
  const b=new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(blob),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),out={};let at=0;
  for(const [name,n] of planes){out[name]=b.subarray(at,at+n);at+=n;}return out;
}
function unshift(p,n,scale){const o=new Float32Array(n*n);for(let y=0;y<n;y++){let v=0;for(let x=0;x<n;x++){v=v+p[y*n+x]&255;o[y*n+x]=v*scale;}}return o;}
const sampler=(a,n)=>(x,z)=>{const u=clamp((x+HALF)/(2*HALF)*n-.5,0,n-1.001),v=clamp((z+HALF)/(2*HALF)*n-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*n+i;return (a[k]*(1-f)+a[k+1]*f)*(1-g)+(a[k+n]*(1-f)+a[k+n+1]*f)*g;};

/** Ground: {height (y at 80 m, GRID x GRID), land (rgba: water, trees, normal x and z), ground(x,z), built(x,z), water(x,z)}. */
export async function makeLand(p,wait=async()=>{}){
  const n=257,q=new Uint8Array(n*n);
  if(p)for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x,g=y&&x?clamp(q[k-1]+q[k-n]-q[k-n-1],0,255):x?q[k-1]:y?q[k-n]:0;q[k]=g+p.heights[k];}
  else for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=Math.hypot(x-128,y-150)/128;q[y*n+x]=clamp(20+ease(.45,1.1,r)*180*noise(x*.05,y*.05,3),0,255);}
  const wet=new Uint8Array(LAND*LAND);if(p)for(let y=0;y<LAND;y++)for(let x=0;x<LAND;x++){const k=y*LAND+x;wet[k]=(p.water[k>>3]>>(7-(k&7))&1)^(y?wet[k-LAND]:0);}
  const built=p?unshift(p.built,256,1/7):Float32Array.from({length:65536},(_,k)=>noise((k&255)*.08,(k>>8)*.08,9)>.35&&q[(k>>8)*n+(k&255)]<40?.8:.1),trees=p?unshift(p.trees,128,1/7):new Float32Array(16384).fill(.3);
  const builtAt=sampler(built,256),treesAt=sampler(trees,128);
  // heights at 80 m: smooth curve through the 160 m ones, and made-up ridges on the hills
  const h0=Float32Array.from(q,v=>v*v*.02),at=(x,y)=>h0[clamp(y,0,n-1)*n+clamp(x,0,n-1)],mid=(a,b,c,d)=>(9*(b+c)-a-d)/16,height=new Float32Array(GRID*GRID);
  const row=(x,y)=>x&1?mid(at((x>>1)-1,y),at(x>>1,y),at((x>>1)+1,y),at((x>>1)+2,y)):at(x>>1,y);
  for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
    let h=y&1?mid(row(x,(y>>1)-1),row(x,y>>1),row(x,(y>>1)+1),row(x,(y>>1)+2)):row(x,y>>1);const hill=ease(40,320,h);
    h+=hill*(34*(.5-Math.abs(noise(x*.31,y*.31,1)-.5)*2)+12*(noise(x*.8,y*.8,2)-.5));
    const [a,b]=toRunway(x*80-HALF,y*80-HALF),flat=(1-ease(1500,2000,Math.abs(a+60)))*(1-ease(260,520,Math.abs(b+110)));height[y*GRID+x]=(Math.max(h,.2)+SEA)*(1-flat);
  }
  await wait();
  const ground=(x,z)=>{const u=clamp((x+HALF)/80,0,GRID-1.001),v=clamp((z+HALF)/80,0,GRID-1.001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*GRID+i;return (height[k]*(1-f)+height[k+1]*f)*(1-g)+(height[k+GRID]*(1-f)+height[k+GRID+1]*f)*g;};
  const land=new Uint8Array(LAND*LAND*4),fine=new Float32Array(LAND*LAND),L=LAND;
  for(let y=0;y<L;y++){for(let x=0;x<L;x++){const h=ground((x+.5)*40-HALF,(y+.5)*40-HALF),hill=ease(30,250,h);fine[y*L+x]=h+(hill?hill*(46*Math.abs(noise(x*.13,y*.13,4)-.5)+26*Math.abs(noise(x*.31,y*.31,5)-.5)+13*noise(x*.73,y*.73,6)):0);}if(y%256===255)await wait();}
  for(let y=0;y<L;y++)for(let x=0;x<L;x++){
    const k=y*L+x,l=x?-1:0,r=x<L-1?1:0,u=y?-L:0,d=y<L-1?L:0,gx=(fine[k+r]-fine[k+l])/80,gz=(fine[k+d]-fine[k+u])/80,m=1/Math.sqrt(1+gx*gx+gz*gz),X=(x+.5)*40-HALF,Z=(y+.5)*40-HALF;
    land[k*4]=(wet[k]*4+2*(wet[k+l]+wet[k+r]+wet[k+u]+wet[k+d])+wet[k+l+u]+wet[k+r+u]+wet[k+l+d]+wet[k+r+d])*255/16;land[k*4+1]=255*treesAt(X,Z);land[k*4+2]=127.5-127.5*gx*m;land[k*4+3]=127.5-127.5*gz*m;
  }
  const water=(x,z)=>{const i=(x+HALF)/40|0,j=(z+HALF)/40|0;return i>=0&&j>=0&&i<L&&j<L?wet[j*L+i]:0;};
  return {height,land,ground,built:builtAt,trees:treesAt,water};
}

/** Streets as bends: [{pts: [x,z,...], lamps, big, warm, real}]. Real ones first; beyond the city border a made-up grid where satellites see a town. */
export function makeStreets(p,land){
  const out=[],near=new Set(),key=(x,z)=>Math.floor(x/512)*1024+Math.floor(z/512);
  if(p){
    const info=new Uint32Array(p.rInfo.slice().buffer),far=new Int16Array(p.rFar.slice().buffer),dx=new Int8Array(p.rX.buffer,p.rX.byteOffset,info[0]),dz=new Int8Array(p.rZ.buffer,p.rZ.byteOffset,info[0]);let i=0,f=0,x=0,z=0;
    for(let s=0;s<info[1];s++){const pts=[];for(let k=p.rBends[s];k--;i++){if(dx[i]===-128){x+=far[f];z+=far[info[2]+f++];}else{x+=dx[i];z+=dz[i];}const X=x*4-HALF,Z=z*4-HALF;pts.push(X,Z);near.add(key(X,Z));}
      let hit=false;for(let i=2;i<pts.length&&!hit;i+=2)for(let k=0;k<=4;k++)hit=hit||insideAirport(pts[i-2]+(pts[i]-pts[i-2])*k/4,pts[i-1]+(pts[i+1]-pts[i-1])*k/4)>45;
      if(!hit)out.push({pts,lamps:p.rLamps[s],big:p.rKind[s]&1,warm:p.rKind[s]>>1,real:true});} // inside the airport: its own lamps are made elsewhere
  }
  const free=(x,z)=>{if(Math.abs(x)>15900||Math.abs(z)>15900||near.has(key(x,z))||land.built(x,z)<.42||land.water(x,z)||land.ground(x,z)>70)return false;return insideAirport(x,z)<-60;};
  for(let rz=-7;rz<7;rz++)for(let rx=-7;rx<7;rx++){
    const cx=(rx+.5)*2400,cz=(rz+.5)*2400,t=(hash(rx,rz,7)-.5)*1.5,c=Math.cos(t),s=Math.sin(t);
    for(const turn of [0,1])for(let k=-19;k<19;k++){const step=turn?128:78,o=k*step+(hash(k,rx*31+rz,turn)-.5)*22;if(Math.abs(o)>1750)continue;let from=null;
      for(let u=-1750;u<=1800;u+=50){const lx=turn?o:u,lz=turn?u:o,x=cx+lx*c-lz*s,z=cz+lx*s+lz*c,ok=u<1780&&Math.abs(x-cx)<=1200&&Math.abs(z-cz)<=1200&&free(x,z);
        if(ok){from=from||[x,z,0];from[3]=x;from[4]=z;from[2]++;}else{if(from&&from[2]>2)out.push({pts:[from[0],from[1],from[3],from[4]],lamps:Math.round(from[2]*50/30),big:(k+40)%6===0?1:0,warm:hash(k,rx,rz)>.75?1:0,real:false});from=null;}}}
  }
  for(const s of out){let l=0;for(let i=2;i<s.pts.length;i+=2)l+=Math.hypot(s.pts[i]-s.pts[i-2],s.pts[i+1]-s.pts[i-1]);s.length=l;s.half=s.big?8.5:l>420?5:3.2;}
  return out;
}
/** Paths at 16 m for traffic: Int16 rgba (x and z in half metres, y in decimetres, half width in decimetres). Only of streets with traffic; adds first, count and y to every street. */
export function makePaths(streets,land,width=1024){
  let n=0;for(const s of streets){s.count=Math.max(2,Math.round(s.length/16)+1);s.drive=s.length>220&&s.pts.every(v=>Math.abs(v)<16300);s.first=n;if(s.drive)n+=s.count;}
  const rows=Math.ceil(n/width),a=new Int16Array(width*rows*4);
  for(const s of streets){
    const ys=new Float32Array(s.count),xs=new Float32Array(s.count),zs=new Float32Array(s.count);let k=0,done=0,over=false;
    for(let i=0;i<s.count;i++){const want=s.length*i/(s.count-1);let l;while((l=Math.hypot(s.pts[k+2]-s.pts[k],s.pts[k+3]-s.pts[k+1]))+done<want-1e-3&&k+4<s.pts.length){done+=l;k+=2;}
      const f=l?clamp((want-done)/l):0;xs[i]=s.pts[k]+(s.pts[k+2]-s.pts[k])*f;zs[i]=s.pts[k+1]+(s.pts[k+3]-s.pts[k+1])*f;const w=land.water(xs[i],zs[i]);over=over||w;ys[i]=w?6.5:land.ground(xs[i],zs[i]);}
    if(over){const c=ys.slice();for(let r=0;r<3;r++){for(let i=0;i<s.count;i++)ys[i]=Math.max(c[i],(ys[Math.max(0,i-1)]+ys[Math.min(s.count-1,i+1)]+ys[Math.max(0,i-3)]+ys[Math.min(s.count-1,i+3)])/4);}}
    s.y=ys;if(s.drive)for(let i=0;i<s.count;i++){const o=(s.first+i)*4;a[o]=clamp(xs[i]*2,-32767,32767);a[o+1]=clamp(zs[i]*2,-32767,32767);a[o+2]=ys[i]*10;a[o+3]=s.half*10;}
  }
  return {data:a,width,rows,count:n};
}
const TILE=1024,TILES=32,morton=(x,y)=>{let r=0;for(let i=0;i<5;i++)r|=(x>>i&1)<<(2*i)|(y>>i&1)<<(2*i+1);return r;};
const tileOf=(x,z)=>morton(clamp(x/TILE+TILES/2,0,TILES-1)|0,clamp(z/TILE+TILES/2,0,TILES-1)|0);
/** Order records by group and tile. Returns {order, groups: [[{x,z,from,count}], ...]}. */
function byTile(n,groups,groupOf,tile,rank){
  const key=new Float64Array(n);for(let i=0;i<n;i++)key[i]=(groupOf(i)*1024+tile(i))*1048576+(rank?rank(i):i);
  const order=Uint32Array.from({length:n},(_,i)=>i).sort((a,b)=>key[a]-key[b]),out=Array.from({length:groups},()=>[]);let last=-1;
  for(let i=0;i<n;i++){const k=Math.floor(key[order[i]]/1048576);if(k!==last){let m=k%1024,x=0,y=0;for(let b=0;b<5;b++){x|=(m>>2*b&1)<<b;y|=(m>>2*b+1&1)<<b;}out[k/1024|0].push({x:(x-TILES/2)*TILE,z:(y-TILES/2)*TILE,from:i,count:0});last=k;}out[k/1024|0].at(-1).count++;}
  return {order,groups:out};
}
/** Strips of road: Int16 x0 z0 x1 z1 (half metres), y0 y1 (decimetres), half width (decimetres), kind. */
export function makeRoads(streets){
  const list=[];for(const s of streets){let done=0;for(let i=2;i<s.pts.length;i+=2){const [x0,z0,x1,z1]=s.pts.slice(i-2,i+2),l=Math.hypot(x1-x0,z1-z0),m=Math.max(1,Math.round(l/90));
    const y=d=>{const f=clamp(d/s.length)*(s.count-1),k=Math.min(s.count-2,f|0);return s.y[k]+(s.y[k+1]-s.y[k])*(f-k);};
    for(let j=0;j<m;j++)list.push([x0+(x1-x0)*j/m,z0+(z1-z0)*j/m,x0+(x1-x0)*(j+1)/m,z0+(z1-z0)*(j+1)/m,y(done+l*j/m),y(done+l*(j+1)/m),s.half,s.big]);done+=l;}}
  const {order,groups}=byTile(list.length,1,()=>0,i=>tileOf(list[i][0],list[i][1])),data=new Int16Array(list.length*8);
  order.forEach((i,k)=>{const r=list[i];data.set([r[0]*2,r[1]*2,r[2]*2,r[3]*2,r[4]*10,r[5]*10,r[6]*10,r[7]].map(v=>clamp(v,-32767,32767)),k*8);});return {data,count:list.length,tiles:groups[0]};
}
/** Lamps: Int16 x z y (half metres, half metres, decimetres), then kind and power as two bytes in the fourth. share: part of them. */
export function makeLamps(streets,land,share=1,extra=[]){
  const r=random(11),list=[];
  for(const s of streets){const step=s.length/Math.max(1,s.lamps-1||1);let side=1;for(let i=0;i<s.lamps;i++){if(r()>share)continue;const f=clamp(i*step/s.length)*(s.count-1),k=Math.min(s.count-2,f|0),g=f-k;let d=i*step,x=s.pts[0],z=s.pts[1];
    for(let q=2;q<s.pts.length;q+=2){const l=Math.hypot(s.pts[q]-s.pts[q-2],s.pts[q+1]-s.pts[q-1]);if(d<=l||q+2>=s.pts.length){const t=l?clamp(d/l):0,nx=l?-(s.pts[q+1]-s.pts[q-1])/l:0,nz=l?(s.pts[q]-s.pts[q-2])/l:0,o=s.real?0:(side=-side)*s.half;x=s.pts[q-2]+(s.pts[q]-s.pts[q-2])*t+nx*o;z=s.pts[q-1]+(s.pts[q+1]-s.pts[q-1])*t+nz*o;break;}d-=l;}
    list.push([x,z,s.y[k]+(s.y[k+1]-s.y[k])*g+(s.big?9.5:6),s.warm?1:0,s.big?210:120]);}}
  for(const e of extra)list.push(e);
  const rank=Float32Array.from(list,()=>r()*1e6|0),{order,groups}=byTile(list.length,3,i=>list[i][3]>1?2:rank[i]<250000?0:1,i=>tileOf(list[i][0],list[i][1]),i=>rank[i]),data=new Int16Array(list.length*4),bytes=new Uint8Array(data.buffer);
  order.forEach((i,k)=>{const e=list[i];data[k*4]=clamp(e[0]*2,-32767,32767);data[k*4+1]=clamp(e[1]*2,-32767,32767);data[k*4+2]=e[2]*10;bytes[k*8+6]=e[3];bytes[k*8+7]=e[4];});
  return {data,count:list.length,groups};
}
/** Trees near the town: along wide streets, in yards and parks. Int16 x z (half metres) y (dm), radius (dm) and tone as bytes. Made up. */
export function makeTrees(streets,land,n){
  const r=random(23),list=[],middle=(x,z)=>Math.exp(-((x-1500)**2+(z-1500)**2)/2.6e7),put=(x,z,R)=>{if(land.water(x,z)||insideAirport(x,z)>-6)return;list.push([x,z,land.ground(x,z),R,r()]);};
  for(const s of streets){if(!s.big||list.length>n*.5)continue;if(r()>middle(s.pts[0],s.pts[1])*1.6)continue;for(let i=2;i<s.pts.length;i+=2){const x=s.pts[i-2],z=s.pts[i-1],dx=s.pts[i]-x,dz=s.pts[i+1]-z,l=Math.hypot(dx,dz);if(l<8)continue;for(let u=4;u<l;u+=11+r()*7)for(const q of [-1,1])if(r()<.7)put(x+dx*u/l-dz/l*q*(s.half+1.5),z+dz*u/l+dx/l*q*(s.half+1.5),2.2+r()*1.8);}}
  for(let k=0;list.length<n&&k<n*6;k++){const a=r()*6.2832,d=Math.sqrt(r())*7500,x=1500+Math.cos(a)*d,z=1500+Math.sin(a)*d;if(r()>middle(x,z)*(land.built(x,z)>.4?.35+land.trees(x,z):.9)||land.ground(x,z)>60)continue;const m=1+r()*4|0;for(let i=0;i<m;i++)put(x+(r()-.5)*18,z+(r()-.5)*18,2.4+r()*2.6);}
  const {order,groups}=byTile(list.length,1,()=>0,i=>tileOf(list[i][0],list[i][1])),data=new Int16Array(list.length*4),b=new Uint8Array(data.buffer);order.forEach((i,k)=>{const e=list[i];data[k*4]=e[0]*2;data[k*4+1]=e[1]*2;data[k*4+2]=e[2]*10;b[k*8+6]=e[3]*10;b[k*8+7]=e[4]*255;});return {data,count:list.length,tiles:groups[0]};
}
/** Lights of the airport and red lights on tall roofs: [x, z, y, kind, power]; kinds 2 blue, 3 red that blinks, 4 white, 5 green, 6 steady red, 7 flood. */
export function airportLights(){
  const o=[],add=(a,b,y,k,p)=>{const [x,z]=fromRunway(a,b);o.push([x,z,y,k,p]);},[A,B,L,W]=AIR.runway,f=A-L/2,t=A+L/2;
  for(let a=f;a<=t;a+=60){add(a,B-W/2-1.5,.4,4,120);add(a,B+W/2+1.5,.4,4,120);}for(let a=f+30;a<t;a+=30)add(a,B,.1,4,60);
  for(let k=-9;k<=9;k++){add(f,B+k*3,.3,5,120);add(t,B+k*3,.3,6,120);}for(let k=1;k<=14;k++)for(const q of [-6,-3,0,3,6])add(f-k*30,B+q*(k===10?2.4:.8),.5,4,120);
  for(let a=f;a<=t;a+=30)if(!AIR.links.some(l=>Math.abs(a-l)<26)){add(a,AIR.taxi-13,.3,2,60);if(a<AIR.apron[0]||a>AIR.apron[1])add(a,AIR.taxi+13,.3,2,60);}
  for(const l of AIR.links)for(let b=B+40;b<AIR.taxi-14;b+=24){add(l-14,b,.3,2,60);add(l+14,b,.3,2,60);}
  for(let a=-610;a<=540;a+=92)add(a,133,21,7,255);return o;
}
/** Styles of a box: how its walls are drawn. */
export const STYLE=Object.freeze({walkup:0,flats:1,office:2,glass:3,terminal:4,plain:5,shed:6,tank:7,cab:8});
/** Every place where a house can stand, most important first: real outlines, then rows along the streets. */
export async function makeLots(p,land,streets,wait=async()=>{}){
  const W=8192,bits=new Uint8Array(W*W/8),r=random(5),cellOf=v=>(v+16384)/4|0;
  const put=(x,z)=>{const i=cellOf(x),j=cellOf(z);if(i>=0&&j>=0&&i<W&&j<W)bits[(j*W+i)>>3]|=1<<(i&7);},busy=(x,z)=>{const i=cellOf(x),j=cellOf(z);return i<0||j<0||i>=W||j>=W||bits[(j*W+i)>>3]>>(i&7)&1;};
  for(const s of streets){const h=s.half,o=h>7?[-8,-4,0,4,8]:h>4?[-4,0,4]:[-2,2];for(let i=2;i<s.pts.length;i+=2){const x=s.pts[i-2],z=s.pts[i-1],dx=s.pts[i]-x,dz=s.pts[i+1]-z,l=Math.hypot(dx,dz)||1,m=Math.ceil(l/4);for(let k=0;k<=m;k++)for(const q of o)put(x+dx*k/m-dz/l*q,z+dz*k/m+dx/l*q);}}
  await wait();
  const list=[],grid=(cx,cz,w,d,c,s,f)=>{const a=Math.max(1,Math.ceil(w/4)),b=Math.max(1,Math.ceil(d/4));for(let i=0;i<=a;i++)for(let j=0;j<=b;j++){const u=(i/a-.5)*w,v=(j/b-.5)*d;if(f(cx+u*c-v*s,cz+u*s+v*c))return true;}return false;};
  const airport=(x,z,m=0)=>insideAirport(x,z)>-m-4;
  const add=(x,z,w,d,angle,h,style,weight=1,y=null)=>{list.push([x,z,w,d,angle,h,style,Math.sqrt(Math.min(h,90)*Math.max(w,d))*weight*Math.exp(-Math.hypot(x-1500,z-1500)/3600),y]);};
  const tall=new Float32Array(1024),seen=new Float32Array(1024);
  if(p){
    const head=new Uint32Array(p.bTiles.slice(0,8).buffer),T=head[0],k=new Uint16Array(p.bTiles.slice(8).buffer);let key=0,i=0;
    for(let t=0;t<T;t++){key+=k[t];let row=0;for(let n=k[T+t];n--;i++){row+=p.bZ[i];const x=((key%4096)*256+p.bX[i])*2-HALF,z=((key>>12)*256+row)*2-HALF,w=p.bW[i]*2,d=p.bD[i]*2,a=-p.bA[i]*Math.PI/64;let f=p.bF[i];const q=tileOf(x,z);if(f>3){tall[q]+=Math.min(f,25);seen[q]++;}
      if(airport(x,z)||Math.hypot(x-TOWER.x,z-TOWER.z)<75)continue;const big=w*d>2600;if(!f)f=big?4:4+r()*4|0;const h=f*3.3+(f>9?4:1.2);grid(x,z,w+3,d+3,Math.cos(a),Math.sin(a),(X,Z)=>{put(X,Z);});add(x,z,w,d,a,h,f>16?(r()<.45?3:r()<.5?2:1):f>7?(r()<.45?1:r()<.7?2:3):big?2:r()<.6?0:1,4);}}
  }
  {const [x,z]=[TOWER.x,TOWER.z];grid(x,z,150,150,1,0,(X,Z)=>{put(X,Z);});}
  await wait();
  // Rows of houses on both sides of every street, then behind them
  const limit=190000;
  for(let rowNo=0;rowNo<5;rowNo++){
    for(const s of streets){if(list.length>limit)break;if(s.length<24)continue;
      for(let i=2;i<s.pts.length;i+=2){
        const x0=s.pts[i-2],z0=s.pts[i-1],dx=s.pts[i]-x0,dz=s.pts[i+1]-z0,l=Math.hypot(dx,dz);if(l<12)continue;const c=dx/l,q=dz/l,a=Math.atan2(dz,dx),away=Math.hypot(x0,z0-1500),far=away>5200?1.7:1,t=tileOf(x0,z0),up=seen[t]>3?clamp(tall[t]/seen[t]/8.5,.75,1.45):.85;
        for(const side of [-1,1])for(let u=3+r()*6;u<l-5;){
          const v=r(),w=Math.min((s.big?15+v*17:9+v*13)*far,60),d=(s.big?14+r()*9:10+r()*5)*Math.sqrt(far),off=side*(s.half+(s.big?3:1.2)+d/2+rowNo*(d+2.5+r()*3)),m=u+w/2,x=x0+c*m-q*off,z=z0+q*m+c*off;u+=w+(r()<.22?2+r()*9:.4);
          if(airport(x,z,8)||land.built(x,z)<.14||[[0,0],[w,0],[-w,0],[0,d],[0,-d]].some(([i,j])=>land.water(x+i*.6*c-j*.8*q,z+i*.6*q+j*.8*c)))continue;const g=land.ground(x,z);if(g>260||grid(x,z,w-.6,d-.6,c,q,busy))continue;
          const e=r();let f=s.big?(e<.26?4+r()*3:e<.7?7+r()*5:e<.95?11+r()*6:17+r()*9):(e<.68?3.6+r()*1.9:e<.88?5+r()*3:e<.985?8+r()*6:14+r()*7);if(rowNo)f*=rowNo>2?.62:.85;f=Math.max(2,Math.round(f>6?f*up:f));if(Math.hypot(x-200,z+200)<1500)f=Math.min(f,9);
          grid(x,z,w,d,c,q,(X,Z)=>{put(X,Z);});add(x,z,w,d,a,f*3.25+(f>8?4:1)+r()*.8,f>15?(r()<.4?3:r()<.5?2:1):f>7?(r()<.6?1:r()<.75?2:3):f<6&&!s.big?(r()<.85?0:1):r()<.45?0:r()<.7?1:2);
        }}}
    await wait();
  }
  list.sort((a,b)=>b[7]-a[7]);return list;
}
/**
 * Buildings as boxes, most important first when there is not room for all: 9,529 real outlines from permits (floors where given), the rest
 * made up along the real streets. {data: 16 bytes each (Int16 x z in half metres, y dm, Uint16 height dm, Uint8 width depth m, angle/256 of half a turn, style, 4 random), groups}
 */
export async function makeBuildings(p,land,streets,{count,clutter,lots},wait=async()=>{}){
  // All building lots are the same whatever the count; whoever keeps them (makeLots) saves two seconds and more each time.
  const list=lots||await makeLots(p,land,streets,wait),r=random(6),kept=list.slice(0,count),supply=list.length;
  // The airport's own buildings (made up, places as in the present scene)
  const port=(a,b,w,d,h,style,y=0)=>{const [x,z]=fromRunway(a,b);kept.push([x,z,w,d,92*Math.PI/180-Math.PI/2,h,style,1e9,y]);};
  for(const [a,w] of [[-267,118],[-93,230]])port(a,166,w,52,19,STYLE.terminal);port(-164,172,108,40,23,STYLE.plain);port(41,164,34,28,5.6,STYLE.terminal);port(-96,222,30,20,9,STYLE.plain);port(-96,222,8,8,43,STYLE.plain);port(-96,222,14,14,6.5,STYLE.cab,43);
  for(let k=0;k<3;k++)port(368+k*78,176,72,64,19,STYLE.plain);port(259,165,86,34,9.5,STYLE.plain);port(153,177,54,18,7,STYLE.plain);
  for(const g of [-300,-250,-200,-150,-100,-50,-4])port(g+17,133,3.4,20,3.2,STYLE.cab,4.2);
  // Things on roofs
  const crowns=[];for(const b of kept)if(b[7]<1e8&&b[5]>34&&r()<.6){const k=.55+r()*.3,m=.06+r()*.12;crowns.push([b[0],b[1],b[2]*k,b[3]*(r()<.5?k:.9),b[4],b[5]*m+4,b[6],b[7],land.ground(b[0],b[1])+b[5]-.2]);}
  const near=kept.filter(k=>k[7]<1e8&&k[6]<4).sort((a,b)=>Math.hypot(a[0]-1500,a[1]-1500)-Math.hypot(b[0]-1500,b[1]-1500));let n=0;const top=[];
  for(const b of near){if(n>=clutter)break;const [x,z,w,d,a,h,style]=b,y=land.ground(x,z)+h,c=Math.cos(a),s=Math.sin(a),on=(u,v,W,D,H,st)=>{top.push([x+u*c-v*s,z+u*s+v*c,W,D,a,H,st,0,y]);n++;};if(w<8||d<8)continue;
    const low=h<26;if(low&&style<2&&r()<.55)on((r()-.5)*w*.2,(r()-.5)*d*.2,w*(.55+r()*.35),d*(.55+r()*.35),2.4+r(),STYLE.shed);else on((r()-.5)*(w-5),(r()-.5)*(d-5),4+r()*2,4+r()*2,h>40?6:3,STYLE.plain);
    if(r()<.8)on((r()-.5)*(w-3),(r()-.5)*(d-3),2,2,low?4.3:3.4,STYLE.tank);if(!low&&r()<.6)on((r()-.5)*w*.4,(r()-.5)*d*.4,w*.5,d*.5,3.5,STYLE.plain);if(low&&r()<.4)on((r()-.5)*(w-3),(r()-.5)*(d-3),2,2,3.6,STYLE.tank);}
  for(const c of crowns)kept.push(c);const all=kept.concat(top),{order,groups}=byTile(all.length,3,i=>i>=kept.length?2:all[i][5]>=32||Math.max(all[i][2],all[i][3])>70||all[i][7]>1e8?0:1,i=>tileOf(all[i][0],all[i][1]));
  const data=new ArrayBuffer(all.length*16),I=new Int16Array(data),U=new Uint16Array(data),B=new Uint8Array(data);
  order.forEach((i,k)=>{const e=all[i],o=k*8;I[o]=Math.round(clamp(e[0]*2,-32767,32767));I[o+1]=Math.round(clamp(e[1]*2,-32767,32767));I[o+2]=Math.round((e[8]??land.ground(e[0],e[1]))*10);U[o+3]=Math.round(e[5]*10);B[k*16+8]=clamp(Math.round(e[2]),1,255);B[k*16+9]=clamp(Math.round(e[3]),1,255);B[k*16+10]=Math.round(((e[4]/Math.PI%1)+1)%1*256)&255;B[k*16+11]=e[6];for(let q=12;q<16;q++)B[k*16+q]=r()*256;});
  const red=kept.filter(e=>e[5]>62&&e[7]<1e8).map(e=>[e[0],e[1],land.ground(e[0],e[1])+e[5]+2.5,3,140]);
  return {data,count:all.length,groups,supply,red,real:p?Math.min(9529,count):0};
}
/** Cars: Float32 first, count, offset 0..1, speed m/s with the direction as sign; lane 0..1, size, colour, random as bytes. Streets with big lamps get most. */
export function makeCars(streets,n){
  const use=streets.filter(s=>s.drive),sum=[];let t=0;for(const s of use){t+=s.length*(s.big?6:s.length>420?1.6:.35)*(.06+Math.exp(-((s.pts[0]-1500)**2+(s.pts[1]-1800)**2)/3e7));sum.push(t);}
  const r=random(3),a=new Float32Array(n*5),b=new Uint8Array(a.buffer);if(!use.length)return {data:a,count:0};
  for(let i=0;i<n;i++){const w=r()*t;let lo=0,hi=sum.length-1;while(lo<hi){const m=lo+hi>>1;if(sum[m]<w)lo=m+1;else hi=m;}const s=use[lo],o=i*5,k=r();a[o]=s.first;a[o+1]=s.count;a[o+2]=r();a[o+3]=(s.big?9+r()*7:5+r()*5)*(r()<.5?-1:1);b[o*4+16]=(s.big&&r()<.5?1:0)*255;b[o*4+17]=k<.06?2:k<.16?1:0;b[o*4+18]=r()*256;b[o*4+19]=r()*256;}
  return {data:a,count:n};
}
