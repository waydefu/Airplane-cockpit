// SPDX-License-Identifier: GPL-2.0-only
// What the graphics card gets of the real ground: slopes, cover and patterns, and where the stand lies on it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {readPack,CELLS,ROW,CLASSES} from "../src/land-pack-logic.mjs";
import {prepareSurface,MESH,GRIDS,STEP,LOWEST,SHADE} from "../src/land-surface-logic.mjs";
import {createDetail,PERIOD,SIZE} from "../src/land-detail-logic.mjs";
import {LAND_TIERS,LAYERS,FADE_S,tileMesh} from "../src/land-mesh-logic.mjs";
import {TURF_ON} from "../src/grass.mjs";
import {placeStand} from "../src/stand-logic.mjs";
import {STAND,directionFromBearing} from "../src/environment-logic.mjs";
import {createProjection,placeAirport} from "../src/region-logic.mjs";

const near=(a,b,by,what="")=>assert.ok(Math.abs(a-b)<=by,what+" "+a+" instead of "+b);
const folder=new URL("../public/scenery/taiwan/",import.meta.url),index=JSON.parse(fs.readFileSync(new URL("index.json",folder)));
/** A tile made up from height(column, row) in cells and one land class. */
const made=(height,name="grass",wet=0)=>({
  heights:Float32Array.from({length:ROW*ROW},(_,k)=>height(k%ROW-1,Math.floor(k/ROW)-1)),
  kinds:new Uint8Array(CELLS*CELLS).fill(CLASSES.indexOf(name)),water:new Uint8Array(CELLS*CELLS).fill(wet)
});
const slope=(s,c,r)=>[0,1].map(i=>s.surface[0][4*(r*CELLS+c)+i]/127.5-1),metres=h=>h*STEP+LOWEST;

