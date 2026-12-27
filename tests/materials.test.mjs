// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {sunLid} from "../src/sun-lid-logic.mjs";
import * as M from "../src/materials-logic.mjs";
import {interiorLight} from "../src/environment-logic.mjs";

function sidecar(){
  // Vertex v of all meshes together has the bytes v*10+0..7: four for surfaceA, four for surfaceB.
  const data=new Uint8Array(5*8);for(let v=0;v<5;v++)for(let k=0;k<8;k++)data[k*5+v]=v*10+k;
  return {data,json:{modelHash:"abc",meshes:[{name:"static:0",primitive:0,count:3},{name:"knob",count:2}]}};
}
test("sidecar: every vertex gets its own bytes",()=>{
  const {json,data}=sidecar(),meshes=M.readSidecar(json,data,"abc"),of=(v,from)=>[0,1,2,3].map(k=>v*10+from+k);
  assert.deepEqual(meshes.get("static:0|0"),{count:3,a:Uint8Array.from([0,1,2].flatMap(v=>of(v,0))),b:Uint8Array.from([0,1,2].flatMap(v=>of(v,4)))});
  assert.deepEqual(meshes.get("knob|0"),{count:2,a:Uint8Array.from([3,4].flatMap(v=>of(v,0))),b:Uint8Array.from([3,4].flatMap(v=>of(v,4)))});
});
test("sidecar: refuses another model, another length and nonsense",()=>{
  const {json,data}=sidecar();
  assert.equal(M.readSidecar(json,data,"other"),null);assert.equal(M.readSidecar(json,data,undefined),null);
  assert.equal(M.readSidecar({...json,modelHash:undefined},data,undefined),null);
  assert.equal(M.readSidecar(json,data.subarray(0,20),"abc"),null);assert.equal(M.readSidecar(null,data,"abc"),null);
  assert.equal(M.readSidecar({modelHash:"abc",meshes:[{name:"x",count:1e9}]},data,"abc"),null);
  assert.equal(M.readSidecar({modelHash:"abc",meshes:[{name:"x",count:-5}]},data,"abc"),null);
});
test("room cube: slices exactly",()=>{
  const bytes=new Uint8Array(M.ROOM_BYTES),levels=M.sliceRoom(bytes);
  assert.equal(levels.length,M.ROOM_LEVELS);
  levels.forEach((faces,l)=>{assert.equal(faces.length,6);for(const f of faces)assert.equal(f.length,4*(M.ROOM_SIZE>>l)**2);});
  assert.throws(()=>M.sliceRoom(bytes.subarray(4)));
  assert.equal(M.roomRoughness(M.ROOM_LEVELS-1),1);
});
test("detail tiles: repeatable, seamless, neutral when far away",()=>{
  for(let i=0;i<M.DETAIL_LAYERS;i++){
    const l=M.detailLayer(i,64);
    assert.deepEqual(l[0],M.detailLayer(i,64)[0]);
    assert.equal(l.length,7);assert.equal(l.at(-1).length,4);
    const [x,y,cavity]=l.at(-1);
    assert.ok(Math.abs(x-127.5)<3&&Math.abs(y-127.5)<3,"layer "+i+" must average to a flat normal, got "+[x,y]);
    assert.ok(Math.abs(cavity-127.5)<8,"layer "+i+" must not tint distant surfaces, got "+cavity);
    // the step across the border is no larger than steps inside
    let inside=0,border=0;
    for(let r=0;r<64;r++){border+=Math.abs(l[0][(r*64+63)*4+2]-l[0][r*64*4+2]);for(let c=0;c<63;c++)inside+=Math.abs(l[0][(r*64+c)*4+2]-l[0][(r*64+c+1)*4+2])/63;}
    assert.ok(border<=inside*1.8+8,"seam in layer "+i+": "+border+" against "+inside);
    // lost slope comes back as roughness
    const mean=d=>{let s=0;for(let k=3;k<d.length;k+=4)s+=d[k];return s/(d.length/4);};
    assert.ok(mean(l.at(-1))>=mean(l[0])-1);
  }
  const all=M.detailLevels([M.detailLayer(0,8),M.detailLayer(1,8)]);
  assert.deepEqual(all.map(d=>d.length),[512,128,32,8]);
  assert.equal(M.CLASS_USE.length,7);for(const [layer] of M.CLASS_USE)assert.ok(layer>=0&&layer<M.DETAIL_LAYERS);
});
test("light: follows day, night and lamps without surprises",()=>{
  const day=M.computeLight({sunDirection:[-.07,1,-.04],sunColor:[1,.95,.88],sunIntensity:3.1,skyColor:[.72,.84,1],groundColor:[.34,.33,.31],skyIntensity:2.5});
  const night=M.computeLight({sunDirection:[-1,.2,0],sunColor:[.6,.7,1],sunIntensity:.05,skyColor:[.17,.21,.34],groundColor:[.05,.05,.06],skyIntensity:.22,night:true});
  for(const l of [day,night,M.computeLight(),M.computeLight({})])for(const v of Object.values(l))for(const x of [].concat(v))assert.ok(Number.isFinite(x)&&(v===l.direction||x>=0));
  assert.ok(day.sky[1]>night.sky[1]*20);assert.ok(day.toe>night.toe*5,"no toe at night");
  assert.ok(day.sky[2]/day.sky[0]<1.15,"skylight must stay close to white");
  const dome=M.computeLight({skyIntensity:0,sunIntensity:0,night:true,dome:1});
  assert.ok(dome.room[1]>night.room[1]&&dome.cabin[1]>0);
  assert.equal(Math.hypot(...M.computeLight({sunDirection:[3,4,0]}).direction),1);
  const out=M.createLight();assert.equal(M.computeLight({},out),out,"must reuse its result");
});
const lumaOf=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
test("light: by day the windows give the panels more light and depth, at night nothing is different",()=>{
  const by=(skyIntensity,night)=>M.computeLight({sunDirection:[-.07,1,-.04],sunIntensity:night?.05:.16,skyColor:[.72,.84,1],groundColor:[.34,.33,.31],skyIntensity,night});
  const day=by(2.25,false),dark=by(.22,true),plain=M.computeLight({sunDirection:[-.07,1,-.04],sunIntensity:.05,skyColor:[1,1,1],groundColor:[0,0,0],skyIntensity:.22,night:true});
  assert.ok(day.sky[1]>1.6&&day.sky[1]<3,"sky "+day.sky[1]);assert.ok(day.toe>.05,"dark corners stay dark while the rest gets brighter: "+day.toe);
  assert.ok(Math.abs(plain.sky[1]-.22*.65)<1e-9,"what the night sky gives");assert.ok(dark.toe<.019*.5);
  // Under the picture of the sky a clear night gives the cabin about twice as much as without it: that is night, too.
  for(const q of [.22,.47,.6]){const now=by(q,true),{day:more,...LIGHT}=M.LIGHT;let was;M.LIGHT.day=LIGHT;try{was=by(q,true);}finally{M.LIGHT.day=more;}assert.deepEqual(now,was,"night at "+q);}
  // The toe takes light away. For the same light outside it may never take more than the windows have gained, even in the darkest corner, where that is the gain squared.
  const {day:more,...LIGHT}=M.LIGHT,level=l=>lumaOf(l.sky);
  for(let q=.25;q<=2.5;q+=.05){
    const now=by(q,false);let was;M.LIGHT.day=LIGHT;try{was=by(q,false);}finally{M.LIGHT.day=more;}
    assert.ok(now.toe<=was.toe*(level(now)/level(was))**2*1.03,"darker than before at "+q.toFixed(2));
  }
  const dome=M.computeLight({skyIntensity:.22,sunIntensity:0,night:true,dome:1});assert.ok(Math.abs(dome.toe-.019)<1e-9,"the dome light at night keeps its curve");
});
test("light: never starts black, so a missing environment.mjs cannot hide the flight deck",()=>{
  const l=M.computeLight({});for(const k of ["sky","ground","sun","cabin","room"])assert.ok(l[k].every(x=>x>.02),k);
  const code=fs.readFileSync(new URL("../src/materials.mjs",import.meta.url),"utf8");
  assert.match(code,/light=computeLight\(\{\}\)/);assert.doesNotMatch(code,/light=createLight\(\)/);
});
test("light: the day passes without jumps",()=>{
  let last=null;
  for(let h=6;h<=18;h+=.1){
    const e=Math.sin((h-6)/12*Math.PI)*1.3+.12,l=M.computeLight({sunDirection:[.3,Math.sin(e),-Math.cos(e)],sunIntensity:3.1,skyIntensity:2.5});
    if(last)assert.ok(Math.abs(l.sky[1]/last-1)<.06,"at "+h.toFixed(1)+" h: "+l.sky[1]/last);last=l.sky[1];
  }
  const by=sun=>M.computeLight({sunDirection:[-.07,1,-.04],sunIntensity:sun,skyIntensity:2.4}).sky[1];
  for(let i=0;i<3;i+=.1)assert.ok(Math.abs(by(i+.1)/by(i)-1)<.08);
});
test("paint correction and class share one byte",()=>{
  for(let c=0;c<=6;c++)for(const paint of [.4,1,1.3,2.26]){const b=M.packClass(c,paint),u=M.unpackClass(b);assert.ok(b>=0&&b<256);assert.equal(u.detail,c);assert.ok(Math.abs(u.paint-paint)<=M.PAINT_STEP/2+1e-9);}
  assert.equal(M.unpackClass(M.packClass(3)).paint,1);assert.ok(M.packClass(6,99)<256);
});
test("sun map: covers every window from every side and keeps depth in order",()=>{
  const clip=(m,p)=>[0,1,2].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]);
  for(const d of [[-.07,.997,-.04],[.74,.15,-.65],[-.3,.57,.76],[0,1,0],[1,0,0],[0,0,1]]){
    const l=Math.hypot(...d),u=d.map(x=>x/l),m=M.sunMatrix(u);assert.ok(m.every(Number.isFinite));
    for(const w of M.WINDOWS)for(const [x,y,z] of w)for(const s of [1,-1]){
      const c=clip(m,[x,y,z*s]);assert.ok(Math.abs(c[0])<=1&&Math.abs(c[1])<=1&&Math.abs(c[2])<=1,"window corner "+c);
      const e=clip(m,[x+u[0]*.1,y+u[1]*.1,z*s+u[2]*.1]);
      assert.ok(Math.abs(e[0]-c[0])<1e-5&&Math.abs(e[1]-c[1])<1e-5,"along the beam the place stays");assert.ok(e[2]<c[2],"nearer to the sun is nearer");
    }
    for(const r of [0,1])assert.ok(2/Math.hypot(m[r],m[4+r],m[8+r])/M.SUN_MAP<.0036,"texel size");
  }
});
test("tone curve: rises steadily, never reaches white, keeps sunlit legends readable",()=>{
  const knee=Number(/max\(q-([\d.]+),0/.exec(M.TONE_GLSL)[1]),span=Number(/x\/\(x\+([\d.]+)\)/.exec(M.TONE_GLSL)[1]);assert.ok(Math.abs(knee+span-1)<1e-9,"starts with slope 1");
  const tone=c=>{const p=c+1e-5,q=p*p/(p+M.LIGHT.toe),x=Math.max(q-knee,0);return Math.min(q,knee)+span*x/(x+span);};
  let last=-1;for(let c=0;c<20;c+=.01){const t=tone(c);assert.ok(t>last&&t<1);last=t;}
});
test("shaders: texture samples stay inside the budget",()=>{
  const sampled=(text,detail)=>{ // resolves the #ifdef blocks used here
    const keep=[true];let n=0;
    for(const line of text.split("\n")){
      if(/^#ifdef SF_DETAIL/.test(line))keep.push(keep.at(-1)&&detail);
      else if(/^#if/.test(line))keep.push(keep.at(-1));
      else if(/^#else/.test(line)){const now=keep.pop();keep.push(keep.at(-1)&&!now);}
      else if(/^#endif/.test(line))keep.pop();
      else if(keep.at(-1))n+=(line.match(/\btexture(?:Lod)?\(/g)||[]).length;
    }
    assert.equal(keep.length,1);return n;
  };
  const text=M.FRAGMENT_ALBEDO+M.FRAGMENT_MAIN;
  assert.equal(sampled(text,true),4);assert.equal(sampled(text,false),2);
  assert.equal(sampled(M.SCREEN_FRAGMENT_MAIN,true),1);
  assert.ok(!/\bfor\s*\(|\bpow\(/.test(text));
  assert.match(text,/if\(sfNoL\*sfBeam>0\.\)sfBeam\*=textureLod\(uSfSunMap/,"the sun map is read only where a surface faces the sun");
  // Whatever the fragment shader reads must be declared, and every uniform must exist in materials.mjs.
  const code=fs.readFileSync(new URL("../src/materials.mjs",import.meta.url),"utf8"),all=M.VERTEX_PARS+M.VERTEX_MAIN+M.FRAGMENT_PARS+text+M.TONE_GLSL+M.SCREEN_FRAGMENT_PARS+M.SCREEN_FRAGMENT_MAIN;
  for(const u of new Set(all.match(/\buSf\w+/g))){assert.ok(code.includes(u+":"),u+" has a value");assert.match(all,new RegExp("uniform[^;]*\\b"+u+"\\b"),u+" is declared");}
  assert.ok(M.SCREEN_LIMIT<=.03,"reflections must not wash out the displays");
});
test("built files belong to the current model and to this code",t=>{
  const base=new URL("../public/assets/a320/",import.meta.url),file=n=>new URL(n,base);
  if(!fs.existsSync(file("surface-detail.json")))return t.skip("not built");
  const info=JSON.parse(fs.readFileSync(file("surface-detail.json"))),packedRoom=fs.readFileSync(file("surface-detail.bin.gz"));
  assert.equal(createHash("sha256").update(packedRoom).digest("hex"),info.sha256);
  const levels=M.sliceRoom(new Uint8Array(zlib.gunzipSync(packedRoom)));assert.ok(info.samples>=9);
  const mean=face=>{const d=levels[5][face];return d[0]+d[1];};assert.ok(mean(1)>4*mean(0),"windows ahead, wall behind"); // faces -x and +x
  const model=JSON.parse(fs.readFileSync(file("cockpit.opt.json"))).sha256;
  if(!model)return;
  assert.equal(info.modelHash,model,"run scripts/build-surface-detail.mjs again");
  if(fs.existsSync(file("cockpit.surface.json")))assert.equal(JSON.parse(fs.readFileSync(file("cockpit.surface.json"))).modelHash,model,"run scripts/bake-surface.mjs again");
});
test("sun lid: no afternoon sun gets into the groove of the visor",()=>{
  const {position,index}=sunLid(),P=i=>[...position.slice(i*3,i*3+3)],sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const covered=(from,d)=>{for(let i=0;i<index.length;i+=3){
    const a=P(index[i]),e=sub(P(index[i+1]),a),f=sub(P(index[i+2]),a),h=cross(d,f),k=dot(e,h);if(Math.abs(k)<1e-12)continue;
    const s=sub(from,a),u=dot(s,h)/k,q=cross(s,e),v=dot(d,q)/k,t=dot(f,q)/k;if(u>=0&&v>=0&&u+v<=1&&t>0)return true;}return false;};
  // The groove runs in a straight line; its front edge, its bottom and 16 mm behind it, measured in the model.
  for(let hour=14;hour<=17.75;hour+=.25){
    const d=interiorLight(hour,"clear").sunDirection;
    for(let z=.1;z<.55;z+=.04)for(const back of [0,.008,.016])for(const side of [1,-1])
      assert.ok(covered([-.436+.63*(z-.14)+back,.828+.04*(z-.14),side*z],d),"open at "+hour+", z "+(side*z).toFixed(2));
  }
  // The aircraft does not keep its heading: the same from every side.
  for(let bearing=0;bearing<360;bearing+=15)for(const high of [10,30,60])for(let z=.12;z<.55;z+=.06)for(const side of [1,-1]){
    const b=bearing*Math.PI/180,h=high*Math.PI/180,d=[Math.cos(b)*Math.cos(h),Math.sin(h),Math.sin(b)*Math.cos(h)];
    assert.ok(covered([-.436+.63*(z-.14)+.008,.828+.04*(z-.14),side*z],d),"open to "+bearing+" at "+high+", z "+(side*z).toFixed(2));
  }
});
test("sun lid: closes the same places on both sides, out of sight above the ceiling",()=>{
  const {position,index}=sunLid(),points=[];for(let i=0;i<position.length;i+=3)points.push([...position.slice(i,i+3)]);
  assert.equal(index.length%3,0);assert.ok(index.every(i=>Number.isInteger(i)&&points[i]));
  const has=([x,y,z])=>points.some(p=>Math.hypot(p[0]-x,p[1]-y,p[2]-z)<1e-6);
  for(const [x,y,z] of points){
    assert.ok(has([x,y,-z]));
    // Either behind the rear door or standing on the ceiling panel, whose edge at the post is 0.80 to 0.82 m high and
    // which rises to 0.85 m at the outer end of the visor slot.
    const post=y>.8&&y<.9&&x>-.52&&Math.abs(z)<.1,ceiling=.823+.0198*(Math.abs(z)-.085)/.521;
    assert.ok(x>1.4||post||(y>ceiling&&y<.9&&x>-.49&&x<-.09&&Math.abs(z)<.62),[x,y,z].join());
  }
});
