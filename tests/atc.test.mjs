// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {createAtc,timing,SCENARIOS,ROLES,DISCLAIMER_ZH,MANIFEST_FILE} from "../src/atc.mjs";
import {toSpeech,VOICES} from "../scripts/build-atc.mjs";

const DIR=new URL("../public/audio/atc/",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL(MANIFEST_FILE,DIR)));
const lines=SCENARIOS.flatMap(s=>s.lines),cues=lines.flatMap(l=>l.cues);

// Virtual clock: timers and the audio context share it, so a whole scenario runs in microseconds.
function bench({fail=()=>false,state="running",unlock,manifestOk=true,decode}={}){
let now=0,seq=0;const timers=new Map(),log={subtitles:[],ends:[],fetched:[],sources:[],decoded:0,unlocks:0};
const ctx={state,get currentTime(){return ctx.state==="running"?now:ctx.frozen??now;},
async decodeAudioData(data){log.decoded++;if(decode)return decode(data);return {duration:manifest.clips[data.id].duration};},
createBufferSource(){const s={connected:null,stopped:false,connect(n){s.connected=n;},disconnect(){s.connected=null;},
start(t){s.at=t;timers.set("s"+(++seq),{t:t+s.buffer.duration,f:()=>{if(!s.stopped)s.onended?.();}});},stop(){s.stopped=true;}};log.sources.push(s);return s;}};
const bus={};
const audio={ctx,bus:name=>{assert.equal(name,"atc");return bus;},unlock:()=>{log.unlocks++;return unlock?unlock(ctx):Promise.resolve();}};
const atc=createAtc({audio,baseUrl:"x/",onSubtitle:s=>log.subtitles.push({...s,at:now}),onEnd:e=>log.ends.push(e),
fetch:async url=>{const name=url.slice(2);log.fetched.push(name);if(fail(name))return {ok:false,status:404};
return name===MANIFEST_FILE?{ok:manifestOk,status:200,json:async()=>manifest}:{ok:true,arrayBuffer:async()=>({id:name.replace(".mp3","")})};},
setTimer:(f,ms)=>{const id=++seq;timers.set(id,{t:now+ms/1000,f});return id;},clearTimer:id=>timers.delete(id)});
const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
async function advance(limit=300){
const end=now+limit;await settle();
while(timers.size){
const [id,next]=[...timers].reduce((a,b)=>b[1].t<a[1].t?b:a);
if(next.t>end)break;
timers.delete(id);now=Math.max(now,next.t);next.f();await settle();
}
if(limit<300)now=end;
}
return {atc,ctx,bus,log,timers,advance,audio};
}
const spoken=(log,id)=>log.subtitles.filter(s=>s.id===id);

