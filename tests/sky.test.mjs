// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import * as S from "../src/sky-logic.mjs";
import {WEATHERS,sunPosition,TIME_PRESETS} from "../src/environment-logic.mjs";
import {SCENARIOS} from "../src/atc.mjs";
import {COLOUR_SIZE} from "../src/sky-shaders.mjs";
const root=new URL("../public/assets/sky/",import.meta.url),read=name=>fs.readFileSync(new URL(name,root)),list=JSON.parse(read("sky.json"));
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||""} ${a} vs ${b}`);
const colours=(field,i)=>({data:S.readColours(gunzipSync(read(list.fields[field].nodes[i].file)))});

test("every weather has a sky at every hour, from the ground to far above the clouds",()=>{
  for(const weather of Object.keys(WEATHERS))for(let h=0;h<24;h+=.25)for(const eye of [.005,.2,1,1.7,2.4,3.2,6,11]){
    const {elevation}=sunPosition(h),state=S.skyState(weather,elevation,eye,list.fields),field=list.fields[state.field];
    assert.ok(state.bare||field.light[state.light],weather+" at "+h);assert.ok(S.MOOD[state.mood]);assert.ok(weather==="clear"?state.near===null:list.fields[state.near.field].tile);
    // Colours are never stretched far beyond the heights of the sun they were calculated for.
    if(elevation>-12)assert.ok(elevation>=field.nodes[0].el-.01&&elevation<=field.nodes.at(-1).el+1.2,weather+" at "+h+": "+elevation);
  }
});
test("amount, kind and height of the clouds belong to the weather, never to the hour",()=>{
  for(const weather of Object.keys(WEATHERS)){
    assert.ok(S.PRESETS[weather],weather+" has layers");
    const seen=new Set(),deck=S.layOut(weather,list.fields);
    for(let h=0;h<24;h+=.5){const s=S.skyState(weather,sunPosition(h).elevation,.005,list.fields);seen.add([s.field,s.deck,s.scale].join());}
    assert.equal(seen.size,1,weather+" changes its clouds with the hour");
    if(deck){const {layers,main}=S.PRESETS[weather];near(deck.slab[0],layers[main].feet*.0003048,1e-9,weather);assert.ok(deck.deck>deck.slab[0]&&deck.slab[1]>deck.slab[0]);}
  }
  assert.equal(S.lightFor("broken",30,list.fields),"high");assert.equal(S.lightFor("broken",8,list.fields),"side");assert.equal(S.lightFor("broken",-1,list.fields),"under");assert.equal(S.lightFor("clear",30,list.fields),null);
  // At this place and date the sun sets behind an aircraft at the stand, not in its windscreen.
  const {bearing}=sunPosition(18.75);near(bearing,293,2);
});
test("the report on the radio names the clouds that are drawn",()=>{
  assert.equal(S.cloudReport("clear"),"NSC");assert.equal(S.cloudReport("broken"),"FEW020 BKN100");assert.equal(S.cloudReport("cloudy"),"FEW015 BKN025 OVC080");assert.equal(S.cloudReport("rain"),"FEW010 BKN018 OVC030");
  assert.equal(S.ceiling("scattered"),null);assert.equal(S.ceiling("broken"),10000);assert.equal(S.ceiling("rain"),1800);
  const words={FEW:"Few",SCT:"Scattered",BKN:"Broken",OVC:"Overcast"};
  for(const weather of Object.keys(WEATHERS)){
    const said=SCENARIOS.find(x=>x.weather===weather&&x.channel==="ATIS").lines.flatMap(l=>l.cues).map(c=>c.en).join(" ");
    if(weather!=="clear"&&weather!=="fog")for(const l of S.PRESETS[weather].layers)assert.ok(said.includes(`${words[l.amount]}, ${l.feet} feet.`),weather+": "+said);
  }
  // Share of the sky that is covered as seen from the ground, against the eighths of the report.
  const eighths={FEW:[.06,.31],SCT:[.31,.56],BKN:[.56,.94]};
  for(const [weather,{field,main,layers}] of Object.entries(S.PRESETS))if(main>=0){const [a,b]=eighths[layers[main].amount],{seen}=list.fields[field];assert.ok(seen>=a&&seen<b,weather+": "+seen);}
});
test("over a closed layer the sky is clear, and fog ends below it",()=>{
  const f=list.fields,top=S.layOut("rain",f).slab[1];
  assert.deepEqual([S.skyState("rain",40,.01,f).field,S.skyState("rain",40,top+.05,f).field],["grey","clear"]);
  assert.equal(S.skyState("rain",40,top-.05,f,true).above,true,"no flicker along the top");assert.equal(S.skyState("rain",40,top-.05,f,false).above,false);
  const fog=S.skyState("fog",40,.01,f);assert.equal(fog.bare,true);assert.equal(fog.near.sheet,S.FOG_SLAB);assert.equal(S.skyState("fog",40,.6,f).mood,"cloudy");assert.equal(S.skyState("broken",40,9,f).field,"broken","open layers go on below");
  assert.equal(S.clearAbove(620,0),620);near(S.clearAbove(620,1),38000,1);
  const deck=[1.5,2.4];let before=S.nearLayer(0,deck);
  for(let eye=0;eye<4;eye+=.02){const now=S.nearLayer(eye,deck);for(const k in now){assert.ok(now[k]>=0&&now[k]<=1);assert.ok(Math.abs(now[k]-before[k])<.4,k+" jumps at "+eye);}before=now;}
  near(S.nearLayer(2,deck).inside,1,1e-9);assert.equal(S.nearLayer(4,deck).inside,0);assert.equal(S.nearLayer(.3,deck).top,0);
});
test("colour tables are read and blended",()=>{
  assert.equal(S.fromHalf(0x3c00),1);assert.equal(S.fromHalf(0xc000),-2);near(S.fromHalf(0x3555),1/3,1e-3);
  for(const field of Object.keys(list.fields)){
    const n=list.fields[field].nodes;assert.ok(n.every((x,i)=>!i||x.el>n[i-1].el),field+" is sorted");
    n.forEach((_,i)=>{const {data}=colours(field,i);assert.ok(data.colours.every(x=>x>=0&&x<=120)&&data.air.every(x=>x>=0&&x<=60),field+i);});
  }
  assert.throws(()=>S.readColours(new Uint8Array(10)),/格式/);
  const nodes=list.fields.few.nodes,pair=S.nodesAround(nodes,10);assert.ok(pair.a.el<=10&&pair.b.el>=10&&pair.t>0&&pair.t<1);
  assert.equal(S.nodesAround(nodes,99).b,nodes.at(-1));assert.equal(S.nodesAround(nodes,-9).a,nodes[0]);assert.equal(S.nodesAround(nodes,10,()=>false),null);
  const only=S.nodesAround(nodes,10,n=>n===nodes[2]);assert.equal(only.a,nodes[2]);assert.equal(only.t,0);
  const d=S.developBetween(pair);assert.equal(d.sun.length,3);assert.ok(d.gamma>1&&d.gamma<2);
  const of={a:colours("few",3),b:colours("few",4),t:.5},out=S.paintColours(of,S.MOOD.clear);assert.equal(out.length,COLOUR_SIZE.width*COLOUR_SIZE.height*4);
  // Edge rows are doubled, so that no table shines into its neighbour.
  for(let k=0;k<5;k++)for(let x=0;x<64*4;x++){const row=r=>out[(k*66+r)*256+x];assert.equal(row(0),row(1));assert.equal(row(65),row(64));}
  const S2=64*64*3;near(out[256+0],(of.a.data.colours[0]+of.b.data.colours[0])/2,1e-6);near(out[(66+1)*256],(of.a.data.colours[S2]+of.b.data.colours[S2])/2,1e-6);
});
test("fog has no forms, rain is darker and greyer than clouds",()=>{
  const of={a:colours("grey",10),b:colours("grey",11),t:.3},cloudy=S.paintAir(of,S.MOOD.cloudy,48),rain=S.paintAir(of,S.MOOD.rain,48),fog=S.paintColours(of,S.MOOD.fog);
  const sum=a=>a.reduce((s,x,i)=>i%4<3?s+x:s,0);assert.ok(sum(rain)<sum(cloudy)*.9);assert.ok(cloudy.every(x=>x>=0));
  // On the screen the fog on the ground ends in the same grey as the sky above it.
  const film=S.developBetween({a:list.fields.grey.nodes[10],b:list.fields.grey.nodes[11],t:.3}),air=S.paintAir(of,S.MOOD.fog,8,undefined,film),level=S.developedLight([...fog.slice((66+2)*256,(66+2)*256+3)],film);
  S.filmed([...air.slice(0,3)]).forEach((x,c)=>near(x,level[c],.03,"fog"));
  const at=(k,x,y)=>fog[((k*66+y+1)*64+x)*4];assert.equal(at(2,9,20),0);assert.equal(at(3,9,20),0);near(at(1,3,20),at(1,50,20),1e-6);
});
test("a closed layer is bright at noon and as dark as before in the evening and at night",()=>{
  const nodes=list.fields.grey.nodes,plain={...S.MOOD.cloudy,noon:1},of=i=>({a:colours("grey",i),b:colours("grey",i),t:0});
  const mean=(i,mood)=>{const {gamma,keep,film}=nodes[i],d=S.paintColours(of(i),mood),c=[0,1,2].map(k=>d[(20+1)*256+32*4+k]*1+d[((66+20+1)*64+32)*4+k]);return S.developedLight(c,{gamma,keep,film})[1];};
  nodes.forEach(({el},i)=>{
    const more=mean(i,S.MOOD.cloudy)/mean(i,plain);
    if(el<=1.3)near(more,1,.02,"at "+el);else assert.ok(more>=1,"at "+el);
    if(el>=45)assert.ok(more>1.15,"at "+el+": "+more);
  });
  // The light of the air belongs to the same sky.
  const sum=a=>a.reduce((s,x,i)=>i%4<3?s+x:s,0);near(sum(S.paintAir(of(14),S.MOOD.cloudy,8))/sum(S.paintAir(of(14),plain,8)),S.MOOD.cloudy.noon,.02);
});
test("clouds move with the wind the radio reports, and never farther than their pictures allow",()=>{
  const [e,n]=S.windWay(10,S.CLOUD_WIND.low);near(e,-.07,1e-9);near(n,0,1e-9);
  assert.deepEqual(S.inPicture([1,0],[1,0],1),[1,0]);assert.deepEqual(S.inPicture([0,1],[1,0],-1),[0,-1]);
  // The eye going one way is the clouds going the other.
  assert.deepEqual(S.movedIn([0,0],[2,1],[1,0],1),[-2,-1]);
  for(const way of [[.1,0],[3,4],[500,-20]]){const h=S.held(way,2);assert.ok(Math.hypot(...h)<=2);near(h[0]*way[1],h[1]*way[0],1e-6);}
  for(const x of [-400.3,-12.7,0,13,77.77]){const c=S.cutBack(x,25.6);assert.ok(Math.abs(c)<=12.8);near((x-c)/25.6%1,0,1e-9);}
  assert.equal(S.tiledFor(.01,.2,2.8),0);assert.equal(S.tiledFor(.01,2,2.8),1);assert.equal(S.tiledFor(2.5,0,2.8),1);
  assert.equal(S.flies(.01,.01),false);assert.equal(S.flies(.3,0),true);assert.ok(S.turnAllowed(85)>S.turnAllowed(5)*3);
});
test("the sun passes a height twice a day",()=>{
  const at=h=>sunPosition(h).elevation;for(const e of [-5,-1,10]){near(at(S.hourOfSun(at,e,true)),e,1e-3);near(at(S.hourOfSun(at,e,false)),e,1e-3);}
});
test("files match their list, and one sky stays small",()=>{
  const names=Object.keys(list.files);assert.deepEqual(fs.readdirSync(root).filter(f=>f!=="sky.json"&&f!=="NOTICE.txt").sort(),names.sort());
  for(const name of names){const b=read(name);assert.equal(b.length,list.files[name].bytes,name);assert.equal(createHash("sha256").update(b).digest("hex"),list.files[name].sha256,name);}
  const size=(...n)=>n.reduce((s,x)=>s+list.files[x].bytes,0);
  const {front}=list,widest=l=>Math.max(...l);
  const memory={},r8=n=>n*n*4/3,w=name=>r8(list.files[name].width);
  for(const [name,f] of Object.entries(list.fields)){
    const tables=2*widest(f.nodes.map(n=>size(n.file))),high=f.high?[f.high]:[];
    if(!f.light){assert.ok(size(...high)+tables<=700e3);memory[name]=w(f.high);continue;}
    const fronts=f.front?["under","side","high"].map(l=>size(front.through,front[l])):[0];
    const light=widest(Object.values(f.light).map(l=>size(l.file,l.small)));
    assert.ok(size(f.through.file,f.through.small,f.fill,...high)+light+widest(fronts)+tables<=700e3,name+" is too large");assert.ok(size(f.tile)<=270e3,name);
    assert.ok(f.slab[0]<f.deck&&f.slab[0]<f.slab[1]&&f.relief>0,name);
    memory[name]=w(f.through.file)+w(Object.values(f.light)[0].file)+r8(512)+high.reduce((s,h)=>s+w(h),0)+(f.front?w(front.through)+w(front.high):0);
  }
  // On the graphics card, one byte for each point and a third more for the smaller copies: two skies during a change, or one with the pieces for flights.
  const tables=2*COLOUR_SIZE.width*COLOUR_SIZE.height*8,tile=4*r8(1024),
    // sky.mjs holds every file once: what both skies show counts once.
    shared=(a,b)=>{const p=list.fields[a],q=list.fields[b];return (p.front&&q.front?w(front.through):0)+(p.high&&p.high===q.high?w(p.high):0);};
  for(const a in memory){assert.ok(memory[a]+tile+tables<=24*2**20,a);for(const b in memory)assert.ok(memory[a]+memory[b]-shared(a,b)+tables<=24*2**20,a+" to "+b);}
});
test("sky.mjs only asks sky-logic.mjs for what it has",()=>{
  const code=fs.readFileSync(new URL("../src/sky.mjs",import.meta.url),"utf8");
  for(const [,name] of code.matchAll(/\bS\.(\w+)/g))assert.ok(name in S,"S."+name);
});

test("the lamps of the city light the clouds only once the sun is well down",()=>{
  assert.equal(S.cityGlow(40),0);assert.equal(S.cityGlow(0),0);assert.equal(S.cityGlow(-2),0);
  assert.ok(S.cityGlow(-5)>.2&&S.cityGlow(-5)<.8);assert.equal(S.cityGlow(-9),1);assert.equal(S.cityGlow(-40),1);
  assert.ok(Math.abs(Math.hypot(...S.CITY)-1)<1e-9,"a direction");
});
