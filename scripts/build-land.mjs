#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
/*
 * Offline builder for public/scenery: the ground around an airport, in square tiles from 40 km to 2.5 km.
 *
 *   node scripts/build-land.mjs --tools <dir with node_modules: sharp, ktx2-encoder> --cache <scratch dir>
 *                               --moi <folder with the official 20 m files> [--heights moi|srtm] [--out <dir>]
 *                               [--quality 56]
 *
 * What is built is written in scripts/land/taiwan.json: the grid, the source of the heights, the airports, and from where
 * the ground is seen. Another airport or flight is another entry there. --heights srtm needs no --moi. Behind a proxy
 * set NODE_USE_ENV_PROXY=1.
 *
 * All positions, coasts, rivers, colours and mountains are real data (scripts/land/sources.mjs). Places that cannot be
 * seen from any listed view keep their shape only roughly and lose their detail in colour, which makes them nearly free.
 */
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {createProjection,placeAirport} from "../src/region-logic.mjs";
import {SPLIT,FAR,tileKey,tileSquare,childKeys,parentKey,parseKey} from "../src/land-tiles-logic.mjs";
import {CELLS,ROW,PIXELS,CLASSES,heightCode,toHeights} from "../src/land-pack-logic.mjs";
import {createCache} from "./land/cog.mjs";
import {HEIGHTS,COVER,COLOUR,openCover,openColour} from "./land/sources.mjs";
import {raster,nearest,filter,smooth,clamp,findSea,readCover,buildHeights,buildColour,findSeen,soften,levelWater,COLOUR_GAIN} from "./land/fields.mjs";
import {writePack,createPictureEncoder} from "./land/pack.mjs";
import {CREDITS,highestLand} from "./surroundings.mjs";

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const option=(name,otherwise)=>{const i=process.argv.indexOf("--"+name);return i<0?otherwise:process.argv[i+1];};
const TOOLS=path.resolve(option("tools","tools")),QUALITY=Number(option("quality",56));
const sharp=createRequire(path.join(TOOLS,"x"))("sharp"),cache=createCache(path.resolve(option("cache","cache")));
const REGION=JSON.parse(fs.readFileSync(path.join(repo,"scripts/land/taiwan.json"),"utf8")),{grid}=REGION;
const heights=HEIGHTS[option("heights",REGION.heights)];if(!heights)throw Error("--heights: one of "+Object.keys(HEIGHTS).join(", "));
const OUT=path.resolve(option("out",path.join(repo,"public/scenery",REGION.id)));
/** Eyes below this height above the sea are taken to be at the airport, in or beside the aircraft. */
const GROUND=50;
const say=text=>console.log((process.uptime()|0)+" s  "+text);

const projection=createProjection(REGION.projection);
const airports=Object.entries(REGION.airports).map(([icao,a])=>({icao,...a,place:placeAirport(projection,a.thresholds),elevations:a.elevationsFt.map(f=>f*.3048),highest:icao==="RCSS"?highestLand:null}));
const views=Object.values(REGION.views).map(v=>{const {place}=airports.find(a=>a.icao===v.airport);return v.path.map(([u,v,z])=>[...place.toRegion(u,v),z]);});
const lakes=REGION.lakes.map(({box:[west,south,east,north],level,reach})=>{const a=projection.forward(west,south),b=projection.forward(east,north);return {west:a[0],south:a[1],east:b[0],north:b[1],level,reach};});
/** Every view as places at most 250 m apart. */
const places=views.flatMap(line=>line.slice(1).flatMap((b,i)=>{const a=line[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/250);return Array.from({length:n+1},(_,k)=>a.map((x,j)=>x+(b[j]-x)*k/n));}));

/** Longitudes and latitudes around a rectangle of the region. */
function around({west,north,step,w,h}){
  const p=[0,.5,1].flatMap(a=>[0,.5,1].map(b=>projection.inverse(west+a*w*step,north-b*h*step))),lon=p.map(q=>q[0]),lat=p.map(q=>q[1]);
  return [Math.min(...lon)-.01,Math.min(...lat)-.01,Math.max(...lon)+.01,Math.max(...lat)+.01];
}
const elsewhere=heights===HEIGHTS.srtm?null:HEIGHTS.srtm,used=new Map();
/** The chosen heights and, if they do not reach everywhere, the others. */
const openHeights=(box,step)=>Promise.all([heights,elsewhere].filter(Boolean).map(async source=>{
  const opened=await source.open({cache,sharp,box,step,folder:option("moi"),official:REGION.official});used.set(source,new Set([...used.get(source)||[],...opened.used]));return opened;
}));
const span=(list,i)=>[Math.min(...list.map(p=>p[i])),Math.max(...list.map(p=>p[i]))];