test("every line has a rendered clip matching the manifest, within the download budget",()=>{
assert.deepEqual(readdirSync(DIR).filter(n=>n.endsWith(".mp3")).sort(),lines.map(l=>l.id+".mp3").sort());
assert.deepEqual(Object.keys(manifest.clips).sort(),lines.map(l=>l.id).sort());
let total=0;
for(const l of lines){
const data=readFileSync(new URL(l.id+".mp3",DIR)),clip=manifest.clips[l.id];
total+=data.length;
assert.equal(data.length,clip.bytes,l.id);
assert.equal(createHash("sha256").update(data).digest("hex"),clip.sha256,l.id);
assert.equal(clip.cues.length,l.cues.length,l.id);
assert.equal(clip.cues[0],0);
for(let i=1;i<clip.cues.length;i++)assert.ok(clip.cues[i]>clip.cues[i-1]);
assert.ok(clip.cues.at(-1)<clip.duration);
}
assert.ok(total<1e6,"total "+total);
});
test("scripts fit a parked aircraft, state no frequency and are marked as a demonstration",()=>{
for(const {en,zh} of cues){
assert.ok(en&&zh);
assert.doesNotMatch(en,/\btaxi|push ?back|take-?off|line up|airborne|landing\b/i,en);
assert.doesNotMatch(en.replace(/start up approved/i,""),/approved/i,"only the engine start is ever approved: "+en);
assert.doesNotMatch(en,/\d+\.\d+|decimal|MHz/i,en);
}
for(const [role,{label}] of Object.entries(ROLES))if(role!=="system")assert.match(label,/^示範/);
assert.match(DISCLAIMER_ZH,/非真實/);
assert.equal(manifest.notice,DISCLAIMER_ZH);
for(const l of lines)assert.ok(VOICES[ROLES[l.role].voice],l.id);
assert.equal(new Set(Object.values(VOICES).map(v=>v.model)).size,Object.keys(VOICES).length);
});
test("the pilot reads back every element of the clearance",()=>{
const get=id=>lines.find(l=>l.id===id).cues.map(c=>c.en).join(" ");
const clearance=get("clearance-2"),readback=get("clearance-3");
for(const part of ["to Kinmen","flight planned route","runway 10","5000 feet","squawk 2341"]){
assert.ok(clearance.includes(part));assert.ok(readback.includes(part));
}
assert.match(readback,/DEMOAIR 320\.$/);
});
test("written numbers are spoken as separate digits",()=>{
assert.match(toSpeech("Wind 090 degrees, QNH 1015"),/zero niner zero degrees, Q N H one zero one five/);
assert.match(toSpeech("Climb to 5000 feet, squawk 2341."),/five thousand feet, squawk two three four one\./);
assert.match(toSpeech("Visibility 500 metres"),/five hundred metres/);
for(const {en} of cues)assert.doesNotMatch(toSpeech(en),/\d/);
});
test("a scenario plays in order through the atc bus with subtitles on the audio clock",async()=>{
for(const scenario of SCENARIOS){
const {atc,log,bus,advance}=bench();
assert.equal(atc.start(scenario.id),true);
assert.equal(atc.playing,scenario.id);
const connected=[];await advance(.01);connected.push(log.sources[0]?.connected);
await advance();
assert.equal(connected[0],bus);
assert.deepEqual(log.subtitles.map(s=>s.zh),scenario.lines.flatMap(l=>l.cues.map(c=>c.zh)));
scenario.lines.forEach((l,i)=>spoken(log,l.id).forEach((s,k)=>{
const expected=log.sources[i].at+manifest.clips[l.id].cues[k];
assert.ok(Math.abs(s.at-expected)<.05,l.id+" cue "+k);
}));
assert.deepEqual(log.ends,[{id:scenario.id,reason:"completed"}]);
assert.equal(atc.playing,null);
assert.equal(log.unlocks,0);
}
});
test("only the current and the next clip are fetched",async()=>{
const {atc,log,advance}=bench();
atc.start("clearance");await advance(.01);
assert.deepEqual(log.fetched,[MANIFEST_FILE,"clearance-1.mp3","clearance-2.mp3"]);
});
test("nothing is fetched or unlocked before start",()=>{
const {log}=bench();
assert.equal(log.fetched.length+log.unlocks,0);
});
test("stop is immediate and leaves no timer or late subtitle",async()=>{
const {atc,log,timers,advance}=bench();
atc.start("clearance");await advance(9);
const seen=log.subtitles.length,playing=log.sources.at(-1);
atc.stop();
assert.equal(playing.stopped,true);assert.equal(playing.connected,null);
assert.equal(atc.playing,null);
assert.equal([...timers.keys()].filter(k=>typeof k==="number").length,0);
assert.deepEqual(log.ends,[{id:"clearance",reason:"stopped"}]);
await advance();
assert.equal(log.subtitles.length,seen);assert.equal(log.ends.length,1);
atc.stop();assert.equal(log.ends.length,1);
});
test("stop during loading prevents playback",async()=>{
const {atc,log,advance}=bench();
atc.start("radio-check");atc.stop();await advance();
assert.equal(log.sources.length,0);assert.equal(log.subtitles.length,0);
});
test("starting another scenario replaces the first",async()=>{
const {atc,log,advance}=bench();
atc.start("clearance");await advance(2);atc.start("radio-check");await advance();
assert.deepEqual(log.ends,[{id:"clearance",reason:"stopped"},{id:"radio-check",reason:"completed"}]);
assert.ok(log.subtitles.slice(1).every(s=>s.id.startsWith("radio-check")));
});
test("a missing clip is reported by subtitle and the text continues",async()=>{
const {atc,log,advance}=bench({fail:n=>n==="clearance-3.mp3"});
atc.start("clearance");await advance();
const notice=log.subtitles.findIndex(s=>s.id==="notice");
assert.match(log.subtitles[notice].zh,/無法播放/);
assert.equal(log.subtitles[notice+1].id,"clearance-3");
assert.deepEqual([...new Set(log.subtitles.map(s=>s.id))].filter(i=>i!=="notice"),SCENARIOS.find(s=>s.id==="clearance").lines.map(l=>l.id));
assert.equal(log.ends[0].reason,"completed");
});
test("all failure modes keep subtitles and never throw",async()=>{
const cases={offline:{fail:()=>true},undecodable:{decode:()=>{throw new Error("bad");}},
locked:{state:"suspended"},hung:{state:"suspended",unlock:()=>new Promise(()=>{})},
throwing:{state:"suspended",unlock:()=>{throw new Error("no");}},rejected:{state:"suspended",unlock:()=>Promise.reject(new Error("no"))}};
for(const [name,options] of Object.entries(cases)){
const {atc,log,advance}=bench(options);
assert.doesNotThrow(()=>atc.start("radio-check"),name);await advance();
assert.equal(log.subtitles[0].id,"notice",name);
assert.equal(log.subtitles.length,4,name);
assert.equal(log.ends[0].reason,"completed",name);
}
const ends=[],shown=[];
for(const audio of [undefined,null,{},{ctx:null,bus(){throw new Error("x");}}]){
const queue=[],atc=createAtc({audio,onSubtitle:s=>shown.push(s.id),onEnd:e=>ends.push(e),fetch:async()=>{throw new Error("offline");},setTimer:f=>{queue.push(f);return f;},clearTimer(){}});
atc.start("radio-check");
for(let i=0;i<200&&atc.playing;i++){await Promise.resolve();queue.shift()?.();}
assert.equal(atc.playing,null);
}
assert.equal(ends.length,4);assert.equal(shown.filter(i=>i==="notice").length,4);
});
test("unlock is called inside start and playback follows",async()=>{
const {atc,log,advance}=bench({state:"suspended",unlock:async ctx=>{ctx.state="running";}});
atc.start("radio-check");
assert.equal(log.unlocks,1);
await advance();
assert.equal(log.sources.length,3);assert.ok(log.subtitles.every(s=>s.id!=="notice"));
});
test("a suspended context holds the subtitles",async()=>{
const {atc,ctx,log,advance}=bench();
atc.start("clearance");await advance(.01);
while(log.sources.length<2)await advance(.5);
const count=log.subtitles.length;
ctx.frozen=ctx.currentTime;ctx.state="suspended";
await advance(3);
assert.equal(log.subtitles.length,count);
});
test("a broken manifest still plays with estimated timing",async()=>{
const {atc,log,advance}=bench({manifestOk:false});
atc.start("clearance");await advance();
assert.equal(log.sources.length,5);assert.ok(log.subtitles.every(s=>s.id!=="notice"));
const t=timing(null,lines[0].cues,20);
assert.equal(t.starts[0],0);assert.ok(t.starts.every((v,i)=>!i||v>t.starts[i-1]));assert.ok(t.starts.at(-1)<20);
});
test("unknown ids, faulty callbacks and dispose are handled",async()=>{
const {atc,log}=bench();
assert.equal(atc.start("nope"),false);
assert.equal(log.subtitles[0].id,"notice");
const original=console.error;console.error=()=>{};
try{
const bad=createAtc({audio:null,onSubtitle(){throw new Error("ui");},fetch:async()=>{throw new Error();}});
assert.equal(bad.start("nope"),false);
}finally{console.error=original;}
atc.start("clearance");atc.dispose();
assert.equal(atc.playing,null);assert.equal(atc.start("clearance"),false);
});
