// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {LATER,createEquipment,nearCover} from "../src/aircraft-equipment.mjs";
import {AIRCRAFT_PARTS,uncovered} from "../src/aircraft-parts.mjs";
import {DownloadError,PRIORITY} from "../src/download.mjs";
import {createProgress,partText,statusText} from "../src/progress-logic.mjs";
import {initialState} from "../src/sim.mjs";

const META={sha256:"a",equipment:{sha256:"b",bytes:120000}},FAR=[-30,5,40],NEAR=LATER.find(p=>p.id==="BayRadome").pivot;
const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
/** The loader with a connection of our own: each request waits until the test answers it. */
function kit({read=async()=>{},lists=[META]}={}){
  const requests=[],progress=createProgress(),shown=[];
  const fetchFile=(url,options)=>new Promise((resolve,reject)=>{
    requests.push({url,...options,resolve,reject});options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true});
  });
  const equipment=createEquipment({url:"equipment.glb",list:"aircraft.json",meta:META,read:async(...a)=>{await read(...a);shown.push(a[0]);},progress,fetchFile,fetchList:async()=>lists.shift()});
  return {equipment,requests,progress,shown};
}

/** The site is newer than the aircraft: trying again would fail for ever, so the button builds the 3D view anew. */
function expectOffer({equipment,progress}){
  assert.deepEqual([statusText(progress).text,statusText(progress).action],["蓋子裡的設備有新版本，重新載入 3D 畫面即可套用","apply"]);
  progress.offer("sharp");assert.match(statusText(progress).text,/清晰的座艙圖片已下載/);assert.match(statusText(progress).text,/蓋子裡的設備有新版本/,"each with its own reason");progress.done("sharp");
  assert.equal(progress.failed.length,0);assert.equal(progress.get("covers").retry,undefined);
  equipment.update(false,FAR);equipment.update(true,FAR);assert.equal(progress.get("covers").state,"waiting","opening the next cover changes nothing");
}

test("while all covers are shut and nobody is near, nothing under them is fetched or drawn",()=>{
  const {equipment,requests,progress}=kit(),parked=initialState();
  assert.ok(LATER.length>40);
  for(const part of LATER)assert.equal(uncovered(part,parked),false,part.id+" would be drawn behind its shut cover");
  equipment.update(false,FAR);equipment.update(false,null);
  assert.equal(requests.length,0);assert.equal(equipment.state,"none");assert.equal(progress.get("covers"),undefined);
  assert.equal(nearCover(FAR),false);assert.equal(nearCover(NEAR),true);
});
test("coming near fetches it in the background, opening a cover ahead of everything else",async()=>{
  const {equipment,requests,progress,shown}=kit();
  equipment.update(false,NEAR);equipment.update(false,NEAR);
  assert.equal(requests.length,1);assert.equal(requests[0].priority,PRIORITY.near);assert.equal(requests[0].bytes,120000);assert.equal(requests[0].sha256,"b");
  equipment.update(true,NEAR);equipment.update(true,NEAR);await wait();
  assert.equal(requests.length,2);assert.ok(requests[0].signal.aborted);assert.equal(requests[1].priority,PRIORITY.asked);
  requests[1].onProgress(60000);assert.match(statusText(progress).text,/^蓋子裡的設備下載中/);assert.match(partText(progress.get("covers")),/^下載中 0\.1／0\.1 MB/);
  requests[1].resolve({buffer:"bytes"});await wait();
  assert.equal(equipment.state,"ready");assert.deepEqual(shown,[{buffer:"bytes"}]);assert.equal(partText(progress.get("covers")),"正常");
  equipment.update(true,NEAR);assert.equal(requests.length,2);
});
test("a failure is said on the screen and in the diagnostics, and can be tried again",async t=>{
  t.mock.method(console,"warn",()=>{});
  const {equipment,requests,progress}=kit();
  equipment.update(true,FAR);requests[0].reject(new DownloadError("伺服器回應 404（equipment.glb）",{final:true}));await wait();
  assert.equal(equipment.state,"failed");
  const status=statusText(progress);assert.equal(status.text,"沒有載入成功：蓋子裡的設備");assert.equal(status.action,"retry");
  assert.equal(partText(progress.get("covers")),"失敗：伺服器回應 404（equipment.glb）");
  equipment.update(true,NEAR);assert.equal(requests.length,1,"it does not go on by itself with every picture");
  progress.get("covers").retry();assert.equal(requests.length,2);requests[1].reject(new Error("offline"));await wait();
  equipment.update(false,FAR);equipment.update(true,FAR);assert.equal(requests.length,3,"opening a cover once more asks again");
  requests[2].resolve({buffer:"bytes"});await wait();assert.equal(equipment.state,"ready");assert.equal(statusText(progress),null);
});
test("after an update of the site only equipment that fits the aircraft on the screen is shown",async t=>{
  t.mock.method(console,"warn",()=>{});
  const damaged=()=>new DownloadError("檔案不完整",{damaged:true}),same={...META,equipment:{sha256:"c",bytes:130000}};
  const good=kit({lists:[same]});good.equipment.update(true,FAR);good.requests[0].reject(damaged());await wait();
  assert.equal(good.requests[1].sha256,"c");good.requests[1].resolve({});await wait();assert.equal(good.equipment.state,"ready");
  const other=kit({lists:[{...same,sha256:"another"}]});other.equipment.update(true,FAR);other.requests[0].reject(damaged());await wait();await wait();
  assert.equal(other.requests.length,1);expectOffer(other);
});
test("leaving stops the download and says nothing more about it",async()=>{
  const {equipment,requests,progress}=kit();equipment.update(true,FAR);equipment.dispose();await wait();
  assert.ok(requests[0].signal.aborted);assert.equal(equipment.state,"none");assert.equal(progress.get("covers"),undefined);
});
test("each cover shows a face of its own from inside before the rest has arrived",()=>{
  const inner=AIRCRAFT_PARTS.filter(p=>/Inside$/.test(p.id));assert.ok(inner.length>=14);
  for(const part of inner)assert.ok(!part.later,part.id+" would be missing in an open cover until the download is done");
});
test("under an open cover the closed one opposite has its inner side as well",()=>{
  const drawn=door=>{const s=initialState();s.access.at[door]=1;return new Set(AIRCRAFT_PARTS.filter(p=>/Inside$/.test(p.id)&&uncovered(p,s)).map(p=>p.id));};
  for(const engine of [1,2])for(const door of ["cowl"+engine+"L","cowl"+engine+"R","oil"+engine])
    assert.deepEqual([...drawn(door)].sort(),["FanCowl"+engine+"LInside","FanCowl"+engine+"RInside","OilDoor"+engine+"Inside"],door);
  for(const door of ["apuL","apuR"])assert.deepEqual([...drawn(door)].sort(),["HatchApuLInside","HatchApuRInside"],door);
  assert.deepEqual([...drawn("water")],["HatchWaterInside"]);
});
test("with a list from before this file existed it says so, and the other downloads go on",async t=>{
  t.mock.method(console,"warn",()=>{});
  let distrusted=0;const progress=createProgress(),equipment=createEquipment({url:"equipment.glb",list:"aircraft.json",meta:{sha256:"old"},read(){},progress,distrustLists:()=>distrusted++,fetchFile:()=>assert.fail("nothing to fetch")});
  equipment.update(true,FAR);assert.doesNotThrow(()=>statusText(progress));await wait();
  expectOffer({equipment,progress});assert.equal(distrusted,1,"the new aircraft must not come from the same old list");
});
