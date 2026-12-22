// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createGesture,createDoubleTap,tapMeaning} from "../src/gesture-logic.mjs";

/** A gesture that writes down what it calls, and short ways to send it events. */
function hand(){
  const log=[],on=new Proxy({},{get:(_,name)=>(...values)=>{log.push([name,...values]);}}),g=createGesture(on);
  const names=()=>{const out=log.map(entry=>entry[0]);log.length=0;return out.join(" ");};
  return {g,log,names,down:(id,x,y,time,more)=>g.down({id,x,y,time,slop:10,...more})};
}
test("a press acts when the finger is lifted, however long it lasted",()=>{
  for(const length of [30,5000]){
    const {g,log,down}=hand();down(1,50,60,1000);assert.deepEqual(log,[],"nothing happens on the way down");
    g.move(1,56,67,1010);g.up(1,56,67,1000+length); // 9.2 px
    assert.deepEqual(log,[["tap",{x:50,y:60,downTime:1000,time:1000+length}]]);assert.equal(g.state,"idle");
  }
});
test("eleven pixels are a look around, nine are a slip; a mouse may slip seven",()=>{
  const {g,names,down}=hand();
  down(1,0,0,0);g.move(1,9,0,10);assert.equal(g.state,"press");g.move(1,11,0,20);assert.equal(g.state,"look");
  assert.equal(names(),"cancel lookStart");
  g.move(1,0,0,30);g.up(1,0,0,40);assert.equal(names(),"look lookEnd","coming back does not bring the press back");
  down(1,0,0,100,{slop:7});g.move(1,8,0,110);assert.equal(g.state,"look");
});
test("looking around starts from where the finger is by then, so the picture does not jump",()=>{
  const {g,log,down}=hand();down(1,0,0,0);g.move(1,30,40,10);g.move(1,33,44,20);
  assert.deepEqual(log.at(-1),["look",3,4,20]);assert.equal(log.filter(e=>e[0]==="look").length,1);
});
test("a swipe that reports its movement only at the end does not press",()=>{
  const {g,names,down}=hand();down(1,0,0,0);g.up(1,60,0,50);assert.equal(names(),"cancel lookStart lookEnd");
});
test("the name appears after a tenth of a second, once, and only while the finger rests",()=>{
  const {g,names,down}=hand();down(1,0,0,1000);g.tick(1099);assert.equal(names(),"");g.tick(1101);g.tick(1300);assert.equal(names(),"hold");
  g.up(1,0,0,1400);assert.equal(names(),"tap");
  down(1,0,0,2000);g.move(1,50,0,2050);names();g.tick(2200);assert.equal(names(),"");
});
test("a finger that stops a moving picture operates nothing but may look around",()=>{
  const {g,names,down}=hand();down(1,0,0,0,{inert:true});g.tick(200);g.up(1,0,0,300);assert.equal(names(),"");
  down(1,0,0,400,{inert:true,inGrip:true});g.move(1,40,0,450);assert.equal(names(),"lookStart");assert.equal(g.state,"look");
});
test("only a drag that begins in the ring slides, however long the finger rested before",()=>{
  for(const rest of [20,5000]){
    const {g,log,names,down}=hand();down(1,0,0,0,{inGrip:true});g.move(1,3,-14,rest);g.move(1,3,-30,rest+10);g.up(1,3,-30,rest+20);
    assert.deepEqual(log.slice(1),[["slideStart",3,-14,3,-14],["slide",3,-30],["slideEnd"]]);names();
    down(1,0,0,9000);g.move(1,3,-14,9000+rest);assert.equal(g.state,"look");assert.equal(names(),"cancel lookStart");
  }
});
test("a second finger does not disturb a slide",()=>{
  const {g,names,down}=hand();down(1,0,0,0,{inGrip:true});g.move(1,20,0,10);names();
  down(2,100,100,20);g.move(2,150,100,30);assert.equal(names(),"");g.up(2,150,100,40);g.move(1,40,0,50);g.up(1,40,0,60);assert.equal(names(),"slide slideEnd");
  assert.equal(g.state,"idle");down(3,0,0,70);assert.equal(g.state,"press","no finger is left over");
});
test("two fingers zoom about their middle; one that is left looks around without a jump",()=>{
  const {g,log,names,down}=hand();down(1,100,0,0);down(2,200,0,10);assert.equal(names(),"cancel");
  g.move(2,300,0,20);assert.deepEqual(log.pop(),["zoom",50,0,2,200,0]);
  g.up(1,100,0,30);assert.equal(g.state,"look");names();g.move(2,310,5,40);assert.deepEqual(log.pop(),["look",10,5,40]);
  g.up(2,310,5,50);assert.deepEqual(log.pop(),["lookEnd",50,true]);
  down(1,0,0,100);g.move(1,30,0,110);names();down(2,90,0,120);assert.equal(names(),"lookEnd");assert.equal(g.state,"zoom");
});
test("a finger taken by the system leaves nothing behind and presses nothing",()=>{
  const {g,log,names,down}=hand();down(1,0,0,0);g.cancel(1,10);assert.equal(names(),"cancel");
  down(1,0,0,100);g.move(1,40,0,110);names();g.cancel(1,120);assert.deepEqual(log.pop(),["lookEnd",120,false]);
  down(1,0,0,200);down(2,50,0,210);names();g.cancel(1,220);assert.equal(g.state,"look","the other finger stays");
  g.cancel(1,230);assert.equal(g.state,"look","the browser reports the end once more");g.up(2,50,0,240);names();
  down(5,0,0,300);g.move(5,30,0,310);assert.equal(names(),"cancel lookStart","one finger looks around, it does not zoom");
});
test("a finger whose end was never reported does not block the next press",()=>{
  const {g,names,down}=hand();down(1,0,0,0);down(1,5,5,900);g.up(1,5,5,950);assert.equal(names(),"cancel tap");
});
test("another view or a hidden page forgets every finger",()=>{
  for(const [prepare,said] of [[()=>{},""],[h=>h.down(1,0,0,0),"cancel"],[h=>{h.down(1,0,0,0,{inGrip:true});h.g.move(1,30,0,5);},"slideEnd"],
    [h=>{h.down(1,0,0,0);h.g.move(1,30,0,5);},"lookEnd"],[h=>{h.down(1,0,0,0);h.down(2,9,9,1);},""]]){
    const h=hand();prepare(h);h.names();h.g.reset();assert.equal(h.names(),said);assert.equal(h.g.state,"idle");
    h.g.move(1,99,99,20);h.g.up(1,99,99,30);assert.equal(h.names(),"");
  }
});
test("whatever the fingers do, everything that starts also ends",()=>{
  let seed=11;const random=n=>(seed=(seed*16807)%2147483647)%n;
  for(let round=0;round<300;round++){
    const h=hand(),open=new Set();let time=0;
    for(let i=0;i<60;i++){
      const id=random(3),x=random(60),y=random(60);time+=random(200);
      [()=>{h.down(id,x,y,time,{inGrip:!!random(2),inert:!random(4)});open.add(id);},()=>h.g.move(id,x,y,time),()=>h.g.up(id,x,y,time),()=>h.g.cancel(id,time),()=>h.g.tick(time)][random(5)]();
    }
    for(let id=0;id<3;id++)h.g.up(id,0,0,time+1);
    assert.equal(h.g.state,"idle");
    const calls=h.log.map(e=>e[0]),count=name=>calls.filter(c=>c===name).length;
    assert.equal(count("slideStart"),count("slideEnd"));assert.equal(count("lookStart"),count("lookEnd"));
    for(let i=0;i<calls.length;i++)if(calls[i]==="slide")assert.ok(["slide","slideStart"].includes(calls[i-1]));
  }
});
test("what a tap means",()=>{
  const press={unavailable:false},lever={grip:{}},none={control:null,crowded:false,selected:false,second:false};
  assert.equal(tapMeaning({...none,control:press}),"operate");assert.equal(tapMeaning({...none,control:press,crowded:true}),"approach");
  assert.equal(tapMeaning({...none,control:lever,selected:true}),"select");
  assert.equal(tapMeaning(none),"mark");assert.equal(tapMeaning({...none,selected:true}),"close");
  assert.equal(tapMeaning({...none,selected:true,second:true}),"reset");
});
test("two quick taps on empty space belong together; taps on a control never do",()=>{
  const tap=(x,downTime,time=downTime+50)=>({x,y:0,downTime,time}),fresh=()=>{const f=createDoubleTap();f(tap(0,0),false);return f;};
  assert.equal(fresh()(tap(20,300),false),true);assert.equal(fresh()(tap(20,400),false),false);assert.equal(fresh()(tap(40,300),false),false);
  assert.equal(fresh()(tap(0,300),true),false);
  const three=fresh();three(tap(0,200),false);assert.equal(three(tap(0,400),false),false,"the third tap starts afresh");
  const mixed=fresh();mixed(tap(0,100),true);assert.equal(mixed(tap(0,200),false),false);
});
