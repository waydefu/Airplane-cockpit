// SPDX-License-Identifier: GPL-2.0-only
// The rules of the ground: places, choice of tiles, and the files that hold them. tests/land-data.test.mjs checks the real files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createProjection,placeAirport,drop,horizon} from "../src/region-logic.mjs";
import {SPLIT,FAR,tileKey,parseKey,childKeys,parentKey,tileSquare,tileAt,createCatalogue,tileDistance,chooseTiles} from "../src/land-tiles-logic.mjs";
import {ROW,CELLS,CLASSES,heightOf,heightCode,toHeights,openPack,readPack} from "../src/land-pack-logic.mjs";
import {Reader,createModel,codeHeights} from "../src/land-code-logic.mjs";
import {createGroundHeight,tileHeight} from "../src/ground-height-logic.mjs";
import {writePack,Writer} from "../scripts/land/pack.mjs";
import {chooseFormat,FORMATS,storeName} from "../src/land-store.mjs";
import {createStore} from "../src/store.mjs";
import {PRIORITY} from "../src/download-logic.mjs";

const TWD97=createProjection({lon0:121,scale:.9999,x0:250000}),near=(a,b,limit,what)=>assert.ok(Math.abs(a-b)<=limit,`${what||""} ${a} is not ${b} ± ${limit}`);
const random=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};

test("the projection is exact there and back, true to scale in the middle and right on the national grid",()=>{
  const p=createProjection({lon0:121.5,lat0:23.5});
  assert.deepEqual(p.forward(121.5,23.5).map(v=>Math.abs(+v.toFixed(6))),[0,0]);
  const r=random(1);for(let i=0;i<500;i++){const lon=119.5+r()*3.5,lat=21.5+r()*4.5,[a,b]=p.inverse(...p.forward(lon,lat));near(a,lon,1e-9);near(b,lat,1e-9);}
  // Along the middle meridian northings are lengths on the ellipsoid, here added up in small steps.
  const arc=(from,to)=>{let sum=0;const n=2000,a=6378137,f=1/298.257223563,e2=f*(2-f);for(let i=0;i<n;i++){const s=Math.sin((from+(i+.5)/n*(to-from))*Math.PI/180);sum+=a*(1-e2)/(1-e2*s*s)**1.5*(to-from)*Math.PI/180/n;}return sum;};
  near(p.forward(121.5,25)[1],arc(23.5,25),.01);near(TWD97.forward(121,25)[0],250000,1e-6);near(TWD97.forward(121,25)[1],arc(0,25)*.9999,.05);
});
test("an airport has the runway frame that the moving aircraft uses",async()=>{
  const p=createProjection({lon0:121.5,lat0:23.5}),a=placeAirport(p,[[25.07005,121.5396222222],[25.0691361111,121.565425]]);
  assert.deepEqual(a.fromRegion(a.x,a.y).map(Math.abs),[0,0]);near(a.length,2605,1,"length of the runway");near(a.fromRegion(...a.toRegion(5000,-700))[0],5000,1e-6);near(a.fromRegion(...a.toRegion(5000,-700))[1],-700,1e-6);
  const south=a.toRegion(0,100);assert.ok(south[1]<a.y-99,"v points south, to the right of runway 10");
  if(fs.existsSync(new URL("../src/airport-logic.mjs",import.meta.url))){ // comes with the moving aircraft
    const {STANDS,RUNWAY,parsePosition}=await import("../src/airport-logic.mjs");
    for(const s of Object.values(STANDS)){const [lat,lon]=parsePosition(s.at),[u,v]=a.fromRegion(...p.forward(lon,lat));near(u,s.u,.3,s.id);near(v,s.v,.3,s.id);}
    near(a.length,RUNWAY.length,1);
  }
  near(drop(100000),671,2,"100 km away the ground is hidden by");near(horizon(914.4)/1000,116.7,.5,"horizon at 3000 ft");
});