// ---- the whole surroundings at 160 m: where is the sea, and what can be seen
const [xs,ys]=[span(places,0),span(places,1)],reach=FAR+grid.size*1.5;
const wide={step:160,west:Math.floor((xs[0]-reach)/160)*160,north:Math.ceil((ys[1]+reach)/160)*160};
wide.w=Math.ceil((xs[1]+reach-wide.west)/160);wide.h=Math.ceil((wide.north-ys[0]+reach)/160);
const wideBox=around(wide),wideCover=await openCover(cache,{box:wideBox,step:80});
const sea=findSea(wideCover,projection,wide);say("sea found");
const area=readCover(wideCover,sea,projection,wide.west,wide.north,wide.step,wide.w,wide.h);
const relief=buildHeights(await openHeights(wideBox,160),projection,airports,area,wide.west,wide.north,wide.step,wide.w,wide.h);
const seen=findSeen(relief,places.filter((_,i)=>i%2===0),FAR),grounded=findSeen(relief,places.filter(([,,z])=>z<=GROUND+10),FAR);say("views found");
/** 1 where the ground is seen, falling to 0 within about 600 m around. */
const shown=raster(wide.west,wide.north,wide.step,wide.w,wide.h);shown.data=filter(filter(seen.data,wide.w,wide.h,3,"max"),wide.w,wide.h,2,"mean");

// ---- which tiles
const sums=(test)=>{const {w,h}=wide,s=new Uint32Array((w+1)*(h+1));for(let r=0;r<h;r++)for(let c=0,row=0;c<w;c++){row+=test(r*w+c)?1:0;s[(r+1)*(w+1)+c+1]=s[r*(w+1)+c+1]+row;}
  return key=>{const {west,north,size}=tileSquare(grid,key),c=x=>clamp(Math.round((x-wide.west)/wide.step),0,w),r=y=>clamp(Math.round((wide.north-y)/wide.step),0,h),a=c(west),b=c(west+size),t=r(north),d=r(north-size);
    return s[d*(w+1)+b]-s[t*(w+1)+b]-s[d*(w+1)+a]+s[t*(w+1)+a];};};
// One cell more on every side of land: a coast must not end at the edge of a tile that "is only sea".
const shore=filter(area.kind.data.map(v=>v?1:0),wide.w,wide.h,1,"max"),landIn=sums(k=>shore[k]),groundIn=sums(k=>shore[k]&&grounded.data[k]),seenIn=sums(k=>shore[k]&&seen.data[k]);
const levels=Array.from({length:grid.levels},()=>[]),seaTiles=[];
{
  const line=[];for(let c=Math.floor((xs[0]-FAR-grid.west)/grid.size);c<(xs[1]+FAR-grid.west)/grid.size;c++)for(let r=Math.floor((grid.north-ys[1]-FAR)/grid.size);r<(grid.north-ys[0]+FAR)/grid.size;r++)line.push(tileKey(0,c,r));
  while(line.length){
    const key=line.pop(),[l]=parseKey(key),{west,north,size}=tileSquare(grid,key);
    const distance=Math.min(...places.map(([x,y])=>Math.hypot(Math.max(west-x,0,x-west-size),Math.max(north-size-y,0,y-north))));
    if(!l&&distance>FAR)continue;
    if(!landIn(key)){seaTiles.push(key);continue;}
    levels[l].push(key);
    if(l+1<grid.levels&&distance<SPLIT.normal*size*1.08&&(seenIn(key)||distance<6000))line.push(...childKeys(key));
  }
}
say("tiles by level: "+levels.map(l=>l.length).join(" "));

