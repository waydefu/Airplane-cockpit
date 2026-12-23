// SPDX-License-Identifier: GPL-2.0-only
// The built ground around Songshan (public/scenery/taiwan): complete, unbroken, properly credited, and where it should be.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {createProjection,placeAirport,drop} from "../src/region-logic.mjs";
import {FAR,SPLIT,parseKey,tileSquare,tileAt,parentKey,createCatalogue,chooseTiles,tileDistance} from "../src/land-tiles-logic.mjs";
import {readPack,ROW,CELLS,PIXELS,CLASSES} from "../src/land-pack-logic.mjs";
import {createGroundHeight} from "../src/ground-height-logic.mjs";
import {LAND_TIERS,LAYERS} from "../src/land-mesh-logic.mjs";
import {SEA_COLOUR} from "../src/land-surface-logic.mjs";
import {HEIGHTS} from "../scripts/land/sources.mjs";
import {MOTORWAY,toWater,valueAt} from "../scripts/surroundings.mjs";

const folder=new URL(process.env.LAND_FOLDER?"file://"+process.env.LAND_FOLDER+"/":"../public/scenery/taiwan/",import.meta.url),read=name=>fs.readFileSync(new URL(name,folder));
const text=read("index.json").toString(),index=JSON.parse(text),catalogue=createCatalogue(index),{grid}=index;
const tiles=new Map(index.packs.flatMap(p=>readPack(new Uint8Array(read(p.file))).tiles.map(t=>[t.key,t])));
const projection=createProjection(index.projection),RCSS=index.airports.RCSS,place=placeAirport(projection,RCSS.thresholds),near=(a,b,limit,what)=>assert.ok(Math.abs(a-b)<=limit,`${what}: ${a} is not ${b} ± ${limit}`);
const at=createGroundHeight({index,projection,catalogue,tile:k=>tiles.get(k)}),ground=(lat,lon)=>at(...projection.forward(lon,lat));
const pixel=(lat,lon)=>{const [x,y]=projection.forward(lon,lat);let key=tileAt(grid,4,x,y);while(key&&!tiles.has(key)){if(catalogue.state(key)==="sea")return "sea";key=parentKey(key);}
  const t=tiles.get(key),q=tileSquare(grid,key);return CLASSES[t.kinds[Math.floor((q.north-y)/q.size*CELLS)*CELLS+Math.floor((x-q.west)/q.size*CELLS)]];};
/** From the stand along the runway and up to 3000 ft, at the slowest and the fastest climb. */
const flight=[];for(let u=-300;u<=15000;u+=500)for(const slope of [.07,.15])flight.push({x:place.toRegion(u,0)[0],y:place.toRegion(u,0)[1],height:Math.min(930,9+Math.max(0,u-1500)*slope)});

