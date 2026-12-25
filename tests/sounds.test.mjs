// SPDX-License-Identifier: GPL-2.0-only
// What the page tells its sounds while time passes, with sounds that only take notes. What is heard is in tests/audio.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";

const elements=new Map();
globalThis.document={baseURI:"https://example.org/",getElementById:id=>elements.get(id)||elements.set(id,{textContent:"",append(){}}).get(id),createElement:()=>({append(){},classList:{toggle(){}},addEventListener(){}})};
const {createSounds}=await import("../src/sounds.mjs");

async function start(){
  const notes=[],player={playing:null,scenarios:[],player:{}};
  const parts={
    sound:{createAudio:()=>({failures:new Map(),unlock(){},setVolume(){},setPlace(){},setSpeed:speed=>notes.push(["speed",speed]),sync:()=>notes.push(["sync"])})},
    radio:{createAtc:()=>player,createTower:()=>({tick(){}})},chatter:{createChatter:()=>({tick:seconds=>notes.push(["chatter",seconds])})}
  };
  const sounds=createSounds({settings:{volume:{},weather:"clear",time:12},progress:{get(){},start(){},done(){},fail(name,error){throw error;}},subtitle:{},
    getState:()=>({}),getPlace:()=>"inside",getFacts:()=>({}),isFresh:()=>false,load:async name=>parts[name]});
  await sounds.start();sounds.tick(.25,true);await null;await null;notes.length=0;
  return {sounds,notes,player};
}
test("the sounds learn how fast time runs before they hear what has changed",async()=>{
  const {sounds,notes}=await start();sounds.passed({},16);assert.deepEqual(notes,[["speed",16],["sync"]]);
});
test("nobody begins to speak by himself in fast time, but what is being said goes on",async()=>{
  const {sounds,notes,player}=await start();
  sounds.tick(.25,true,true);assert.deepEqual(notes,[]);
  player.playing="metar";sounds.tick(.25,true,true);player.playing=null;sounds.tick(.25,true,false);assert.equal(notes.length,2);
});
