// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {KNOT,REPORTED} from "../src/air-logic.mjs";
import {WEATHERS} from "../src/environment-logic.mjs";
import {WINDS,createWind,crosswindOf,headwindOf,restless,windAt} from "../src/wind-logic.mjs";

test("every weather has its wind, and in clear weather it is the one that the tower says and the flight uses",()=>{
  assert.deepEqual(Object.keys(WINDS),Object.keys(WEATHERS));
  assert.equal(WINDS.clear.mean*KNOT,REPORTED.headwind);assert.equal(WINDS.clear.from,90);
  assert.deepEqual([WINDS.rain.mean,WINDS.rain.gust],[14,25]);
  // A gust is reported when it is 10 kt above the mean.
  for(const w of Object.values(WINDS))assert.ok(w.gust===null||w.gust-w.mean>=10);
});
test("the wind stays between its limits, really reaches a gust, and never jumps, not even at the full hour",()=>{
  for(const [id,{mean,gust}] of Object.entries(WINDS)){
    let low=99,high=0,most=0,before=windAt(id,-1/60).speed;
    for(let i=0;i<=3600*60;i++){
      const {speed,from,gust:share}=windAt(id,i/60);low=Math.min(low,speed);high=Math.max(high,speed);most=Math.max(most,Math.abs(speed-before));before=speed;
      assert.ok(from>=82&&from<=98&&share>=0&&share<=1);
    }
    assert.ok(low>=mean*.88-1e-9&&high<=(gust??mean*1.12)+1e-9,id+" "+low+" "+high);
    if(gust)assert.ok(high>gust-.1,"never the whole gust: "+high);
    assert.ok(most<.25,id+" jumps by "+most);
  }
  assert.ok(Math.abs(windAt("rain",3600).speed-windAt("rain",0).speed)<1e-9);
  assert.throws(()=>restless([[1.5,1,0]]));
});
test("the mean, which flight may use, does not follow the gust",()=>{
  for(let t=0;t<600;t+=7)assert.equal(windAt("rain",t).mean,14);
});
test("another weather changes the wind gently",()=>{
  const wind=createWind("clear");wind.at(100);wind.setWeather("rain",100);wind.setWeather("rain",103);
  let before=wind.at(100).speed;assert.equal(before,windAt("clear",100).speed);
  for(let t=100;t<106;t+=1/60){const {speed}=wind.at(t);assert.ok(Math.abs(speed-before)<.3,"at "+t);before=speed;}
  assert.deepEqual(wind.at(106),windAt("rain",106));assert.equal(wind.weather,"rain");
});
test("a wind from ahead and from the right",()=>{
  assert.equal(headwindOf(90,10,90),10);assert.ok(Math.abs(crosswindOf(180,10,90)-10)<1e-9);assert.ok(Math.abs(headwindOf(270,10,90)+10)<1e-9);
});
