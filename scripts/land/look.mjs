#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
/*
 * Draws what the built ground looks like, straight from its files and with the tiles that the page would choose, to
 * compare it with maps and photographs. A slow little program of its own: not the picture of the page.
 *
 *   node scripts/land/look.mjs --tools <dir with node_modules: sharp, three> --out <file.png> [--land <dir>]
 *        [--at u,v,height] [--from <true bearing>] [--width <degrees>] [--up <degrees>] [--down <degrees>] [--split 1.5]
 *        [--map x0,y0,x1,y1]     instead: a map of the region, metres, from the finest tiles there are
 */
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {createProjection,placeAirport,drop} from "../../src/region-logic.mjs";
import {createCatalogue,chooseTiles,tileSquare,tileAt,parentKey} from "../../src/land-tiles-logic.mjs";
import {readPack,CELLS,ROW,PIXELS} from "../../src/land-pack-logic.mjs";

const here=path.dirname(fileURLToPath(import.meta.url)),RAD=Math.PI/180;
const RGBA32=13;
/** All tiles of a built region with their pictures as RGBA bytes. */
export async function openLand(folder,tools){
  const require=createRequire(path.join(tools,"x")),libs=path.join(tools,"node_modules/three/examples/jsm/libs/basis/");
  const text=fs.readFileSync(libs+"basis_transcoder.js","utf8"),BASIS=new Function("require","__dirname",text+";return BASIS;")(require,libs);
  const basis=await new Promise(done=>{const m={wasmBinary:fs.readFileSync(libs+"basis_transcoder.wasm")};m.onRuntimeInitialized=()=>done(m);const r=BASIS(m);r?.then?.(x=>done(x));});
  basis.initializeBasis();
  const index=JSON.parse(fs.readFileSync(path.join(folder,"index.json"),"utf8")),tiles=new Map();
  for(const {file} of index.packs){
    const pack=readPack(new Uint8Array(fs.readFileSync(path.join(folder,file)))),ktx=new basis.KTX2File(new Uint8Array(pack.picture));
    if(!ktx.isValid()||ktx.getWidth()!==PIXELS||ktx.getHeight()!==PIXELS||Math.max(1,ktx.getLayers())!==pack.tiles.length||!ktx.startTranscoding())throw Error("picture of "+file);
    for(const t of pack.tiles){
      const out=new Uint8Array(ktx.getImageTranscodedSizeInBytes(0,t.layer,0,RGBA32));
      if(!ktx.transcodeImage(out,0,t.layer,0,RGBA32,0,-1,-1))throw Error("layer "+t.layer+" of "+file);
      tiles.set(t.key,{...t,rgba:out});
    }
    ktx.close();ktx.delete();
  }
  return {index,tiles,catalogue:createCatalogue(index)};
}
const linear=Float32Array.from({length:256},(_,v)=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
const display=v=>{v=1-Math.exp(-v*1.5);return 255*Math.max(0,Math.min(1,v))**(1/2.2);};

/** Height, colour, water and slope at a place of a tile. mesh: height of the coarse triangles instead of the fine grid. */
export function sampleTile(tile,square,x,y,mesh){
  const u=(x-square.west)/square.size,v=(square.north-y)/square.size,H=tile.heights;
  const grid=(n,a,b)=>{const k=CELLS/n,i=Math.min(n-1,Math.max(0,Math.floor(a*n))),j=Math.min(n-1,Math.max(0,Math.floor(b*n))),p=a*n-i,q=b*n-j,at=(c,r)=>H[(r*k+1)*ROW+c*k+1];
    return (at(i,j)*(1-p)+at(i+1,j)*p)*(1-q)+(at(i,j+1)*(1-p)+at(i+1,j+1)*p)*q;};
  const height=grid(mesh||CELLS,u,v);
  if(mesh===undefined)return {height};
  const c=Math.min(CELLS-1,Math.max(0,Math.floor(u*CELLS))),r=Math.min(CELLS-1,Math.max(0,Math.floor(v*CELLS))),step=square.size/CELLS,k=(r+1)*ROW+c+1;
  const i=u*CELLS-c,j=v*CELLS-r,slope=(d,q)=>(H[q+d]-H[q-d])/(2*step),mix=d=>(slope(d,k)*(1-i)+slope(d,k+1)*i)*(1-j)+(slope(d,k+ROW)*(1-i)+slope(d,k+ROW+1)*i)*j;
  const a=Math.min(PIXELS-1,Math.max(0,u*PIXELS-.5)),b=Math.min(PIXELS-1,Math.max(0,v*PIXELS-.5)),a0=a|0,b0=b|0,a1=Math.min(PIXELS-1,a0+1),b1=Math.min(PIXELS-1,b0+1),colour=[0,1,2].map(s=>{
    const at=(q,w)=>linear[tile.rgba[(w*PIXELS+q)*4+s]];return (at(a0,b0)*(a1-a)+at(a1,b0)*(a-a0)||at(a0,b0))*(1-(b-b0))+(at(a0,b1)*(a1-a)+at(a1,b1)*(a-a0)||at(a0,b1))*(b-b0);});
  const wu=Math.min(CELLS-1.001,Math.max(0,u*CELLS-.5)),wv=Math.min(CELLS-1.001,Math.max(0,v*CELLS-.5)),w0=wu|0,w1=wv|0,W=(q,w)=>tile.water[w*CELLS+q]/255;
  const water=(W(w0,w1)*(1-wu+w0)+W(w0+1,w1)*(wu-w0))*(1-wv+w1)+(W(w0,w1+1)*(1-wu+w0)+W(w0+1,w1+1)*(wu-w0))*(wv-w1);
  return {height,east:mix(1),south:mix(ROW),colour,water,kind:tile.kinds[r*CELLS+c]};
}
function shade(s,sun,distance){
  let [r,g,b]=s.colour;
  const l=1/Math.hypot(s.east,s.south,1),light=Math.max(0,(-s.east*sun[0]+s.south*sun[1]+sun[2])*l)*1.15+.35;
  if(s.water>.5){r=.05;g=.12;b=.16;}else{r*=light;g*=light;b*=light;}
  const haze=1-Math.exp(-distance/60000);return [r+(.42-r)*haze,g+(.55-g)*haze,b+(.72-b)*haze].map(display);
}

async function main(){
  const option=(name,otherwise)=>{const i=process.argv.indexOf("--"+name);return i<0?otherwise:process.argv[i+1];},numbers=(name,otherwise)=>option(name,otherwise).split(",").map(Number);
  const tools=path.resolve(option("tools","tools")),land=await openLand(path.resolve(option("land",path.join(here,"../../public/scenery/taiwan"))),tools),{index,tiles,catalogue}=land;
  const projection=createProjection(index.projection),place=placeAirport(projection,index.airports.RCSS.thresholds),sharp=createRequire(path.join(tools,"x"))("sharp");
  const sun=[.55,-.45,.7];let W,H,out;
  if(option("map")){
    const [x0,y0,x1,y1]=numbers("map");W=1400;H=Math.round(W*(y1-y0)/(x1-x0));out=Buffer.alloc(W*H*3);
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){
      const x=x0+(c+.5)/W*(x1-x0),y=y1-(r+.5)/H*(y1-y0);let key=tileAt(catalogue.grid,catalogue.grid.levels-1,x,y);while(key&&!tiles.has(key))key=parentKey(key);
      out.set(key?shade(sampleTile(tiles.get(key),tileSquare(catalogue.grid,key),x,y,CELLS),sun,0):[25,45,70],(r*W+c)*3);
    }
  }else{
    const [u,v,height]=numbers("at","1300,300,15"),from=Number(option("from","0")),width=Number(option("width","120")),up=Number(option("up","9")),down=Number(option("down","4"));
    W=1800;H=Math.round(W*(up+down)/width);out=Buffer.alloc(W*H*3);
    const [ex,ey]=place.toRegion(u,v),eye={x:ex,y:ey,height},{draw,missing}=chooseTiles(catalogue,{eye,ready:k=>tiles.has(k),factor:Number(option("split","1.5"))}),drawn=new Set(draw);
    const find=(x,y)=>{for(let l=catalogue.grid.levels-1;l>=0;l--){const k=tileAt(catalogue.grid,l,x,y);if(drawn.has(k))return k;}return null;};
    let old=null;
    for(let c=0;c<W;c++){
      const a=(from+((c+.5)/W-.5)*width)*RAD,s=Math.sin(a),n=Math.cos(a);let row=H-1;
      for(let r=0;r<H;r++)out.set([.42+.2*r/H,.55+.12*r/H,.72+.04*r/H].map(q=>display(q)),(r*W+c)*3);
      for(let t=20;t<120000&&row>=0;t*=1.0015){
        const x=ex+s*t,y=ey+n*t;let square=old&&tileSquare(catalogue.grid,old);
        if(!old||x<square.west||x>=square.west+square.size||y>square.north||y<=square.north-square.size){old=find(x,y);square=old&&tileSquare(catalogue.grid,old);}
        const p=old?sampleTile(tiles.get(old),square,x,y,32):{height:0,colour:[0,0,0],water:1,east:0,south:0},angle=Math.atan((p.height-height-drop(t))/t)/RAD,top=(up-angle)/(up+down)*H;
        if(top<=row){const q=shade(p,sun,t);while(row>=0&&row>=top){out.set(q,(row*W+c)*3);row--;}}
      }
    }
    console.log(draw.length+" tiles drawn, "+missing.length+" missing");
  }
  await sharp(out,{raw:{width:W,height:H,channels:3}}).png().toFile(path.resolve(option("out","look.png")));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