// ---- the contents, one level at a time
const tiles=new Map();
const toByte=v=>{v=clamp(v);return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));};
for(const [level,keys] of levels.entries()){
  if(!keys.length)continue;
  const squares=keys.map(k=>tileSquare(grid,k)),size=grid.size/2**level,step=size/CELLS,margin=Math.max(8,Math.ceil(900/step));
  const west=Math.min(...squares.map(s=>s.west))-margin*step,north=Math.max(...squares.map(s=>s.north))+margin*step;
  const w=Math.round((Math.max(...squares.map(s=>s.west))+size-west)/step)+margin,h=Math.round((north-Math.min(...squares.map(s=>s.north))+size)/step)+margin;
  const box=around({west,north,step,w,h}),cover=readCover(await openCover(cache,{box,step:step/2}),sea,projection,west,north,step,w,h);
  const ground=buildHeights(await openHeights(box,step),projection,airports,cover,west,north,step,w,h),fine=step/2;
  const years=[];for(const y of [2020,2021])years.push(await openColour(cache,y,{box,step:fine}));
  const colour=buildColour(years,cover,ground,projection,west,north,fine,2*w,2*h);
  // What nobody sees becomes smooth and therefore small.
  const calm=(data,W,H,s,radius)=>{const soft=filter(filter(data,W,H,radius,"mean"),W,H,radius,"mean");for(let k=0;k<W*H;k++){const f=sample01(west+(k%W)*s,north-Math.floor(k/W)*s);data[k]=soft[k]+(data[k]-soft[k])*f;}};
  const sample01=(x,y)=>nearest(shown,x,y),before=ground.data.slice();
  calm(ground.data,w,h,step,4);soften(ground,step*.05);levelWater(ground,cover.kind,lakes);
  for(let k=0;k<w*h;k++)if(!before[k])ground.data[k]=0;else ground.data[k]=Math.max(.5,ground.data[k]);
  for(const layer of colour)calm(layer,2*w,2*h,fine,16);
  for(const [n,key] of keys.entries()){
    const c0=Math.round((squares[n].west-west)/step),r0=Math.round((north-squares[n].north)/step),codes=new Int32Array(ROW*ROW),kinds=new Uint8Array(CELLS*CELLS),water=new Uint8Array(CELLS*CELLS),rgba=new Uint8Array(PIXELS*PIXELS*4).fill(255);
        for(let r=0;r<ROW;r++)for(let c=0;c<ROW;c++)codes[r*ROW+c]=heightCode(ground.data[(r0+r-1)*w+c0+c-1],level);
    let low=Infinity,high=-Infinity;for(const z of toHeights(codes,level)){low=Math.min(low,z);high=Math.max(high,z);}
    for(let r=0;r<CELLS;r++)for(let c=0;c<CELLS;c++){const k=(r0+r)*w+c0+c;kinds[r*CELLS+c]=cover.kind.data[k];water[r*CELLS+c]=Math.round(cover.water.data[k]*15);}
    for(let r=0;r<PIXELS;r++)for(let c=0;c<PIXELS;c++){const k=(2*r0+r)*2*w+2*c0+c;for(let s=0;s<3;s++)rgba[(r*PIXELS+c)*4+s]=toByte(colour[s][k]);}
    tiles.set(key,{key,low:Math.floor(low),high:Math.ceil(high),codes,kinds,water,rgba,fromAir:!groundIn(key)});
  }
  say("level "+level+": "+keys.length+" tiles, raster "+w+" × "+h);
}

