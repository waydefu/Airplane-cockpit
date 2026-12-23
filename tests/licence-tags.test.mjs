// SPDX-License-Identifier: GPL-2.0-only
// What the website publishes and what its source archive holds must fit GPL-2.0-only, and what was taken out for its
// licence or origin must not come back. See docs/LICENSE-REVIEW.zh-TW.md.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {readTar,writeTar} from "../scripts/tar.mjs";
import {PAD,PERIOD,RATE,synthesise} from "../scripts/synth-aircond.mjs";
import {WORDS} from "../scripts/draw-checklist.mjs";

const root=new URL("../",import.meta.url),read=name=>fs.readFileSync(new URL(name,root)),sha=b=>createHash("sha256").update(b).digest("hex");
const V3=/GPL[\s_-]*(?:v|version|ver\.?)?[\s_.-]*3|General Public Licen[sc]e[^]{0,40}?version 3|licenses\/gpl-3/i;
const VENDOR="vendor/flightgear-a320/",CARD=VENDOR+"Models/FlightDeck/res/checklist.png";
const archive=readTar(zlib.gunzipSync(read("public/assets/a320/flightgear-source.tar.gz")));
const others=fs.readdirSync(new URL("public/assets/a320/",root)).filter(f=>/\.tar\.gz$/.test(f)&&f!=="flightgear-source.tar.gz").map(f=>readTar(zlib.gunzipSync(read("public/assets/a320/"+f))));
/** What a file says about itself: everything outside sound and picture data, with packed texts unpacked. */
function words(name,data){
  const out=[];
  if(data.toString("latin1",0,4)==="RIFF")for(let p=12;p+8<=data.length;){
    const type=data.toString("latin1",p,p+4),size=data.readUInt32LE(p+4);
    if(type!=="data")out.push(data.subarray(p,p+8+size));
    p+=8+size+(size&1&&data[p+8+size]===0?1:0); // some writers forget the byte that makes the length even
  }else if(data.readUInt32BE?.(0)===0x89504e47)for(let p=8;p+12<=data.length;){
    const size=data.readUInt32BE(p),type=data.toString("latin1",p+4,p+8),body=data.subarray(p+8,p+8+size),end=body.indexOf(0);
    if(type==="zTXt")out.push(body.subarray(0,end),zlib.inflateSync(body.subarray(end+2)));
    else if(type!=="IDAT")out.push(body);
    p+=12+size;
  }else out.push(data); // texts, JPEG and MP3: as they are
  return Buffer.concat(out).toString("latin1").replaceAll("\0","");
}
const audio=fs.readdirSync(new URL("public/audio/",root),{recursive:true}).filter(f=>/\.(mp3|wav|ogg|m4a|opus|flac)$/.test(f)).map(f=>"public/audio/"+f.replaceAll("\\","/"));