/** A region of 2 × 2 large tiles with all levels, the eastern third being sea. */
function region(){
  const grid={west:0,north:81920,size:40960,levels:5,ground:50},tiles=[],sea=[],line=[0,1].flatMap(c=>[0,1].map(r=>tileKey(0,c,r)));
  while(line.length){
    const key=line.pop(),{west}=tileSquare(grid,key),[l]=parseKey(key);
    if(west>=51200){if(!l||!sea.includes(parentKey(key)))sea.push(key);continue;}
    tiles.push([key,0,500]);if(l<4)line.push(...childKeys(key));
  }
  return createCatalogue({grid,sea,packs:[{tiles:tiles.filter(t=>+t[0][0]<2)},{tiles:tiles.filter(t=>+t[0][0]>1)}]});
}
/** Every place in sight lies in exactly one drawn tile, or in the sea. */
function covers(catalogue,eye,draw,far,r,count=400){
  const drawn=new Set(draw);assert.equal(drawn.size,draw.length);
  for(let i=0;i<count;i++){
    const a=r()*2*Math.PI,d=far*.999*Math.sqrt(r()),x=eye.x+d*Math.sin(a),y=eye.y+d*Math.cos(a);
    if(Math.hypot(d,eye.height)>=far)continue;
    let hits=0,known=false,sea=false;
    for(let l=0;l<5;l++){const key=tileAt(catalogue.grid,l,x,y),state=catalogue.state(key);if(state)known=true;if(state==="sea")sea=true;if(drawn.has(key))hits++;}
    if(known)assert.ok(hits===1||!hits&&sea,`${hits} tiles at ${x|0}, ${y|0}, seen from ${eye.x|0}, ${eye.y|0}`);
  }
}
test("tiles cover the view without holes or overlap, also while half of them are missing",()=>{
  const c=region(),r=random(2);
  for(let i=0;i<60;i++){
    const eye={x:r()*50000,y:r()*81920,height:r()*3000},far=20000+r()*60000;
    const whole=chooseTiles(c,{eye,far,ready:()=>true});covers(c,eye,whole.draw,far,r);assert.deepEqual(whole.want,[]);assert.deepEqual(whole.missing,[]);
    const some=new Set([...c.land.keys()].filter(k=>k[0]==="0"||r()<.5)),part=chooseTiles(c,{eye,far,ready:k=>some.has(k)});
    covers(c,eye,part.draw,far,r);assert.ok(part.draw.every(k=>some.has(k)));assert.ok(part.want.length&&part.want.every(k=>!some.has(k)));
  }
  const nothing=chooseTiles(c,{eye:{x:9000,y:9000,height:0},ready:()=>false});
  assert.deepEqual(nothing.draw,[]);assert.ok(nothing.missing.length,"without the coarse tiles it says so");
  assert.equal(nothing.want[0][0],"0","coarse ones first");assert.deepEqual(nothing.packs,[0,1]);
});
test("tiles near the eye are fine, far ones coarse, and nothing flickers at the limit",()=>{
  const c=region(),eye={x:20000,y:40000,height:100},{draw,split}=chooseTiles(c,{eye,ready:()=>true});
  for(const key of draw){const [l]=parseKey(key),size=40960/2**l,d=tileDistance(c,key,eye);if(l<4)assert.ok(d>=SPLIT.normal*size);if(l)assert.ok(tileDistance(c,parentKey(key),eye)<SPLIT.normal*size*2);}
  assert.ok(draw.some(k=>k[0]==="4")&&draw.some(k=>k[0]==="2"));
  const key=draw.find(k=>k[0]==="2"),square=tileSquare(c.grid,key),edge=SPLIT.normal*square.size,at=d=>({x:square.west-d,y:square.north-10,height:100});
  const inside=chooseTiles(c,{eye:at(edge-20),ready:()=>true});assert.ok(inside.split.has(key));
  assert.ok(chooseTiles(c,{eye:at(edge+20),ready:()=>true,split:inside.split}).split.has(key),"held for a little while");
  assert.ok(!chooseTiles(c,{eye:at(edge*1.1),ready:()=>true,split:inside.split}).split.has(key));
  assert.ok(chooseTiles(c,{eye,ready:()=>true,factor:SPLIT.saving}).draw.length<draw.length);
});
test("what nobody at the airport can see stays coarse there",()=>{
  const base=region(),index={grid:base.grid,sea:[...base.sea],packs:[{tiles:[...base.land].map(([k,t])=>[k,t.low,t.high,1])}]},c=createCatalogue(index);
  const eye={x:20000,y:40000,height:10};
  assert.ok(chooseTiles(c,{eye,ready:()=>true}).draw.every(k=>k[0]==="0"));assert.ok(chooseTiles(c,{eye:{...eye,height:80},ready:()=>true}).draw.some(k=>k[0]==="4"));
});
test("memory stays within the limit and never loses what is drawn; speed makes no difference",()=>{
  const c=region(),fly=step=>{
    const held=new Set(),marks=[];let split=null,most=0;
    for(let x=0;x<=50000;x+=step){
      const eye={x,y:40000,height:600},r=chooseTiles(c,{eye,ahead:[{...eye,x:x+3000}],ready:k=>held.has(k),held,limit:150,split,factor:SPLIT.saving,far:40000});
      split=r.split;for(const k of r.drop){assert.ok(!r.draw.includes(k));held.delete(k);}
      for(const k of r.want)held.add(k);most=Math.max(most,held.size);
      if(x%10000===0)marks.push(chooseTiles(c,{eye,ready:k=>held.has(k),split,factor:SPLIT.saving,far:40000}).draw.sort().join());
    }
    return {marks,most};
  };
  const slow=fly(250),fast=fly(1000);assert.deepEqual(slow.marks,fast.marks);assert.ok(slow.most<=150&&fast.most<=150,slow.most+" "+fast.most);
});
/**
 * What land.mjs does with the rule: a few tiles at a time, never more than fit, and what is replaced fades for two looks.
 * It only asks when there is a reason: another place, a new tile, the end of a fade, or `again`.
 */
