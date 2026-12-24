// SPDX-License-Identifier: GPL-2.0-only
// No aircraft on the apron carries the name of a real company. The pictures of the site cannot be unpacked here, so this
// looks at the upstream ones, before and after what scripts/build-terrain.mjs does to them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import {NAMES,paintOut} from "../scripts/aircraft/marks.mjs";
import {readTar} from "../scripts/tar.mjs";

const read=name=>fs.readFileSync(new URL("../"+name,import.meta.url)),builder=read("scripts/build-terrain.mjs").toString();
const archive=readTar(zlib.gunzipSync(read("public/assets/a320/flightgear-source.tar.gz")));
/** A PNG with 8 bits a colour and no interlacing: {width, height, channels, data}. */
function unpack(png){
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20),channels={2:3,6:4}[png[25]],parts=[];
  assert.ok(png[24]===8&&channels&&png[28]===0);
  for(let p=8;p<png.length;p+=12+png.readUInt32BE(p))if(png.toString("latin1",p+4,p+8)==="IDAT")parts.push(png.subarray(p+8,p+8+png.readUInt32BE(p)));
  const raw=zlib.inflateSync(Buffer.concat(parts)),row=width*channels,data=Buffer.alloc(row*height);
  for(let y=0;y<height;y++){
    const kind=raw[y*(row+1)],from=y*(row+1)+1,to=y*row;
    for(let x=0;x<row;x++){
      const a=x<channels?0:data[to+x-channels],b=y?data[to+x-row]:0,c=y&&x>=channels?data[to+x-row-channels]:0,p=a+b-c;
      const [da,db,dc]=[Math.abs(p-a),Math.abs(p-b),Math.abs(p-c)];
      data[to+x]=raw[from+x]+[0,a,b,a+b>>1,da<=db&&da<=dc?a:db<=dc?b:c][kind];
    }
  }
  return {width,height,channels,data};
}
const picture=name=>unpack(archive.get([...archive.keys()].find(k=>k.endsWith("/"+name))));
const count=({width,channels,data},[left,top,right,bottom],test)=>{
  let n=0;for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const k=(y*width+x)*channels;if(test(data[k],data[k+1],data[k+2]))n++;}return n;
};
test("the badge of the engine maker is painted out, and nothing else on the sheet is",()=>{
  const p=picture("engine-leap1a.png"),old=Buffer.from(p.data),red=(r,g,b)=>r>150&&g<80&&b<80,all=[0,0,p.width,p.height],warnings=60;
  assert.equal(NAMES["engine-leap1a.png"].length,4);
  for(const area of NAMES["engine-leap1a.png"])assert.ok(count(p,area,red)>2000,"no badge at "+area);
  assert.ok(count(p,all,red)>8000);
  paintOut("engine-leap1a.png",p.data,p.width,p.channels);
  assert.ok(count(p,all,red)<=warnings,"red left: "+count(p,all,red));
  for(const area of NAMES["engine-leap1a.png"])assert.equal(count(p,area,(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)>=8),0,"colour left at "+area);
  let changed=0;for(let k=0;k<old.length;k+=p.channels)if(old[k]!==p.data[k]||old[k+1]!==p.data[k+1]||old[k+2]!==p.data[k+2])changed++;
  assert.ok(changed>8000&&changed<4*160*49,"changed "+changed);
});
test("the name of the airline is painted out on both sharklets, the metal edge beside it stays",()=>{
  const p=picture("SAS-fuselage.png"),white=(r,g,b)=>Math.min(r,g,b)>225,grey=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<8&&r<=225,areas=NAMES["SAS-fuselage.png"];
  const edge=areas.map(area=>count(p,area,grey));
  for(const area of areas)assert.ok(count(p,area,white)>600,"no letters at "+area);
  paintOut("SAS-fuselage.png",p.data,p.width,p.channels);
  areas.forEach((area,i)=>{
    assert.equal(count(p,area,(r,g,b)=>!grey(r,g,b)&&b-r<=30),0,"something is left at "+area);assert.equal(count(p,area,grey),edge[i]);
  });
});
test("the builder of the parked aircraft paints the names out of both pictures",()=>{
  const atlas=builder.slice(builder.indexOf("async function planeAtlas"),builder.indexOf("airport geometry"));
  for(const name of Object.keys(NAMES)){assert.ok(atlas.includes(name));assert.ok(atlas.includes('paintOut("'+name+'"'),"build-terrain.mjs shows "+name+" as it is");}
});
