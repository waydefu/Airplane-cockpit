// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {createAtc,SCENARIOS,ROLES,DISCLAIMER_ZH,MANIFEST_FILE} from "../src/atc.mjs";
import {timing} from "../src/speech-player.mjs";
import {REPLY} from "../src/speech-logic.mjs";
import {speechBench} from "./speech-kit.mjs";
import {textHash,toSpeech,VOICES} from "../scripts/build-atc.mjs";

const DIR=new URL("../public/audio/atc/",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL(MANIFEST_FILE,DIR)));
const lines=SCENARIOS.flatMap(s=>s.lines),cues=lines.flatMap(l=>l.cues);

const bench=options=>speechBench({start:base=>createAtc({...base,baseUrl:"x/"}),manifest,manifestFile:MANIFEST_FILE,busName:"atc",...options});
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
test("every recording says the text of today",()=>{
for(const l of lines)assert.equal(manifest.clips[l.id].text,textHash(l),l.id+" has to be recorded again: scripts/build-atc.mjs --only "+l.id);
const [clear]=lines;assert.notEqual(textHash({...clear,cues:clear.cues.map(c=>({...c,en:c.en.replace("090","100")}))}),textHash(clear),"another wind is another text");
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
for(const part of ["to Taitung","flight planned route","runway 10","5000 feet","squawk 2341"]){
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
test("the mixer is told of every spoken line, and of a stop",async()=>{
const {atc,audio,log,advance}=bench(),told=[];audio.speech=seconds=>told.push(seconds);
atc.start("radio-check");await advance();
assert.equal(told.at(-1),0);const lines=told.filter(s=>s>0);assert.equal(lines.length,3);
["radio-check-1","radio-check-2","radio-check-3"].forEach((id,i)=>assert.ok(Math.abs(lines[i]-manifest.clips[id].duration)<.1,id));
told.length=0;atc.start("radio-check");await advance(1);assert.equal(told.length,1);atc.stop();assert.equal(told.at(-1),0);
audio.speech=()=>{throw new Error("x");};atc.start("radio-check");await advance(1);assert.doesNotThrow(()=>atc.stop());assert.equal(log.ends.length,3);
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
atc.start("clearance");await advance(3);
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
// Silence between the end of one clip and the start of the next.
const silences=log=>log.sources.slice(1).map((s,i)=>s.at-(log.sources[i].at+log.sources[i].buffer.duration));
test("every reply is preceded by the silence its line asks for",async()=>{
for(const s of SCENARIOS)s.lines.forEach((l,i)=>{assert.equal(!!l.wait,i>0,l.id);if(i)assert.ok(l.wait[0]>0&&l.wait[0]<l.wait[1]&&l.wait[1]<=REPLY.longest,l.id);});
for(const end of [0,1])for(const scenario of SCENARIOS){
const {atc,log,advance}=bench({random:()=>end});
atc.start(scenario.id);await advance();
silences(log).forEach((gap,i)=>assert.ok(Math.abs(gap-scenario.lines[i+1].wait[end])<.05,scenario.lines[i+1].id+" "+gap));
const long=scenario.lines.slice(1).filter(l=>l.wait[end]>REPLY.showOver).length;
assert.deepEqual(log.waiting.map(w=>w.text),Array(long).fill("等待回覆…"),scenario.id);
}
});
test("a slow download hides behind the silence, and is named once it takes longer",async()=>{
const slow=bench({random:()=>0,seconds:n=>n==="clearance-2.mp3"?9:0});
slow.atc.start("clearance");await slow.advance();
assert.ok(Math.abs(silences(slow.log)[0]-4)<.05);
const late=bench({random:()=>0,seconds:n=>n==="radio-check-2.mp3"?11:0});
late.atc.start("radio-check");await late.advance();
assert.ok(silences(late.log)[0]>4&&silences(late.log)[0]<11);
assert.deepEqual(late.log.waiting.map(w=>w.text),["語音載入中…"]);
});
test("stop during the silence before a reply leaves nothing behind",async()=>{
const {atc,log,timers,advance}=bench({random:()=>1});
atc.start("clearance");await advance(8);
assert.equal(log.sources.length,1);assert.equal(log.sources[0].connected,null);
atc.stop();
assert.equal([...timers.keys()].filter(k=>typeof k==="number").length,0);
await advance();
assert.equal(log.sources.length,1);assert.equal(log.waiting.length,0);assert.equal(log.subtitles.length,1);
assert.deepEqual(log.ends,[{id:"clearance",reason:"stopped"}]);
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