function keeper(catalogue,options,perLook=15){
  const held=new Set();let split=null,shown=[],fade=0,result=null,must=true,last=null;
  return {
    held,get shown(){return shown;},get result(){return result;},
    look(eye,ahead=[]){
      if(fade){if(!--fade)must=true;}
      else if(must||eye!==last){
        must=false;last=eye;result=chooseTiles(catalogue,{eye,ahead,ready:k=>held.has(k),held,hold:shown,split,...options});split=result.split;
        for(const k of result.drop){assert.ok(!shown.includes(k)&&!result.draw.includes(k),k+" was given away while it is in the picture");held.delete(k);}
        if(!result.missing.length){if(result.draw.some(k=>!shown.includes(k)))fade=2;else if(result.draw.length!==shown.length)must=result.again;shown=result.draw;}
      }
      let n=perLook;for(const k of result.want){if(held.has(k))continue;if(!n--||held.size>=options.limit)break;held.add(k);must=true;}
      assert.ok(held.size<=options.limit,held.size+" tiles held");return result;
    }
  };
}
test("after any jump everything needed comes, one by one or many at a time, also when there is hardly room for it",()=>{
  const c=region();
  for(const [limit,perLook,jumps] of [[70,15,25],[110,15,25],[160,15,25],[160,3,8],[160,1,6],[90,1,6]]){
    const k=keeper(c,{limit,far:60000},perLook),r=random(5),most=3000;
    for(let i=0;i<jumps;i++){
      const eye={x:r()*50000,y:r()*81920,height:r()*1500},ahead=r()<.5?[{...eye,x:eye.x+3000},{...eye,x:eye.x+9000}]:[];
      let n=0;while(n<most&&(n<4||k.result.want.length||k.shown!==k.result.draw)){k.look(eye,ahead);n++;}
      assert.ok(n<most,`never settles with room for ${limit}, ${perLook} at a time`);covers(c,eye,k.shown,60000,r,60);
      assert.equal(k.shown.length,chooseTiles(c,{eye,ready:()=>true,far:60000,limit,split:k.result.split}).draw.length,"as fine as wanted");
    }
  }
});
test("on the way from coarse to fine a step in between is drawn, if there is room for it",()=>{
  const c=region(),eye={x:20000,y:40000,height:300},far=60000,k=keeper(c,{limit:160,far},1);let between=0;
  for(let i=0;i<600&&(i<4||k.result.want.length);i++){k.look(eye);between=Math.max(between,k.shown.filter(key=>key[0]!=="0"&&k.result.split.has(key)).length);}
  assert.equal(k.result.want.length,0);assert.ok(between>=4,between+" tiles between coarse and fine");
});
test("what the last picture still holds back is asked for again",()=>{
  const c=region(),far=60000,here={x:20000,y:20000,height:300},there={x:20000,y:70000,height:300},shown=chooseTiles(c,{eye:here,ready:()=>true,far}).draw,held=new Set(shown);
  const limit=held.size+8,ready=k=>held.has(k),busy=chooseTiles(c,{eye:there,ready,held,hold:shown,far,limit});
  assert.equal(busy.again,true);assert.ok(!busy.drop.some(k=>shown.includes(k)));
  const next=chooseTiles(c,{eye:there,ready,held,hold:busy.draw,far,limit});assert.equal(next.again,false);assert.ok(held.size-next.drop.length+next.want.length<=limit);
});
test("on the way back the quarters stay until the coarse tile has come again",()=>{
  const c=region(),near={x:20000,y:40000,height:100},away={x:20000,y:50000,height:100},all=chooseTiles(c,{eye:near,ready:()=>true,far:60000});
  const have=new Set([...all.draw,...c.roots]),r=chooseTiles(c,{eye:away,ready:k=>have.has(k),held:have,far:60000});
  assert.ok(r.want.length);assert.ok(r.draw.some(k=>k[0]==="4"),"fine tiles go on");covers(c,away,r.draw,60000,random(6));
});
test("what is prepared never takes the place of what is needed now",()=>{
  const c=region(),eye={x:9000,y:40000,height:300},ahead=[6000,12000,18000,24000].map(x=>({...eye,x:9000+x})),limit=160,needed=new Set(chooseTiles(c,{eye,ready:()=>false,limit}).want);
  const r=chooseTiles(c,{eye,ahead,ready:()=>false,limit});assert.deepEqual(new Set(r.want.slice(0,needed.size)),needed);
  assert.ok(r.files.length>r.want.length,"files for later are fetched although there is no room for their tiles yet");
});
test("the coarsest ground comes in one small file, before the other pictures outside",()=>{
  const index=JSON.parse(fs.readFileSync(new URL("../public/scenery/taiwan/index.json",import.meta.url))),c=createCatalogue(index),first=[...new Set(c.roots.map(k=>c.land.get(k).pack))];
  assert.equal(first.length,1);assert.ok(index.packs[first[0]].bytes<600000);assert.ok(PRIORITY.asked<PRIORITY.hills&&PRIORITY.hills<PRIORITY.scenery);
  assert.match(fs.readFileSync(new URL("../src/land-store.mjs",import.meta.url),"utf8"),/priority:file\.first\?PRIORITY\.hills:priority/);
});
test("a new version of the ground takes the place of the old one in the store of the browser",async()=>{
  const index=JSON.parse(fs.readFileSync(new URL("../public/scenery/taiwan/index.json",import.meta.url))),names=index.packs.map(p=>storeName(index.region,p.file));
  assert.equal(new Set(names).size,names.length);index.packs.forEach((p,i)=>assert.ok(!names[i].includes(p.sha256.slice(0,10))&&names[i].startsWith("taiwan/")));
  const kept=new Map(),caches={keys:async()=>[...kept.keys()],delete:async id=>kept.delete(id),open:async id=>{if(!kept.has(id))kept.set(id,new Map());const c=kept.get(id);return {put:async(k,v)=>{c.set(k,v);},keys:async()=>[...c.keys()].map(url=>({url})),match:async k=>c.get(k.url)};}};
  for(const hash of ["aaaaaaaaaa","bbbbbbbbbb"])await createStore(caches).put(storeName("taiwan","base."+hash+".land"),hash,0,new Uint8Array(3));
  assert.deepEqual([...kept.keys()],["a320/taiwan/base.land/bbbbbbbbbb"]);
});

