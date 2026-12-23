// SPDX-License-Identifier: GPL-2.0-only
// The public data that the ground is made from. Every source says who made it, under which terms and what has to be
// written next to it; the builder copies that into the index file. Only sources listed here may be used:
// tests/land-data.test.mjs refuses any other, above all Copernicus GLO-30, EOX pictures, OpenStreetMap and Google.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createProjection} from "../../src/region-logic.mjs";
import {openCog} from "./cog.mjs";
const RAD=Math.PI/180;

/**
 * `"heights"` in scripts/land/taiwan.json chooses, or `scripts/build-land.mjs --heights <name>`; nothing else has to
 * change. Where the chosen source has no data (NaN), SRTM takes over, joined smoothly, and the list of sources names both.
 */
export const HEIGHTS={
  srtm:{
    id:"srtm",name:"SRTM 1 Arc-Second，空缺處為 GMTED2010 與 ETOPO1，經 Terrain Tiles（AWS Open Data）",licence:"公有領域（美國政府資料）",
    url:"https://registry.opendata.aws/terrain-tiles/",
    attribution:"SRTM (NASA/NGA/USGS) and GMTED2010 terrain data courtesy of the U.S. Geological Survey. ETOPO1: U.S. National Oceanic and "+
      "Atmospheric Administration (NOAA), https://doi.org/10.7289/V5C8276M. Terrain Tiles by Mapzen/Tilezen, hosted on AWS Open Data.",
    changes:"重新投影、取樣到各級網格；清除海面、除去孤立的錯誤尖峰與坑洞、壓低市區屋頂高度與平地河面並使水面平整、壓平機場、除去最細的起伏、量化與壓縮",
    allowed:/^(srtm|gmted|etopo1)\//,
    /** What the credit must say for the files that were really used. */
    credits:{srtm:["SRTM","U.S. Geological Survey"],gmted:["GMTED2010","U.S. Geological Survey"],etopo1:["ETOPO1","National Oceanic and Atmospheric Administration"]},
    open:openTerrarium
  },
  moi:{
    id:"moi",name:"內政部 2026 年版全臺灣 20 公尺網格數值地形模型 DTM",licence:"政府資料開放授權條款－第1版（Open Government Data License, version 1.0）",
    url:"https://data.gov.tw/dataset/178729",
    attribution:"內政部，2026，2026年版全臺灣20公尺網格數值地形模型DTM資料。此開放資料依政府資料開放授權條款（Open Government Data License）"+
      "進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license",
    changes:"與其他高程資料在邊緣平順相接；重新投影、取樣到各級網格；清除海面、壓低平地河面並使水面平整、壓平機場、除去最細的起伏、量化與壓縮",
    open:openMoi
  }
};
export const COVER={
  id:"worldcover",name:"ESA WorldCover 10 m 2021 v200",licence:"CC BY 4.0",url:"https://esa-worldcover.org/en/data-access",
  attribution:"© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. https://doi.org/10.5281/zenodo.7254221",
  changes:"重新投影、合併類別、分出海與內陸水面、降低解析度"
};
export const COLOUR={
  id:"worldcover-s2",name:"ESA WorldCover Sentinel-2 RGBNIR 年度合成圖 2020、2021",licence:"CC BY 4.0",url:"https://esa-worldcover.org/en/data-access",
  attribution:"© ESA WorldCover project 2020, 2021 / Contains modified Copernicus Sentinel data (2020, 2021) processed by ESA WorldCover consortium. https://doi.org/10.5281/zenodo.5571936 https://doi.org/10.5281/zenodo.7254221",
  changes:"兩年中取較清澈者合併、填滿水面、調整明暗、降低解析度與壓縮"
};

/** Bilinear value of a raster at a place given in pixels, the middle of the first pixel being 0. */
const between=(a,w,h,x,y)=>{
  x=Math.min(Math.max(x,0),w-1.0001);y=Math.min(Math.max(y,0),h-1.0001);const i=x|0,j=y|0,u=x-i,v=y-j,k=j*w+i;
  return (a[k]*(1-u)+a[k+1]*u)*(1-v)+(a[k+w]*(1-u)+a[k+w+1]*u)*v;
};

