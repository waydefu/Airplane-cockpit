import test from "node:test";
import assert from "node:assert/strict";
import {BLOWN,RUNNER,SIZE,TILE,dropPicture,lyingDrops,spread,widestStill} from "../src/glass-drops-logic.mjs";

const random=seed=>()=>(seed=seed*16807%2147483647)/2147483647;
const drops=lyingDrops(random(4321));

test("a rain drop becomes wider on the glass, and one that is too heavy runs",()=>{
  assert.ok(spread(50)>1.7&&spread(50)<1.8,"a cap of the same volume");
  assert.ok(spread(30)>spread(50)&&spread(90)<spread(50),"the flatter, the wider");
  assert.ok(widestStill(30)>widestStill(45)&&widestStill(45)>widestStill(60),"the steeper the pane, the smaller");
  for(const lean of [30,45,60])assert.ok(widestStill(lean)>4&&widestStill(lean)<6,`${lean} degrees`);
});
test("the drops that lie on the glass are as large as real ones, many small and few large",()=>{
  const mm=drops.map(d=>d.width*1000);
  assert.ok(Math.min(...mm)>=.5&&Math.max(...mm)<=5);
  assert.ok(Math.max(...mm)<=widestStill(30),"none is so heavy that it had to run");
  const under=x=>mm.filter(w=>w<x).length/mm.length;
  assert.ok(under(1.5)>.3&&under(2.7)>.65&&under(4)>.9&&under(4)<1,"sizes differ");
  const wet=mm.reduce((sum,w)=>sum+Math.PI*w*w/4,0)/(TILE*1000)**2;assert.ok(wet>.12&&wet<.25,`${wet} of the glass`);
});
test("no drop touches another or the edge of the picture, which repeats",()=>{
  for(const d of drops)for(const at of [d.x,d.y])assert.ok(at-d.width/2>0&&at+d.width/2<TILE);
  const byX=[...drops].sort((a,b)=>a.x-b.x);
  for(let i=0;i<byX.length;i++)for(let j=i+1;j<byX.length&&byX[j].x-byX[i].x<.006;j++)
    assert.ok(Math.hypot(byX[j].x-byX[i].x,byX[j].y-byX[i].y)>(byX[i].width+byX[j].width)/2);
  const p=dropPicture(random(4321));let water=0;
  for(let i=0;i<SIZE;i++)for(const k of [i,(SIZE-1)*SIZE+i,i*SIZE,i*SIZE+SIZE-1])assert.equal(p[k*4+3],0);
  for(let i=3;i<p.length;i+=4)water+=p[i];assert.ok(water/255/SIZE/SIZE>.12);
});
test("a running drop is larger than those that stay, its thread thinner and short",()=>{
  assert.ok(RUNNER.least*2>=.003&&RUNNER.most*2<=.006);
  assert.ok(RUNNER.thread*2<RUNNER.least&&RUNNER.bead<RUNNER.least&&RUNNER.longest<=.12);
  assert.ok(BLOWN[0]<BLOWN[1]);
});