test("heights keep the sea at 0 and lose at most a small part of the height",()=>{
  for(let level=0;level<5;level++){assert.equal(heightCode(0,level),0);assert.equal(heightOf(0,level),0);assert.ok(heightOf(heightCode(.1,level),level)>0,"land is never sea");
    for(const h of [4,37,250,1120,3952,-3])near(heightOf(heightCode(h,level),level),h,h<=4?2:[2.2,1.6,1.6,1.2,1.2][level]+h/2000,"level "+level);}
  const N=ROW*ROW,slope=Int32Array.from({length:N},(_,k)=>k%ROW<20?0:heightCode((k%ROW-19)*.13,4)),h=toHeights(slope,4);
  for(let k=0;k<N;k++)if(!slope[k])assert.equal(h[k],0);
  const steps=[];for(let c=30;c<120;c++)steps.push(h[60*ROW+c+1]-h[60*ROW+c]);assert.ok(Math.max(...steps)<.3,"terraces of half a metre are smoothed");
});
function sampleTiles(seed=3){
  const r=random(seed);
  return ["4/7/9","0/0/1"].map((key,n)=>{
    const codes=Int32Array.from({length:ROW*ROW},(_,k)=>heightCode(Math.max(0,300*Math.sin(k%ROW/17)*Math.cos(k/ROW/23)+r()*9)+(k===4000?3500:0),+key[0]));
    const kinds=Uint8Array.from({length:CELLS*CELLS},(_,k)=>k<900?0:r()<.02?Math.floor(r()*9):2+(k>>9)%7),water=kinds.map(v=>v<2?15-Math.floor(r()*4):Math.floor(r()*4)),h=toHeights(codes,+key[0]);
    return {key,codes,kinds,water,low:Math.floor(Math.min(...h)),high:Math.ceil(Math.max(...h)),fromAir:!n};
  });
}
test("a file gives back exactly what was packed",()=>{
  const tiles=sampleTiles(),picture=Buffer.from("picture"),{bytes}=writePack("test",tiles,picture),pack=readPack(new Uint8Array(bytes));
  assert.equal(pack.region,"test");assert.equal(Buffer.from(pack.picture).toString(),"picture");
  pack.tiles.forEach((t,i)=>{
    assert.equal(t.key,tiles[i].key);assert.equal(t.layer,i);assert.deepEqual(t.heights,toHeights(tiles[i].codes,+t.key[0]));
    assert.deepEqual(t.kinds,tiles[i].kinds);assert.deepEqual(t.water,tiles[i].water.map(v=>v*17));
  });
  assert.equal(CLASSES.length,9);
});
test("broken files are refused",()=>{
  const {bytes}=writePack("test",sampleTiles(),Buffer.alloc(40)),good=new Uint8Array(bytes),change=(at,value)=>{const b=good.slice();b[at]=value;return b;};
  const refused=b=>assert.throws(()=>readPack(b),/損壞/);
  refused(new Uint8Array(0));refused(good.subarray(0,20));refused(good.subarray(0,good.length-1));refused(new Uint8Array([...good,0]));
  // Each check on its own: heights outside the listed range, and an end that comes too early although every height would pass.
  const wide=sampleTiles().map(t=>({...t,low:-9e3,high:9e3})),from=(tiles,edit)=>{const b=writePack("test",tiles,Buffer.alloc(40)).bytes,n=b.readUInt32LE(16),start=b.length-40-n;return new Uint8Array(edit(b,n,start));};
  assert.doesNotThrow(()=>readPack(from(wide,b=>b)));refused(from(sampleTiles().map(t=>({...t,high:t.high-5})),b=>b));
  for(const keep of [.3,.6,.95])refused(from(wide,(b,n,start)=>{const half=Math.floor(n*keep),s=Buffer.concat([b.subarray(0,start+half),b.subarray(start+n)]);s.writeUInt32LE(half,16);return s;}));
  refused(change(0,0));refused(change(4,9));refused(change(8,0));refused(change(8,3));refused(change(13,255));refused(change(24,0x20));
  const list=openPack(good),start=good.length-40-list.ground.length;
  // The end is missing: the coder would go on with zeros.
  const short=Buffer.concat([good.subarray(0,start+(list.ground.length>>1)),good.subarray(good.length-40)]);short.writeUInt32LE(list.ground.length>>1,16);refused(new Uint8Array(short));
  // Other damage shows in heights outside the listed range, or in the checksum that the downloader compares.
  let caught=0;for(let i=0;i<20;i++)try{readPack(change(start+10+i*3,good[start+10+i*3]^255));}catch(error){assert.match(error.message,/損壞/);caught++;}
  assert.ok(caught>15,caught+" of 20");
});
test("writer and reader agree on hard numbers, too",()=>{
  const row=ROW,codes=Int32Array.from({length:row*row},(_,k)=>k%7?-(k%5):(k%3-1)*9000),w=new Writer();codeHeights(w,createModel(),codes,row);
  const back=new Int32Array(row*row);codeHeights(new Reader(new Uint8Array(w.end())),createModel(),back,row);assert.deepEqual(back,codes);
});