/**
 * The coarser terrarium tiles hold a few needles of several hundred metres where there is flat ground or water, one in the
 * harbour of Keelung, and holes down to the sea in the mountains, one at the reservoir of Shihmen. No slope is that
 * steep: what stands out, up or down, around such a step becomes the middle value of its surroundings.
 * a: heights, w wide and h high, pixel: metres. Returns how many places were changed.
 */
export function pullNeedles(a,w,h,pixel){return pull(a,w,h,pixel,1)+pull(a,w,h,pixel,-1);}
function pull(a,w,h,pixel,sign){
  const near=new Set(),R=3;
  for(let r=1;r<h-1;r++)for(let c=1;c<w-1;c++){
    const k=r*w+c;if(Math.max(...[k-1,k+1,k-w,k+w].map(n=>sign*(a[k]-a[n])))<Math.max(80,2.2*pixel))continue;
    for(let j=Math.max(0,r-R);j<=Math.min(h-1,r+R);j++)for(let i=Math.max(0,c-R);i<=Math.min(w-1,c+R);i++)near.add(j*w+i);
  }
  const better=[];
  for(const k of near){
    const r=Math.floor(k/w),c=k%w,all=[];
    for(let j=Math.max(0,r-R-1);j<=Math.min(h-1,r+R+1);j++)for(let i=Math.max(0,c-R-1);i<=Math.min(w-1,c+R+1);i++)all.push(a[j*w+i]);
    const middle=all.sort((p,q)=>p-q)[all.length>>1];if(sign*(a[k]-middle)>Math.max(40,.9*pixel))better.push([k,middle]);
  }
  for(const [k,z] of better)a[k]=z;
  return better.length;
}