// ---- files: the two coarse levels together, then the quarters and their quarters of every 20 km tile, then the finest
const groups=new Map(),put=(name,key)=>groups.set(name,[...groups.get(name)||[],key]);
for(const key of tiles.keys()){
  const [l]=parseKey(key);
  put(l<2?"base":l<4?"middle-"+(l===2?parentKey(key):parentKey(parentKey(key))):"near-"+parentKey(parentKey(key)),key);
}
const encode=await createPictureEncoder(TOOLS),packs=[],written=[];let ground=0,picture=0;
fs.mkdirSync(OUT,{recursive:true});for(const f of fs.readdirSync(OUT))if(/\.land$|^index\.json$|^NOTICE\.txt$/.test(f))fs.rmSync(path.join(OUT,f));
for(const [name,keys] of groups){
  const list=keys.map(k=>tiles.get(k)),pack=writePack(REGION.id,list,encode(list.map(t=>t.rgba),PIXELS,QUALITY));
  const sha256=createHash("sha256").update(pack.bytes).digest("hex"),file=name.replaceAll("/","-")+"."+sha256.slice(0,10)+".land";
  fs.writeFileSync(path.join(OUT,file),pack.bytes);ground+=pack.ground;picture+=pack.picture;
  packs.push({file,bytes:pack.bytes.length,sha256,tiles:list.map(t=>[t.key,t.low,t.high,...t.fromAir?[1]:[]])});written.push(name+" "+list.length+" tiles "+(pack.bytes.length/1000).toFixed(0)+" kB");
}
const named=(s,area)=>({...credit(s),area,used:[...used.get(s)].sort()});
const credit=({id,name,licence,url,attribution,changes})=>({id,name,licence,url,attribution,changes});
const index={
  version:1,region:REGION.id,projection:REGION.projection,grid:{...grid,far:FAR,split:SPLIT.normal,ground:GROUND},colourGain:COLOUR_GAIN,classes:CLASSES,
  airports:Object.fromEntries(airports.map(a=>[a.icao,{name:a.name,thresholds:a.thresholds,elevations:a.elevations.map(e=>+e.toFixed(3)),flat:a.flat,source:a.source}])),
  sources:{
    heights:named(heights,elsewhere?REGION.official.area:"全部範圍"),...elsewhere&&{heightsElsewhere:named(elsewhere,"上列以外的範圍，在邊緣約 400 公尺內平順相接")},
    cover:credit(COVER),colour:credit(COLOUR)},
  packs,sea:seaTiles.filter(k=>!parentKey(k)||tiles.has(parentKey(k)))
};
fs.writeFileSync(path.join(OUT,"index.json"),JSON.stringify(index).replaceAll('},{"file"','},\n{"file"')+"\n");
const paragraph=(title,s)=>title+"\n   "+[s.name,s.url,"授權／Licence: "+s.licence,s.attribution,...s.area?["範圍／Area: "+s.area]:[],...s.used?["使用的檔案／Files used: "+s.used.join(", ")]:[],"變更／Changes: "+s.changes].join("\n   ")+"\n";
fs.writeFileSync(path.join(OUT,"NOTICE.txt"),`臺北松山周圍的地面：來源、授權與限制
Ground around Taipei Songshan: sources, licences and limits

These files are written by scripts/build-land.mjs, this one included, from public data. They are for illustration only:
not a survey, not an aeronautical chart, not for navigation or training credit.

${paragraph("1. 高程 Heights",index.sources.heights)}
${elsewhere?paragraph("1a. 高程，上列資料沒有涵蓋的地方 Heights where the data above end",index.sources.heightsElsewhere)+"\n":""}${paragraph("2. 土地類別、海岸與河道 Land classes, coast and rivers",index.sources.cover)}
${paragraph("3. 地表顏色 Colours of the ground",index.sources.colour)}
4. 機場 Airport
   Threshold positions and elevations: Taiwan eAIP, RCSS AD 2.12, https://ais.caa.gov.tw/eaip/ (facts only). The outline of
   the level area around the runway is our own choice, and so is the straight slope between the two thresholds.
   Below National Freeway 1 the ground is cut by rule to at most 4.6 m, because the scenery shows its embankment as a mesh.
   Where the motorway runs comes from:
${CREDITS.filter(c=>[73232,95016].includes(c.id)).map(c=>"   "+c.attribution).join("\n")}

5. 不是真實的部分 Not real
   ${elsewhere?"Where the heights are SRTM, roofs":"Roofs"}, trees and radar noise are taken off the plain by rule, not by
   survey. The finest roughness of all heights is smoothed. Rivers and lakes are made level, and two reservoirs, whose
   water is uneven in the sources, got one level each (scripts/land/taiwan.json). Places that cannot be seen between
   the airport and 3000 ft after take-off are kept only roughly. No OpenStreetMap or Google data were used.

The scripts and this selection of data: GPL-2.0-only, licence text in public/assets/a320/LICENSE.txt. The data above keep
the terms named there, which allow this use with attribution.
`);
say(written.join("\n   "));
say("read "+([...cache.log.values()].reduce((s,v)=>s+v.bytes,0)/1e6).toFixed(0)+" MB of sources; wrote "+(packs.reduce((s,p)=>s+p.bytes,0)/1e6).toFixed(2)+" MB in "+packs.length+
  " files (ground "+(ground/1e6).toFixed(2)+", pictures "+(picture/1e6).toFixed(2)+")");