test("the search finds a tag of GPL v3 where the removed recordings had it",()=>{
  for(const text of ["Licensed under GPL v3","GPL v3","GPL-3.0-only","GPLv3+","GNU General Public License as published, version 3"])assert.match(text,V3);
  for(const text of ["GPL 2.0+","GPL-2.0-only","GNU General Public License version 2","GPL v2"])assert.doesNotMatch(text,V3);
  const note=Buffer.from("INFOICMT\x07\0\0\0GPL v3\0\0","latin1"),riff=Buffer.alloc(12+8+3+8+note.length); // sound data of odd length, not made even
  riff.write("RIFF",0);riff.write("WAVEdata",8);riff.writeUInt32LE(3,16);riff.fill(1,20,23);riff.write("LIST",23);riff.writeUInt32LE(note.length,27);note.copy(riff,31);
  assert.match(words("a.wav",riff),V3);
});
test("no published sound and no file of the source archive is marked GPL v3",()=>{
  assert.ok(audio.length>80,"sounds found: "+audio.length);assert.ok(archive.size>110,"files in the archive: "+archive.size);
  for(const name of audio)assert.doesNotMatch(words(name,read(name)),V3,name);
  for(const list of [archive,...others])for(const [name,data] of list)if(name!=="CHANGES.txt")assert.doesNotMatch(words(name,data),V3,name); // which says what was removed
});
test("the removed recordings and the scanned card are nowhere",()=>{
  // SHA-256 of A320_aircond.wav, crc.wav, checklist.png, the air conditioning made from the first, and upstream's archive and model.
  const gone=new Set(["4411cd673fb939c0aa9b21a35c9b654d16d7f8520e838d828c86f6f58c9c6c90","93d143cf86bc184db8cd714505ca4ce34e2d2468354b098188b7e3d236f77daa","db65d7a31bd6b6fafa64b9246a7e20d9a9709e28271e9f0a311058d13b526b3d",
    "2bc8953fb6c26a33f5eb089043d7a5b00e5169262a9adaf0406023cdaa48b41b","575e1c38d2d3d0a44402fbc6f8705fbd723e18d667dde692fb9bae59ec9a348d","88ff24458c02be20f2038451681959bfeb95dada38f743dd29040b23a3b219e2"]);
  for(const [name,data] of [archive,...others].flatMap(a=>[...a])){assert.ok(!gone.has(sha(data)),name);assert.doesNotMatch(name,/aircond|\bcrc\b/i);}
  for(const f of fs.readdirSync(new URL("public/",root),{recursive:true,withFileTypes:true}))if(f.isFile())
    assert.ok(!gone.has(sha(fs.readFileSync(f.parentPath+"/"+f.name))),f.name);
  const glb=read("public/assets/a320/cockpit.glb"),length=glb.readUInt32LE(12),json=JSON.parse(glb.subarray(20,20+length));
  const pictures=json.images.map(({name,bufferView})=>{const v=json.bufferViews[bufferView];return [name,glb.subarray(28+length+v.byteOffset,28+length+v.byteOffset+v.byteLength)];});
  for(const [name,data] of pictures)assert.ok(!gone.has(sha(data)),name);
  assert.deepEqual(sha(pictures.find(([name])=>name==="checklist.png")[1]),sha(archive.get(CARD)),"cockpit.glb shows another card than the archive");
});
test("the archive says what was changed and keeps licence, authors and the source of the card",()=>{
  const changes=archive.get("CHANGES.txt").toString();
  for(const name of ["Sounds/SASA/A320_aircond.wav","Sounds/Cockpit/crc.wav","Models/FlightDeck/res/checklist.png"])assert.ok(changes.includes(VENDOR+name),name);
  assert.match(changes,/Changed on 20\d\d-\d\d-\d\d by/);
  assert.match(archive.get(VENDOR+"LICENSE").toString(),/GNU GENERAL PUBLIC LICENSE\s+Version 2/);
  assert.match(archive.get(VENDOR+"README.copyright.md").toString(),/Semir Gebran/);
  for(const name of ["THIRD_PARTY_NOTICES.md","scripts/convert-aircraft.mjs",VENDOR+"REVISION"])assert.ok(archive.has(name),name);
  assert.deepEqual(archive.get("scripts/draw-checklist.mjs"),read("scripts/draw-checklist.mjs"),"the drawing changed: run scripts/clean-sources.mjs again");
  assert.match(read("public/assets/a320/NOTICE.txt").toString(),/A320_aircond\.wav[^]*crc\.wav[^]*checklist\.png/);
});
test("the card says that it is not for flight",()=>{
  assert.match(WORDS.small,/示意.*NOT FOR FLIGHT/);
  const png=archive.get(CARD);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1024,512]);
});
test("the air conditioning is calculated, without a seam, as long as the player expects",()=>{
  const {files}=JSON.parse(read("public/audio/a320/sources.json")),entry=files["aircond.mp3"],loop=synthesise();
  assert.ok(entry.synthesised);assert.equal(entry.loopStart,+(PAD/RATE).toFixed(6));assert.equal(entry.loopEnd,+((PAD+PERIOD)/RATE).toFixed(6));
  let power=0,peak=0,jump=0;
  for(let i=0;i<PERIOD;i++){power+=loop[i]**2;peak=Math.max(peak,Math.abs(loop[i]));if(i)jump=Math.max(jump,Math.abs(loop[i]-loop[i-1]));}
  assert.ok(Math.abs(loop[0]-loop[PERIOD-1])<=jump);
  const level=10*Math.log10(power/PERIOD);assert.ok(level>-29.2&&level<-27.2,"level "+level);assert.ok(peak<.3);
});
test("a written archive is read back the same, whatever wrote it",()=>{
  const files=new Map([["b/two.bin",Buffer.from([0,255,7])],["a.txt",Buffer.from("字")]]),tar=writeTar(files,1e9);
  assert.deepEqual([...readTar(tar)].map(([n,d])=>[n,Buffer.from(d)]),[["a.txt",files.get("a.txt")],["b/two.bin",files.get("b/two.bin")]]);
  assert.deepEqual(writeTar(files,1e9),tar);
});