test("the ground is level inside the airport and comes from the finest tile outside",()=>{
  const c=region(),p=createProjection({lon0:121.5,lat0:23.5}),[lon,lat]=p.inverse(20000,40000),[lon2,lat2]=p.inverse(22600,39900);
  const index={airports:{TEST:{thresholds:[[lat,lon],[lat2,lon2]],elevations:[10,12],flat:{u:[-100,2700],v:[-200,300],blend:300}}}};
  const flat=level=>({heights:new Float32Array(ROW*ROW).fill(level)}),have=new Map([["0/0/1",flat(30)],[tileAt(c.grid,4,20000,45000),flat(34)]]);
  const at=createGroundHeight({index,projection:p,catalogue:c,tile:k=>have.get(k)}),place=placeAirport(p,index.airports.TEST.thresholds);
  near(at(...place.toRegion(0,0)).height,10,1e-6);near(at(...place.toRegion(place.length,0)).height,12,1e-6);near(at(...place.toRegion(-90,100)).height,10,1e-6);assert.equal(at(...place.toRegion(0,0)).source,"airport");
  assert.deepEqual(at(20000,45000),{height:34,source:"tile",level:4});assert.deepEqual(at(20000,60000),null);assert.deepEqual(at(30000,1000),{height:30,source:"tile",level:0});assert.equal(at(60000,1000).source,"sea");
  const slope=Float32Array.from({length:ROW*ROW},(_,k)=>k%ROW-1);near(tileHeight(slope,64.25,3),64.25,1e-6);near(tileHeight(slope,CELLS,CELLS),CELLS,1e-6);
});
test("a picture format is found for every graphics card",()=>{
  assert.equal(chooseFormat(()=>true).id,"etc2");assert.equal(chooseFormat(n=>n.includes("s3tc")).id,"bc1");assert.equal(chooseFormat(()=>false),FORMATS.at(-1));
  assert.ok(FAR>1e5);
});