test("slopes point away from the hill, towards the east and the south",()=>{
  const size=CELLS*20;
  let s=prepareSurface(made(c=>c*20),size),[e,n]=slope(s,40,40); // rises to the east by 45 degrees: faces west
  near(e,-Math.SQRT1_2,.01);near(n,0,.01);
  s=prepareSurface(made((c,r)=>-r*20),size);[e,n]=slope(s,3,90); // falls to the south: faces south
  near(e,0,.01);near(n,Math.SQRT1_2,.01);
  s=prepareSurface(made(()=>7),size);assert.deepEqual(s.errors,[0,0,0]);assert.ok(s.mesh.every(h=>metres(h)===7));
});
test("a mesh is only as coarse as its error says",()=>{
  const bumpy=made((c,r)=>30*Math.sin(c*.4)*Math.cos(r*.3)),{mesh,errors}=prepareSurface(bumpy,2560);
  assert.equal(errors.length,GRIDS.length);assert.ok(errors[0]>errors[1]&&errors[1]>errors[2]&&errors[2]>0,String(errors));
  assert.equal(mesh.length,MESH*MESH);near(metres(mesh[MESH+1]),bumpy.heights[3*ROW+3],STEP/2); // every second height
});
test("cover keeps classes and water apart, and every smaller picture is their mean",()=>{
  const read=(s,k,level=0)=>[...s.surface[level].subarray(4*k+2,4*k+4)],wood=prepareSurface(made(()=>5,"trees"),2560),town=prepareSurface(made(()=>5,"built"),2560),sea=prepareSurface(made(()=>0,"sea",255),2560);
  assert.deepEqual(read(wood,0),[255,0]);assert.deepEqual(read(town,9),[0,0]);assert.deepEqual(read(sea,0),[128,255]);
  for(const s of [wood,town,sea]){
    assert.deepEqual(s.surface.map(l=>l.length),[128,64,32,16,8,4,2,1].map(n=>4*n*n));
    assert.deepEqual(read(s,0,7),read(s,0));
  }
  // The bottom of a gorge sees little of the sky, but is never taken for water, which begins at one half.
  const gorge=prepareSurface(made(c=>Math.abs(c-60)*40),2560),deep=Math.max(...gorge.surface[0].filter((_,k)=>k%4===3));
  assert.ok(deep>30&&deep<=256*SHADE,String(deep));
});
test("neighbouring tiles of the shipped ground have the same mesh along their common edge",()=>{
  const tiles=new Map();
  for(const {file} of index.packs.filter(p=>/^near|^middle-1-8/.test(p.file)).slice(0,8))for(const t of readPack(new Uint8Array(fs.readFileSync(new URL(file,folder)))).tiles)
    tiles.set(t.key,prepareSurface(t,index.grid.size/2**Number(t.key[0])));
  let pairs=0;
  for(const [key,{mesh}] of tiles){
    const [l,c,r]=key.split("/").map(Number),east=tiles.get([l,c+1,r].join("/"))?.mesh;if(!east)continue;pairs++;
    for(let i=0;i<MESH;i++)assert.equal(mesh[i*MESH+MESH-1],east[i*MESH],key);
  }
  assert.ok(pairs>20,String(pairs));
});
test("meshes face up and have a skirt all around, so that no gap shows between fine and coarse",()=>{
  for(const n of GRIDS){
    const {at,index,triangles}=tileMesh(n),point=i=>at.slice(3*i,3*i+3),sides={west:0,east:0,north:0,south:0};let flat=0;
    assert.equal(index.length,3*triangles);assert.equal(triangles,2*n*n+8*n);
    for(let t=0;t<index.length;t+=3){
      const [a,b,c]=[0,1,2].map(i=>point(index[t+i]));
      if(![a,b,c].some(p=>p[1])){flat++;assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0,"seen from above");continue;}
      for(const [side,axis,edge] of [["west",0,0],["east",0,1],["north",2,0],["south",2,1]])if([a,b,c].every(p=>p[axis]===edge)){
        const way=2-axis,low=Math.min(a[way],b[way],c[way]),high=Math.max(a[way],b[way],c[way]),tall=Math.max(a[1],b[1],c[1]);sides[side]+=(high-low)*tall/2;
      }
    }
    assert.equal(flat,2*n*n);for(const side in sides)near(sides[side],1,1e-9,"skirt in the "+side);
  }
});
test("the ground keeps to its budget",()=>{
  // docs/ARCHITECTURE.zh-TW.md has the same numbers. All are calculated: no phone was measured.
  assert.deepEqual(Object.values(LAND_TIERS).map(t=>[t.split,t.triangles]),[[1.25,50000],[1.5,75000],[1.5,150000]]);assert.equal(FADE_S,.5);
  const chain=n=>n*4/3,bytes=LAYERS*(MESH*MESH*2+chain(CELLS*CELLS*4)+chain(256*256/2));assert.ok(bytes<22.5e6,(bytes/1e6).toFixed(1)+" MB on the graphics card");
  // Pictures looked at for a point on land: colour, surface, pattern twice, and its shadow by day or the lamps at night.
  const text=fs.readFileSync(new URL("../src/land-shaders.mjs",import.meta.url),"utf8"),ground=text.slice(text.indexOf("LAND_FS="),text.indexOf("SEA_VS=")),land=ground.slice(ground.indexOf("void main"));assert.equal(land.match(/texture(2D|Lod|Grad)?\(/g).length,6);
  // What a point costs follows from the byte for its cover, as the shader reads it: trees 255, houses 0, neither 128, which is a little more than a half.
  const limit=(before,after)=>{const m=land.match(new RegExp(before+"([.\\d]+)"+after));assert.ok(m,before);return +m[1];};
  const some=limit("if\\(uSunDir\\.y>0\\.&&trees\\+houses>","\\)\\{vec4 e=textureLod"),most=limit("if\\(mown<","\\)fine=textureLod"),least=limit("if\\(mown>","\\)a=mix\\(a,turf\\(");
  assert.match(land,/float trees=max\(0\.,ground\.b\*2\.-1\.\),houses=max\(0\.,1\.-ground\.b\*2\.\)/);assert.match(land,/rest=\(1\.-trees-houses\)/);assert.match(land,/if\(uLamp>0\.\)\{[^{}]*if\(houses\+town>0\.\)lamps=texture2D\(/);
  const inTurf=TURF_ON.match(/texture(2D|Lod|Grad)?\(/g).length;assert.equal(land.match(/turf\(/g).length,1);
  // town: 0 on the airfield to 1 forty metres outside it. lawn: 1 within the fence, 0 beyond it.
  const looks=(byte,town,day,lamps,lawn=1)=>{const b=byte/255*2-1,trees=Math.max(0,b),houses=town*Math.max(0,-b),mown=(1-town)*lawn*(1-trees-houses);return 3+(day&&trees+houses>some)+(mown<most)+(mown>least?inTurf:0)+(lamps&&houses+town>0);};
  const coverOf=name=>prepareSurface(made(()=>0,name)).surface[0][2],open=coverOf("grass"),forest=coverOf("trees"),built=coverOf("built");
  assert.equal(looks(open,0,1,0),5,"open grass by day");assert.equal(looks(open,0,0,1),5,"and at night");assert.equal(looks(open,0,1,1),5);
  for(const byte of [forest,built,open])for(const [day,lamps] of [[1,0],[0,1],[1,1]])assert.ok(looks(byte,1,day,lamps)<=6,"no more than before outside the airport");
  let worst=0;for(let byte=0;byte<256;byte++)for(const town of [0,.5,1])for(const lawn of [0,.5,1])for(const [day,lamps] of [[1,0],[0,1],[1,1]])worst=Math.max(worst,looks(byte,town,day,lamps,lawn));
  assert.ok(looks(open,0,1,1,0)<=5,"no more beyond the fence");
  assert.equal(worst,8,"where the airfield ends among trees, at dusk");
  // The sea between the tiles lies below them everywhere, and more so far away.
  const [,deep,slope]=text.match(/uGroundY-far\*far\*[^;]*?\*1e-6([+-]\d+\.)([+-])far\*\.0004,/);assert.ok(+deep<0&&slope==="-");
  assert.match(fs.readFileSync(new URL("../src/environment.mjs",import.meta.url),"utf8"),/^const REAL_GROUND=true;$/m);
});
test("patterns have no seam, keep the mean brightness and fit into every tile",()=>{
  assert.equal(index.grid.size/2**(index.grid.levels-1)%PERIOD,0);
  const {relief,lamps}=createDetail(),mean=(d,c)=>{let s=0;for(let k=c;k<d.length;k+=4)s+=d[k];return s/(SIZE*SIZE);};
  near(mean(relief,2),128,6,"roofs");near(mean(relief,3),128,6,"soil");assert.ok(mean(lamps,0)>mean(lamps,2)&&mean(lamps,0)>.8,"warm lamps");
  const step=(at,to)=>{let s=0;for(let i=0;i<SIZE;i++)s+=Math.abs(relief[4*(i*SIZE+at)+3]-relief[4*(i*SIZE+to)+3]);return s/SIZE;};
  assert.ok(step(SIZE-1,0)<step(100,101)*1.6,"the right edge goes on at the left");
});
test("the stand lies on the airport and the world is turned the right way round",()=>{
  const p=placeStand(index),projection=createProjection(index.projection),airport=placeAirport(projection,index.airports.RCSS.thresholds),[u,v]=airport.fromRegion(p.x,p.y);
  near(u,1302.5+STAND.along,12,"along");near(v,STAND.right,12,"right");near(p.apron,4.1,.05);near(p.height+STAND.groundY,p.apron,1e-9);
  near(Math.hypot(...p.east),1,1e-9);const [x,,z]=directionFromBearing(90,0);near(p.east[0],x,.002);near(p.east[1],z,.002);
});