/** Heights from the "terrarium" tiles: at(lon,lat) in metres, for places inside the box, at about `step` metres. */
async function openTerrarium({cache,sharp,box:[west,south,east,north],step}){
  // The finest tiles only repeat the 30 m data; level 13 has 17 m pixels here.
  const zoom=Math.min(13,Math.max(9,Math.ceil(Math.log2(40075017*Math.cos((south+north)/2*RAD)/256/step)-.35))),n=2**zoom,S=256;
  const px=lon=>(lon+180)/360*n*S-.5,py=lat=>(1-Math.asinh(Math.tan(lat*RAD))/Math.PI)/2*n*S-.5;
  const x0=Math.floor(px(west)/S-.01),x1=Math.floor(px(east)/S+.01),y0=Math.floor(py(north)/S-.01),y1=Math.floor(py(south)/S+.01),w=(x1-x0+1)*S,h=(y1-y0+1)*S;
  const a=new Float32Array(w*h),jobs=[],used=new Set();let next=0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)jobs.push([x,y]);
  await Promise.all(Array.from({length:12},async()=>{
    while(next<jobs.length){
      const [x,y]=jobs[next++],{bytes,info}=await cache.file(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`);
      for(const s of (info.sources||"unknown").split(","))used.add(s.trim());
      const {data,info:{channels:c}}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
      for(let r=0;r<S;r++)for(let q=0;q<S;q++){const p=(r*S+q)*c;a[((y-y0)*S+r)*w+(x-x0)*S+q]=data[p]*256+data[p+1]+data[p+2]/256-32768;}
    }
  }));
  for(const s of used)if(!HEIGHTS.srtm.allowed.test(s))throw Error("height tiles made from a source that was not reviewed: "+s);
  const pixel=40075017*Math.cos((south+north)/2*RAD)/n/S,pulled=pullNeedles(a,w,h,pixel);if(pulled)console.log("   zoom "+zoom+": "+pulled+" needles and holes pulled");
  return {at:(lon,lat)=>between(a,w,h,px(lon)-x0*S,py(lat)-y0*S),pixel,used:[...used].sort(),surface:true};
}

/**
 * Heights of the bare ground from the official files of the Ministry of the Interior, which somebody has to download into
 * a folder (docs/ARCHITECTURE.zh-TW.md says how): one text file for every sheet of the map 1:5000, "x y height" on every
 * line, x and y in metres of TWD97 / TM2 zone 121, 20 m apart, heights in TWVD2001.
 * official (scripts/land/taiwan.json): the maps whose sheets are wanted, by the first five digits of their numbers, how
 * many sheets that are and the checksum of their contents, so that nobody builds from other files without noticing.
 */
let opened=null;
async function openMoi({folder,official={},step=0}){
  if(!folder)throw Error("--moi <folder with the official 20 m files> is missing");
  const twd=createProjection({lon0:121,scale:.9999,x0:250000}),STEP=20;
  /** Heights of a grid kept in blocks of 256 × 256: at(column, row), NaN where there are none. */
  const grid=blocks=>({blocks,at:(c,r)=>blocks.get((c>>8)+"/"+(r>>8))?.[(r&255)*256+(c&255)]??NaN});
  if(opened?.folder!==folder){
    // Neighbouring sheets share some places, which differ by 0.1 mm: always in the same order, whatever the disk says.
    const cells=new Map(),sum=createHash("sha256"),wanted=f=>/\.grd$/i.test(f)&&(!official.maps||official.maps.includes(path.basename(f).slice(0,5)));
    const files=fs.readdirSync(folder,{recursive:true}).filter(wanted).sort((a,b)=>path.basename(a)<path.basename(b)?-1:1);
    if(!files.length)throw Error("no height files (*.grd) in "+folder);
    for(const f of files){
      const text=fs.readFileSync(path.join(folder,f),"latin1");sum.update(path.basename(f)+"\n"+text);
      for(const line of text.split("\n")){
        const [x,y,z]=line.trim().split(/\s+/).map(Number);if(!(x>1e5&&y>2e6&&z>-100&&z<4100))continue;
        const c=Math.round(x/STEP),r=Math.round(y/STEP),block=(c>>8)+"/"+(r>>8);
        if(!cells.has(block))cells.set(block,new Float32Array(65536).fill(NaN));
        cells.get(block)[(r&255)*256+(c&255)]=z;
      }
    }
    const sha256=sum.digest("hex");
    if(official.sheets&&(files.length!==official.sheets||sha256!==official.sha256))
      throw Error("other height files than the reviewed ones: "+files.length+" sheets, "+sha256+"; look at them, then change scripts/land/taiwan.json");
    opened={folder,used:[files.length+" 幅，內容 SHA-256 "+sha256,...official.packages||[]],grids:[grid(cells)]};
  }
  // For wide cells, means of 2 × 2, 4 × 4 … heights: at least two of them across a cell. Half of the four are enough.
  let level=0;while(STEP*2**(level+2)<=step)level++;
  while(opened.grids.length<=level){
    const {blocks,at}=opened.grids.at(-1),wider=new Map();
    for(const name of blocks.keys()){
      const [i,j]=name.split("/").map(v=>v>>1);if(wider.has(i+"/"+j))continue;
      const block=new Float32Array(65536);wider.set(i+"/"+j,block);
      for(let r=0;r<256;r++)for(let c=0;c<256;c++){
        let sum=0,n=0;for(let q=0;q<4;q++){const z=at((i*256+c)*2+(q&1),(j*256+r)*2+(q>>1));if(z===z){sum+=z;n++;}}
        block[r*256+c]=n>1?sum/n:NaN;
      }
    }
    opened.grids.push(grid(wider));
  }
  const {used}=opened,sheets=opened.grids[level],pixel=STEP*2**level,middle=(2**level-1)/2;
  return {at(lon,lat){
    const [x,y]=twd.forward(lon,lat),u=(x/STEP-middle)/2**level,v=(y/STEP-middle)/2**level,c=Math.floor(u),r=Math.floor(v),a=u-c,b=v-r;let sum=0,weight=0;
    for(const [i,j,w] of [[0,0,(1-a)*(1-b)],[1,0,a*(1-b)],[0,1,(1-a)*b],[1,1,a*b]]){const z=sheets.at(c+i,r+j);if(z===z){sum+=z*w;weight+=w;}}
    return weight>.499?sum/weight:NaN; // no data: beyond the sheets, and mostly at sea
  },pixel,used,surface:false};
}

const tag=(lat,lon)=>"N"+String(lat).padStart(2,"0")+"E"+String(lon).padStart(3,"0");
/** One of the WorldCover pictures around a box, put together from its files of `degrees` size, near `step` metres a pixel. */
async function openPieces(cache,address,degrees,{box:[west,south,east,north],step,samples}){
  const pieces=[];
  for(let la=Math.floor(south/degrees)*degrees;la<north;la+=degrees)for(let lo=Math.floor(west/degrees)*degrees;lo<east;lo+=degrees){
    let file;try{file=await openCog(cache,address(la,lo));}catch(error){if(error.missing)continue;throw error;}
    let level=0;while(level+1<file.levels.length&&file.levels[level+1].step*111000<=step*1.3)level++;
    const {step:d,width,height}=file.levels[level];
    const x0=Math.max(0,Math.floor((west-file.west)/d)-2),x1=Math.min(width,Math.ceil((east-file.west)/d)+2),y0=Math.max(0,Math.floor((file.north-north)/d)-2),y1=Math.min(height,Math.ceil((file.north-south)/d)+2);
    if(x1<=x0||y1<=y0)continue;
    pieces.push({la,lo,d,x0,y0,w:x1-x0,h:y1-y0,west:file.west,north:file.north,data:await file.window(level,x0,y0,x1-x0,y1-y0)});
  }
  const find=(lon,lat)=>pieces.find(p=>lon>=p.lo&&lon<p.lo+degrees&&lat>=p.la&&lat<p.la+degrees);
  return {
    pixel:pieces[0].d*111000,
    /** Position in the file that holds a place: [data, offset of its first sample] of the pixel, or null outside. */
    near(lon,lat){
      const p=find(lon,lat);if(!p)return null;
      const x=Math.floor((lon-p.west)/p.d)-p.x0,y=Math.floor((p.north-lat)/p.d)-p.y0;
      return x<0||y<0||x>=p.w||y>=p.h?null:[p.data,(y*p.w+x)*samples];
    },
    /** Bilinear samples into `out`; false outside the files or where the picture is empty. */
    smooth(lon,lat,out){
      const p=find(lon,lat);if(!p)return false;
      const x=Math.min(Math.max((lon-p.west)/p.d-p.x0-.5,0),p.w-1.0001),y=Math.min(Math.max((p.north-lat)/p.d-p.y0-.5,0),p.h-1.0001),i=x|0,j=y|0,a=x-i,b=y-j,k=(j*p.w+i)*samples,down=p.w*samples;
      let full=true;
      for(let s=0;s<samples;s++){
        const n=p.data[k+s],o=p.data[k+samples+s],q=p.data[k+down+s],r=p.data[k+down+samples+s];if(!n||!o||!q||!r)full=false;
        out[s]=(n*(1-a)+o*a)*(1-b)+(q*(1-a)+r*a)*b;
      }
      return full;
    }
  };
}
/** Land classes, numbers of WorldCover: 10 trees, 20 shrubs, 30 grass, 40 crops, 50 built, 60 bare, 80 water, 90 wetland, 95 mangroves. */
export const openCover=(cache,want)=>openPieces(cache,(la,lo)=>`https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${tag(la,lo)}_Map.tif`,3,{...want,samples:1});
/** Red, green, blue and near infrared of one year; ground reflectance × 10,000. */
export const openColour=(cache,year,want)=>openPieces(cache,
  (la,lo)=>`https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/${year}/${tag(la,lo).slice(0,3)}/ESA_WorldCover_10m_${year}_${year===2020?"v100":"v200"}_${tag(la,lo)}_S2RGBNIR.tif`,1,{...want,samples:4});