test("every file is the one in the list, and nothing else lies there",()=>{
  for(const p of index.packs){const b=read(p.file);assert.equal(b.length,p.bytes);assert.equal(createHash("sha256").update(b).digest("hex"),p.sha256);assert.ok(p.file.includes(p.sha256.slice(0,10)));}
  assert.deepEqual(fs.readdirSync(folder).sort(),["NOTICE.txt","index.json",...index.packs.map(p=>p.file)].sort());
  const total=index.packs.reduce((s,p)=>s+p.bytes,0);assert.ok(total<4.4e6,"4.4 MB at most, now "+total);
  assert.ok(Math.max(...index.packs.map(p=>p.bytes))<8e5,"no file holds up the others for long");
});
test("every source has a name, terms, an address and its credit, and only reviewed ones were used",()=>{
  const notice=read("NOTICE.txt").toString();
  for(const s of Object.values(index.sources)){for(const k of ["id","name","licence","url","attribution","changes"])assert.ok(s[k],k);assert.ok(notice.includes(s.attribution),"NOTICE.txt lacks the credit of "+s.id);assert.ok(notice.includes(s.url));}
  const allowed={heights:Object.keys(HEIGHTS),cover:["worldcover"],colour:["worldcover-s2"]};
  if(index.sources.heights.id!=="srtm")allowed.heightsElsewhere=["srtm"];
  assert.deepEqual(Object.keys(index.sources).sort(),Object.keys(allowed).sort());for(const [k,ids] of Object.entries(allowed))assert.ok(ids.includes(index.sources[k].id),k);
  for(const s of [index.sources.heights,index.sources.heightsElsewhere].filter(Boolean)){assert.ok(s.used.length);if(s.id!=="srtm")continue;
    const page=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
    for(const f of s.used){
      assert.match(f,HEIGHTS.srtm.allowed);const words=HEIGHTS.srtm.credits[f.split("/")[0]];
      for(const word of words)assert.ok(s.attribution.includes(word),f+" was used without a credit to "+word);
      assert.ok(notice.includes(s.attribution)&&page.includes(words[0]),"nothing says that "+words[0]+" was used");
    }
    assert.ok(!s.used.some(f=>f.startsWith("etopo1/"))||page.includes("NOAA"));
  }
  // Copernicus GLO-30, EOX, OpenStreetMap, Google and the community tiles may not be shipped.
  for(const name of [text,JSON.stringify(HEIGHTS)])assert.doesNotMatch(name,/glo-?30|copernicus-dem|eox|cloudless|openstreetmap|osm|google|terrain-rgb/i);
});
test("the official heights and SRTM are both named, each with its area, in the files and on the page",()=>{
  const {heights:h,heightsElsewhere:e}=index.sources,notice=read("NOTICE.txt").toString(),page=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8").replace(/<[^>]+>/g,"");
  const region=JSON.parse(fs.readFileSync(new URL("../scripts/land/taiwan.json",import.meta.url),"utf8"));
  assert.equal(h.id,region.heights,"built with another setting than the one in taiwan.json");assert.equal(h.id,"moi");assert.equal(e.id,"srtm");
  for(const s of [h,e]){assert.ok(s.area&&notice.includes(s.area));}
  for(const city of ["臺北市","新北市","基隆市"])assert.ok(h.area.includes(city)&&page.includes(city),city);
  assert.ok(h.used.some(u=>u.startsWith("421 ")&&u.includes(region.official.sha256)));for(const p of region.official.packages)assert.ok(h.used.includes(p),p);
  // The licence asks for this sentence, word for word, or the permission falls away.
  const words="此開放資料依政府資料開放授權條款（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之";
  for(const place of [h.attribution,notice,page]){assert.ok(place.includes(words));assert.ok(place.includes("內政部，2026，2026年版全臺灣20公尺網格數值地形模型DTM資料"));}
  assert.ok(notice.includes("Open Government Data License, version 1.0")&&notice.includes("https://data.gov.tw/license"));
  assert.match(fs.readFileSync(new URL("../docs/LICENSE-REVIEW.zh-TW.md",import.meta.url),"utf8"),/內政部 2026 年版 20 公尺 DTM[^\n]*第四條第二項：與 CC BY 4\.0 相容/);
});
test("the whole flight up to 3000 ft has ground without holes",()=>{
  let most=0,edge=0;
  for(const eye of flight)for(const factor of Object.values(SPLIT)){
    const {draw,missing,want}=chooseTiles(catalogue,{eye,factor,ready:k=>tiles.has(k)}),drawn=new Set(draw);
    assert.deepEqual(missing,[]);assert.deepEqual(want,[]);if(factor<=SPLIT.normal)most=Math.max(most,draw.length);
    for(let i=0;i<150;i++){
      const a=i*2.399963,d=FAR*.995*Math.sqrt((i+.5)/150),x=eye.x+d*Math.sin(a),y=eye.y+d*Math.cos(a);let hits=0,sea=false;
      for(let l=0;l<grid.levels;l++){const key=tileAt(grid,l,x,y);if(drawn.has(key))hits++;if(catalogue.state(key)==="sea")sea=true;}
      assert.ok(hits===1||!hits&&sea,`${hits} tiles over ${projection.inverse(x,y)}`);
    }
    if(factor===SPLIT.normal)for(const key of draw){const [l]=parseKey(key),d=tileDistance(catalogue,key,eye);if(l<4&&d<SPLIT.normal*grid.size/2**l&&eye.height>grid.ground)edge++;}
  }
  assert.ok(most<=160,most+" tiles at once");console.log("# at most "+most+" tiles; "+(edge/flight.length).toFixed(1)+" of them coarser than usual because hidden");
});
test("on a flight at any usual speed the ground for the present place is always there",()=>{
  // As land.mjs does it: a look every quarter of a second, 15 tiles in between, nothing given away while it fades.
  for(const {split:factor} of new Set(Object.values(LAND_TIERS)))for(const speed of [75,100,125]){
    const held=new Set(catalogue.roots);let split=null,shown=[],fade=0,want=[],late=0,longest=0;
    const place3=s=>{const u=1000+speed*s,height=u<2600?8:Math.min(914,8+(u-2600)*.12);const [x,y]=place.toRegion(u,0);return {x,y,height};};
    const look=(s,moving)=>{
      if(fade)fade--;
      else{
        const r=chooseTiles(catalogue,{eye:place3(s),ahead:moving?[20,40,60].map(t=>place3(s+t)):[],ready:k=>held.has(k),held,hold:shown,factor,limit:LAYERS,split});split=r.split;want=r.want;
        for(const k of r.drop){assert.ok(!shown.includes(k),"given away while in the picture");held.delete(k);}
        assert.deepEqual(r.missing,[]);if(r.draw.some(k=>!shown.includes(k)))fade=2;shown=r.draw;
      }
      let n=15;for(const k of want){if(held.has(k))continue;if(!n--||held.size>=LAYERS)break;held.add(k);}
    };
    for(let i=0;i<200;i++)look(0,false);
    for(let s=0;s<11500/speed;s+=.25){
      look(s,true);const {want:now}=chooseTiles(catalogue,{eye:place3(s),ready:k=>held.has(k),factor,limit:LAYERS,split});
      late=now.length?late+.25:0;longest=Math.max(longest,late);
    }
    assert.ok(longest<=1.5,`at ${speed} m/s coarser than intended for ${longest} s`);
  }
});
test("neighbours agree along their edges and end at 0 where the sea begins",()=>{
  let pairs=0,shores=0;
  for(const [key,t] of tiles){
    const [l,c,r]=parseKey(key),east=l+"/"+(c+1)+"/"+r,south=l+"/"+c+"/"+(r+1),north=l+"/"+c+"/"+(r-1),west=l+"/"+(c-1)+"/"+r;
    const edges={[east]:i=>[(i+1)*ROW+CELLS+1,(i+1)*ROW+1],[south]:i=>[(CELLS+1)*ROW+i+1,ROW+i+1],[north]:i=>[ROW+i+1],[west]:i=>[(i+1)*ROW+1]};
    for(const [other,place] of Object.entries(edges)){
      const o=tiles.get(other);
      if(o&&place(0).length===2){pairs++;for(let i=0;i<=CELLS;i++){const [a,b]=place(i);assert.equal(t.heights[a],o.heights[b],key+" and "+other+" at "+i);}}
      if(catalogue.state(other)==="sea"){shores++;for(let i=0;i<=CELLS;i++)assert.equal(t.heights[place(i)[0]],0,key+" ends above the sea of "+other);}
    }
  }
  assert.ok(pairs>200&&shores>10,pairs+" "+shores);
});
test("the sea lies at 0, land above it, and the mask agrees",()=>{
  for(const [key,t] of tiles)for(let r=1;r<CELLS;r++)for(let c=1;c<CELLS;c++){
    const around=[(r-1)*CELLS+c-1,(r-1)*CELLS+c,r*CELLS+c-1,r*CELLS+c].map(k=>t.kinds[k]),h=t.heights[(r+1)*ROW+c+1];
    if(around.every(k=>k===0))assert.equal(h,0,key);if(around.every(k=>k>0))assert.ok(h>0,key+" "+c+" "+r+" "+h);
  }
});
test("the airport is as high as published",()=>{
  near(ground(...RCSS.thresholds[0]).height,13*.3048,.1,"threshold 10");near(ground(...RCSS.thresholds[1]).height,14*.3048,.1,"threshold 28");
  // The tiles below it are level as well: what the page draws there must not stick out of its own runway.
  for(let u=0;u<=2600;u+=100)for(const v of [-150,0,300,600]){const [x,y]=place.toRegion(u,v),key=tileAt(grid,4,x,y),q=tileSquare(grid,key),t=tiles.get(key);
    near(t.heights[(Math.round((q.north-y)/q.size*CELLS)+1)*ROW+Math.round((x-q.west)/q.size*CELLS)+1],4.1,.45,"tile at "+u+", "+v);}
});
test("the level ground of the airport neither lifts the river nor flattens what lies beside it, and the motorway stands free",()=>{
  // Straight on from the runway the river comes first and then the motorway, as on the satellite pictures.
  for(const [u,v] of [[3240,0],[1302,-670],[600,-700],[2300,-370]]){const [x,y]=place.toRegion(u,v);assert.ok(at(x,y).height<1.6,`the river at ${u}, ${v} lies ${at(x,y).height.toFixed(1)} m high`);
    assert.ok(toWater(u,v)<-20,"no river there in the lines");}
  // The embankment is a mesh. Were it in the ground as well, it would stick out of the road, 8.8 to 12 m high there.
  for(let u=-400;u<=4000;u+=50)for(const off of [-30,-14,0,14,30]){const v=valueAt(MOTORWAY.main.line,u)+off,[x,y]=place.toRegion(u,v),h=at(x,y).height;
    assert.ok(h<MOTORWAY.main.height(u)-1.5,`ground of ${h.toFixed(1)} m at the motorway, ${u}, ${v.toFixed(0)}`);}
});
test("mountains, rivers and coasts are where maps have them",()=>{
  // Heights and positions as commonly published; 30 m radar data on an 80 m grid rounds the tops.
  const summit=(lat,lon)=>{const [x,y]=projection.forward(lon,lat);let top=0;for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++)top=Math.max(top,at(x+i*80,y+j*80).height);return top;};
  near(summit(25.1706,121.5536),1120,45,"Qixing");near(summit(25.1361,121.4272),616,45,"Guanyin");near(summit(25.1769,121.5222),1092,45,"Datun");
  assert.ok(ground(25.0336,121.5649).height<25,"Taipei 101 stands on the plain; its roof is not a hill");
  for(const [name,lat,lon] of [["Keelung river north of the airport",25.0757,121.5480],["Bitan",24.9560,121.5365],["Tamsui river at Dadaocheng",25.0590,121.5050],["Guandu",25.1230,121.4570],["Keelung harbour",25.1350,121.7450]])
    assert.ok([-1,0,1].some(i=>[-1,0,1].some(j=>pixel(lat+i*.0007,lon+j*.0007)==="river")),name+": no water within 80 m");
  for(const [name,lat,lon] of [["off Keelung",25.185,121.76],["off Tamsui",25.21,121.40],["off Toucheng",24.87,121.87],["off Cape Fugui",25.32,121.54]])assert.equal(pixel(lat,lon),"sea",name);
  for(const [name,lat,lon] of [["Yangmingshan",25.16,121.57],["Wugu",25.09,121.42],["Yilan plain",24.75,121.75]])assert.ok(!["sea","river"].includes(pixel(lat,lon)),name);
  assert.equal(pixel(25.045,121.53),"built");
});
test("summits stand where they are published, and nearly as high",()=>{
  // Published heights; positions from Wikipedia and Wikidata. A cell of 40 m cannot hold the very top.
  for(const [name,height,lat,lon,limit] of [["Qixing",1120,25.17083,121.55333,16],["Datun",1092,25.17611,121.52139,10],["Xiaoguanyin",1066,25.18889,121.54222,14],["Miantian",977,25.17417,121.50472,10],
    ["Huangzui",912,25.17667,121.60611,10],["Shamao",643,25.14833,121.54306,8],["Guanyin",616,25.1361,121.4272,16],["Xiang",184,25.0269,121.57664,12]]){
    const [x,y]=projection.forward(lon,lat);let top=0,far=0;
    for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){const d=Math.hypot(i,j)*20,h=at(x+i*20,y+j*20).height;if(d<=200&&h>top){top=h;far=d;}}
    near(top,height,limit,name);
  }
});
test("rivers and lakes are level",()=>{
  // Between corners amid the water of one tile: 95 of 100 have less slope than 3 in 100 on the plain.
  const low=[];
  for(const [key,t] of tiles)if(key.startsWith("4/"))for(let r=1;r<CELLS;r++)for(let c=1;c<CELLS;c++){
    if(![(r-1)*CELLS+c-1,(r-1)*CELLS+c,r*CELLS+c-1,r*CELLS+c].every(k=>t.kinds[k]===1))continue;
    const k=(r+1)*ROW+c+1,h=t.heights;if(h[k]<30)low.push(Math.hypot(h[k+1]-h[k-1],h[k+ROW]-h[k-ROW])/40);
  }
  low.sort((a,b)=>a-b);assert.ok(low.length>10000);assert.ok(low[Math.floor(low.length*.95)]<.03,low[Math.floor(low.length*.95)]+"");
});
/** Calls with the heights of any two neighbouring corners amid the water of a tile. */
const alongWater=(t,look)=>{
  const wet=(r,c)=>r>0&&c>0&&r<CELLS&&c<CELLS&&[(r-1)*CELLS+c-1,(r-1)*CELLS+c,r*CELLS+c-1,r*CELLS+c].every(k=>t.kinds[k]===1);
  for(let r=1;r<CELLS;r++)for(let c=1;c<CELLS;c++)if(wet(r,c)){const k=(r+1)*ROW+c+1;if(wet(r,c+1))look(t.heights[k],t.heights[k+1],r,c);if(wet(r+1,c))look(t.heights[k],t.heights[k+ROW],r,c);}
};
test("the heights of a river show no edges in its colour",()=>{
  // The shader goes from the colour of the sea to that of a river by the height: an edge is a step between two corners.
  const shader=fs.readFileSync(new URL("../src/land-shaders.mjs",import.meta.url),"utf8");assert.ok(shader.includes("water(view,dist,pattern,1.-smoothstep(0.,${f(SEA_COLOUR)},vHeight))"));
  const colour=h=>{const x=Math.min(1,Math.max(0,h/SEA_COLOUR));return 1-x*x*(3-2*x);};let all=0,worst=0;
  for(const [key,t] of tiles)if(key.startsWith("4/"))alongWater(t,(a,b)=>{all++;worst=Math.max(worst,Math.abs(colour(a)-colour(b)));});
  assert.ok(all>50000);assert.ok(worst<.15,"a step of "+worst);
});
test("no water climbs like a hillside",()=>{
  // 10 in 100 from corner to corner at most, and what the heights lose in the files. Only at a dam is there a real step:
  // from the level of its reservoir downwards.
  const {lakes}=JSON.parse(fs.readFileSync(new URL("../scripts/land/taiwan.json",import.meta.url),"utf8"));let dams=0;
  for(const [key,t] of tiles){const q=tileSquare(grid,key),cell=q.size/CELLS;
    alongWater(t,(a,b,r,c)=>{
      const top=Math.max(a,b),step=Math.abs(a-b),[lon,lat]=projection.inverse(q.west+c*cell,q.north-r*cell);if(step<.1*cell+2.5+top/500)return;
      assert.ok(lakes.some(l=>Math.abs(l.level-top)<2&&lon>l.box[0]&&lon<l.box[2]&&lat>l.box[1]&&lat<l.box[3]),`${key}: ${step} m at ${top} m, ${lat} N ${lon} E`);dams++;
    });}
  assert.ok(dams<20,dams+" steps at dams");
});
test("water in a narrow valley comes down to the river, and a reservoir keeps its level",async()=>{
  const {levelWater,raster}=await import("../scripts/land/fields.mjs"),w=40,make=()=>[raster(0,800,20,w,w),raster(0,800,20,w,w,Uint8Array)];
  const river=(z,box)=>{const [g,kind]=make();kind.data.fill(2);for(let r=0;r<w;r++)for(let c=0;c<w;c++){g.data[r*w+c]=z(c);if(r>=15&&r<=22)kind.data[r*w+c]=1;}levelWater(g,kind,box?[box]:[]);return c=>g.data[19*w+c];};
  // 60 m, and from the middle on 90 m where the shore was taken for water: a ramp of 2 m a cell instead of a wall.
  const wall=river(c=>c<20?60:90);assert.equal(wall(5),60);for(let c=3;c<w-3;c++)assert.ok(wall(c)-wall(c-1)<2.01,c+": "+wall(c-1)+" "+wall(c));assert.ok(wall(30)>75,"farther up it stays");
  // The lake begins at the wall: it stays, and the river below it as well. Above it nothing sticks out.
  const lake=river(c=>c<20?60:c<30?168:190,{west:0,south:0,east:800,north:800,level:168,reach:10});assert.equal(lake(10),60);assert.equal(lake(25),168);assert.ok(lake(33)<=168+2*8,lake(33)+"");
});
test("the ridge north of the stand has the right height in the window",()=>{
  // Straight north of stand 88 stands Qixing, 11.5 km away: (1120 − 9 − 9) / 11480 is 5.5 degrees.
  const [x,y]=place.toRegion(1392.9,275.6);let top=-1,far=0;
  for(let t=3000;t<30000;t+=40){const h=at(x,y+t)?.height??0,a=Math.atan((h-9-drop(t))/t)*180/Math.PI;if(a>top){top=a;far=t;}}
  near(top,5.4,.25,"degrees above the horizon");near(far,11300,500,"metres away");
});
test("the pictures fit the tiles",()=>{
  for(const p of index.packs){const b=read(p.file),v=new DataView(b.buffer,b.byteOffset,b.length),k=b.length-v.getUint32(20,true);
    assert.equal(b.toString("latin1",k+1,k+7),"KTX 20");assert.equal(v.getUint32(k+20,true),PIXELS);assert.equal(v.getUint32(k+24,true),PIXELS);assert.equal(Math.max(1,v.getUint32(k+32,true)),p.tiles.length);assert.equal(v.getUint32(k+40,true),9,"mipmaps");}
});
test("needles and holes in the height source are pulled, and hills stay",async()=>{
  const {pullNeedles}=await import("../scripts/land/sources.mjs"),w=60,hill=()=>Float32Array.from({length:w*w},(_,k)=>Math.max(0,900-45*Math.hypot(k%w-30,Math.floor(k/w)-30)));
  const a=hill(),b=hill();for(const [k,z] of [[5*w+5,794],[5*w+6,344],[6*w+5,78]])a[k]=z;
  assert.equal(pullNeedles(a,w,w,35),3);assert.deepEqual(a,b);assert.equal(pullNeedles(b,w,w,35),0);
  // A hole down to the sea in a mountain side is filled; the slope around it stays as it was.
  const k=30*w+20,deep=b[k];b[k]=1;assert.equal(pullNeedles(b,w,w,35),1);assert.ok(Math.abs(b[k]-deep)<60,b[k]+" "+deep);b[k]=deep;assert.deepEqual(a,b);
  // Every tile: nothing stands on the land like a mast.
  for(const [key,t] of tiles){
    const cell=grid.size/2**Number(key.split("/")[0])/CELLS;
    for(let r=1;r<=CELLS+1;r++)for(let c=1;c<=CELLS+1;c++){const k=r*ROW+c,h=t.heights;const beside=[k-1,k+1,k-ROW,k+ROW].map(n=>h[n]);
      assert.ok(h[k]-Math.max(...beside)<Math.max(90,1.2*cell),key+" "+c+" "+r+": "+h[k]);assert.ok(!h[k]||Math.min(...beside)-h[k]<Math.max(60,.5*cell),"hole in "+key+" "+c+" "+r+": "+h[k]);}
  }
});
test("the official heights take over with one setting, and SRTM fills what they do not cover",async()=>{
  const os=await import("node:os"),path=await import("node:path"),{buildHeights,raster}=await import("../scripts/land/fields.mjs");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"heights-"));
  try{
    // A plane of 100 m + 1 cm for each metre eastwards, 6 km wide, in the text form of the earlier editions.
    const twd=createProjection({lon0:121,scale:.9999,x0:250000}),[e,n]=twd.forward(121.55,25.07).map(v=>Math.round(v/20)*20),lines=[];
    for(let y=n-3000;y<=n+3000;y+=20)for(let x=e-3000;x<=e;x+=20)lines.push(x+" "+y+" "+(100+(x-e)*.01).toFixed(2));
    fs.writeFileSync(path.join(dir,"sheet.grd"),lines.join("\n"));
    const official=await HEIGHTS.moi.open({folder:dir});near(official.at(...twd.inverse(e-1010,n+333)),89.9,.01,"official");assert.ok(Number.isNaN(official.at(...twd.inverse(e+500,n))));
    // Wide cells take means of the same heights; other files than the reviewed ones are refused.
    const wide=await HEIGHTS.moi.open({folder:dir,step:320});assert.equal(wide.pixel,160);near(wide.at(...twd.inverse(e-1510,n+333)),84.9,.02,"means");
    fs.mkdirSync(path.join(dir,"b"));for(const [name,z] of [["96221001dem.grd",7],["95222001dem.grd",9]])fs.writeFileSync(path.join(dir,"b",name),Array.from({length:9},(_,k)=>(e+k%3*20)+" "+(n+Math.floor(k/3)*20)+" "+z).join("\n"));
    assert.equal((await HEIGHTS.moi.open({folder:path.join(dir,"b"),official:{maps:["96221"]}})).at(...twd.inverse(e+20,n+20)),7,"only the wanted maps");
    await assert.rejects(HEIGHTS.moi.open({folder:dir,official:{maps:["96221"],sheets:421,sha256:"0"}}),/other height files/);
    const srtm={at:()=>50,pixel:30,surface:true},[x,y]=projection.forward(...twd.inverse(e,n)),step=20,w=200,g={kind:raster(x-2000,y+2000,step,w,w,Uint8Array),water:raster(x-2000,y+2000,step,w,w)};g.kind.data.fill(2);
    const {data}=buildHeights([official,srtm],projection,[],g,x-2000,y+2000,step,w,w),row=100*w;
    near(data[row+30],86,.3,"inside");near(data[row+150],50,.01,"outside");
    for(let c=1;c<w;c++)assert.ok(Math.abs(data[row+c]-data[row+c-1])<6,"no step at the border");
  }finally{fs.rmSync(dir,{recursive:true});}
});
