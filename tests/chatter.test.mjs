// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {MODES,TIMING,aircraftFacts,blockedBy,choose,createChooser,endedBy,reasonText,statusText} from "../src/chatter-logic.mjs";
import {LISTEN_ZH,MANIFEST_FILE,NOTICE_ZH,PIECES,ROLES,SOUND,heading,origins,weakness} from "../src/chatter-scripts.mjs";
import {REPLY,between,replyDelay,waitNotice} from "../src/speech-logic.mjs";
import {createPlayer} from "../src/speech-player.mjs";
import {chime,connect} from "../src/chatter.mjs";
import {DEFAULTS,sanitize} from "../src/ui.mjs";
import {initialState,operate} from "../src/sim.mjs";
import {spoken} from "../scripts/chatter-speech.mjs";
import {VOICES} from "../scripts/build-chatter.mjs";
import {speechBench} from "./speech-kit.mjs";

const DIR=new URL("../public/audio/chatter/",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL(MANIFEST_FILE,DIR))),notices=readFileSync(new URL("NOTICE.txt",DIR),"utf8");
const lines=PIECES.flatMap(p=>p.lines),radio=PIECES.filter(p=>p.kind==="radio"),cabin=PIECES.filter(p=>p.kind==="cabin");
const seeded=(x=7)=>()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>0)/4294967296;};
const free={mode:"all",visible:true,audio:true,inside:true,power:true,parked:true,engineOff:true,doorOpen:true};

// ---- texts
test("twelve real exchanges and eight announcements, each with an honest label",()=>{
  assert.equal(radio.length,12);assert.equal(cabin.length,8);
  assert.equal(new Set(lines.map(l=>l.id)).size,lines.length);
  assert.ok(!PIECES.some(p=>/proposal/.test(p.id)),"a private proposal is nobody's business");
  for(const p of PIECES){
    assert.ok(p.title&&p.description&&p.note&&p.theme,p.id);
    assert.match(heading(p),/合成語音/);assert.doesNotMatch(heading(p),/官方|錄音|原音/);
    if(p.kind==="radio")assert.ok(heading(p).startsWith("真實通話重現・合成語音・"+p.year+" "+p.place),p.id);
    else assert.ok(["原創","真實事件改編"].includes(p.label)&&(p.label==="原創")===!p.sources,p.id);
    p.lines.forEach((l,i)=>{
      assert.equal(!!l.wait,i>0,l.id);if(l.wait)assert.ok(l.wait[0]>0&&l.wait[0]<l.wait[1]&&l.wait[1]<=REPLY.longest,l.id);
      assert.ok(ROLES[l.role]&&ROLES[l.role].sound in SOUND&&VOICES[ROLES[l.role].voice],l.id);
      for(const c of l.cues)assert.ok(c.en&&c.zh,l.id);
    });
  }
  assert.match(NOTICE_ZH,/不是原始錄音/);assert.match(LISTEN_ZH,/合成，不是原始錄音/);
});
test("every radio line names the articles that print it; a line with only one origin is marked as weak",()=>{
  for(const p of radio){
    assert.ok(p.year>=2000&&p.date.startsWith(String(p.year))&&p.placeEn&&p.cuts&&["us-federal","canada"].includes(p.controllers),p.id);
    assert.ok(p.lines.length>=3&&p.lines.length<=11&&!p.lines[0].cut,p.id);
    const keys=Object.keys(p.sources);
    for(const [name,url] of Object.values(p.sources)){assert.ok(name);assert.match(url,/^https:\/\//);assert.ok(notices.includes(url),url+" is missing in NOTICE.txt");}
    for(const l of p.lines){
      assert.ok(l.quotedIn.length,l.id);for(const k of [...l.quotedIn,...(l.pauseSource?[l.pauseSource]:[])])assert.ok(keys.includes(k),l.id+" "+k);
      assert.equal(ROLES[l.role].sound,"radio");
      const from=origins(p,l);assert.ok(from.length>=1&&from.length<=l.quotedIn.length,l.id);
      assert.equal(!!weakness(p,l),from.length===1,l.id);if(from.length===1)assert.ok(p.weak,p.id);
      for(const c of l.cues)assert.equal(c.en.includes("（略）"),c.zh.includes("（略）"),l.id);
    }
    for(const k of keys)assert.ok(p.lines.some(l=>l.quotedIn.includes(k)||l.pauseSource===k),p.id+" unused source "+k);
  }
  assert.equal(weakness(radio.find(p=>p.id==="r-gator"),radio.find(p=>p.id==="r-gator").lines[1]),"證據較弱，僅見於 WSB-TV");
  for(const p of cabin)for(const l of p.lines)assert.equal(weakness(p,l),"");
});
test("an article that copies another one, or the same agency, proves nothing more",()=>{
  // Read in the articles themselves: whom they name for the words they print.
  const only={"r-newdad":["WSOC-TV",1,2,3],"r-turtles":["美聯社（AP）",3,4,5],"r-ironman":["CBS Los Angeles",4,5,6],"r-pelican":["NBC 7 San Diego",1,2,3],"r-panthers":["Sportskeeda",4,5]};
  for(const [id,[name,...numbers]] of Object.entries(only)){
    const p=radio.find(p=>p.id===id);for(const n of numbers)assert.equal(weakness(p,p.lines[n-1]),"證據較弱，僅見於 "+name,id+"-"+n);
  }
  for(const p of radio)for(const [,,origin] of Object.values(p.sources))if(origin)assert.ok(origin in p.sources||/[（）]/.test(origin),p.id+": a key that does not exist, or a name? "+origin);
  const kennedy=radio.find(p=>p.id==="r-kennedy");for(const l of kennedy.lines)assert.equal(weakness(kennedy,l),"");
});
test("the spoken form adds and drops no word",()=>{
  const say={"1009":"ten oh nine","30":"thirty","1r":"one right","4977":"forty nine seventy seven","8948":"eighty nine forty eight","2179":"twenty one seventy nine","1997":"nineteen ninety seven","300":"three hundred","5432":"fifty four thirty two","2 300":"two thousand three hundred","363":"three sixty three","3626":"thirty six twenty six","5827":"fifty eight twenty seven","2021":"twenty twenty one"};
  const sounds={"wˈʌz":"was","mjˈaʊ":"meow","dˈaʊtfəl":"doubtful","ˌeɪˌoʊˈeɪ":"aoa","ˈaɪɚn":"iron","kˈɪnmˈɛn":"kinmen","pˈʌŋ hˈuː":"penghu","nəɹˈiːtə":"narita"};
  const plain=t=>t.replace(/（略）/g," ").replace(/\[\[ (.*?) \]\]/g,(_,x)=>{assert.ok(sounds[x],x);return sounds[x];}).toLowerCase()
    .replace(/commuteair/g,"commute air").replace(/skywest/g,"sky west").replace(/\bok\b/g,"okay").replace(/\bt a\b/g,"ta").replace(/\bv f r\b/g,"vfr").replace(/\bu f o\b/g,"ufo").replace(/l\.a\./g,"la")
    .replace(/[^a-z0-9']+/g," ").trim().replace(/\b(2 300|[0-9]+[a-z]?)\b/g,x=>{assert.ok(say[x],x);return say[x];});
  for(const l of lines){
    const {mandarin,parts}=spoken(l);assert.equal(parts.length,l.cues.length,l.id);
    l.cues.forEach((c,i)=>{
      if(!mandarin){
        assert.equal(plain(parts[i]),plain(c.en),l.id);
        assert.doesNotMatch(parts[i],/[0-9（]|\]\]!/,l.id+": digits, a cut mark or an exclamation mark after sounds would be read out");
        return;
      }
      // One syllable per character, and nothing in the subtitle that has none.
      assert.equal(parts[i].split(" ").filter(x=>/^[a-z]+[1-5]$/.test(x)).length,[...c.zh].filter(x=>/[\u3007\u4e00-\u9fff]/.test(x)).length,c.zh);
      assert.doesNotMatch(c.zh,/[A-Za-z0-9]/);
    });
  }
  for(const p of PIECES)assert.equal(spoken(p.lines[0]).mandarin,p.kind==="cabin",p.id+": radio in English, announcements in Mandarin first");
});
test("nothing can be taken for this aircraft, traffic at Songshan, a frequency or a value",()=>{
  for(const l of lines)for(const {en,zh} of l.cues)assert.doesNotMatch(en+" "+zh,/DEMOAIR|Songshan|松山|QNH|squawk|應答機|\bwind\b|風向|MHz|\d\.\d|cleared|許可前往|runway \d|跑道 \d|start up|開車|mayday|pan.pan/i,l.id);
});

// ---- files
test("every line has its sound, as listed, within the size limit; voices are credited",()=>{
  assert.deepEqual(readdirSync(DIR).filter(n=>n.endsWith(".mp3")).sort(),lines.map(l=>l.id+".mp3").sort());
  assert.deepEqual(Object.keys(manifest.clips),lines.map(l=>l.id));
  let total=0;
  for(const l of lines){
    const data=readFileSync(new URL(l.id+".mp3",DIR)),clip=manifest.clips[l.id];total+=data.length;
    assert.equal(data.length,clip.bytes,l.id);assert.equal(createHash("sha256").update(data).digest("hex"),clip.sha256,l.id);
    assert.equal(clip.cues.length,l.cues.length,l.id);assert.equal(clip.cues[0],0);
    for(let i=1;i<clip.cues.length;i++)assert.ok(clip.cues[i]>clip.cues[i-1]);
    assert.ok(clip.cues.at(-1)<clip.duration&&clip.duration<20,l.id);
    assert.ok(data.length<60e3,l.id+" would take over half a second at 120 KB/s");
  }
  assert.ok(total<1.05e6,"total "+total);assert.equal(manifest.notice,NOTICE_ZH);
  for(const {model} of Object.values(VOICES))assert.ok(notices.includes(model.split("-")[1]),model);
  for(const words of [/CC BY 4\.0/,/openslr\.org\/109/,/合成/,/nobody has listened|沒有人(實際)?聽過/])assert.match(notices,words);
});

// ---- rules
test("a reply takes a believable time, mostly short; only long silences are explained",()=>{
  const r=seeded();let sum=0;for(let i=0;i<4000;i++){const d=replyDelay({wait:[2,4]},r);assert.ok(d>=2&&d<=4);sum+=d;}
  assert.ok(sum/4000>2.6&&sum/4000<2.8);assert.equal(replyDelay({},r),REPLY.gap);assert.equal(replyDelay({wait:[9,20]},()=>1),REPLY.longest);
  assert.equal(waitNotice({},2),null);assert.deepEqual(waitNotice({},2.1),{at:1.5,text:"等待回覆…"});assert.equal(waitNotice({cut:true},1.6).text,"（略）");
  assert.equal(between([1,3],()=>.5),2);
});
test("everything that needs attention keeps it quiet, and says so in one sentence",()=>{
  assert.equal(blockedBy(free),"");assert.match(statusText(free),/自己來一段/);
  for(const change of [{mode:"off"},{saveData:true},{visible:false},{audio:false},{loading:true},{playing:true},{inside:false},{power:false},{parked:false},{starting:true},{warning:true},{guideStep:true},{again:true},{bare:true}]){
    const why=blockedBy({...free,...change});assert.notEqual(why,"",JSON.stringify(change));assert.match(reasonText(why),/。$/);assert.equal(statusText({...free,...change}),reasonText(why));
  }
  // What ends a piece that is playing. The user's own press outranks the comfort rules, not a warning.
  for(const change of [{mode:"off"},{visible:false},{audio:false},{inside:false},{power:false},{bare:true}]){assert.notEqual(endedBy({...free,...change},false),"");assert.equal(endedBy({...free,...change},true),"");}
  for(const change of [{warning:true},{starting:true},{parked:false}])for(const asked of [true,false])assert.notEqual(endedBy({...free,...change},asked),"",JSON.stringify(change));
  assert.equal(endedBy({...free,playing:true,loading:true,guideStep:true},false),"","playing itself, a download or the guide coming back end nothing");
});
test("the facts come from the simulated aircraft",()=>{
  const s=initialState();
  assert.deepEqual(aircraftFacts(s),{power:false,parked:true,starting:false,warning:false,engineOff:true,doorOpen:false});
  operate(s,"BatteryBtn1");operate(s,"BatteryBtn2");operate(s,"ExtPwrBtn");assert.equal(aircraftFacts(s).power,true);
  s.doors.L1=1;assert.equal(aircraftFacts(s).doorOpen,true);
  s.apuStarting=true;assert.equal(aircraftFacts(s).starting,true);s.apuStarting=false;
  s.engines[1].phase="lit";assert.equal(aircraftFacts(s).starting,true);assert.equal(aircraftFacts(s).engineOff,false);
  s.engines[1].phase="off";s.engineMasters[0]=true;assert.equal(aircraftFacts(s).engineOff,false);
  s.engines[0].fault="NO_AIR";assert.equal(aircraftFacts(s).warning,true);
});
test("an aircraft that has left its stand keeps it quiet; without state.motion it cannot leave",()=>{
  const s=initialState();delete s.motion;assert.equal(aircraftFacts(s).parked,true);
  s.motion={phase:"parked"};assert.equal(aircraftFacts(s).parked,true);
  for(const phase of ["pushback","towing","standing","roll","ended"]){
    s.motion={phase};const f={...free,...aircraftFacts(s),power:true};
    assert.equal(blockedBy(f),"moving",phase);for(const asked of [true,false])assert.equal(endedBy(f,asked),"moving",phase);
  }
});
test("no repeat until all were heard; the pauses are long and irregular",()=>{
  const c=createChooser({pieces:PIECES,random:seeded(3)}),got=[],at=[];let t=0;
  while(got.length<PIECES.length*2){t++;const p=c.tick(1,free);if(p){got.push(p.id);at.push(t);}}
  assert.equal(new Set(got.slice(0,PIECES.length)).size,PIECES.length);assert.notEqual(got[PIECES.length-1],got[PIECES.length]);
  assert.ok(at[0]>=TIMING.first[0]&&at[0]<=TIMING.first[1]+1);
  const gaps=at.slice(1).map((v,i)=>v-at[i]);assert.ok(Math.min(...gaps)>=150&&Math.max(...gaps)<=421&&new Set(gaps).size>20);
});
test("time while something blocks never counts, however long the page was frozen",()=>{
  for(const [change,why] of [[{visible:false},"locked phone"],[{audio:false},"sound held by the system"],[{guideStep:true},"guide"],[{playing:true},"scenario"]]){
    const c=createChooser({pieces:PIECES,random:()=>0});
    for(let i=0;i<59;i++)assert.equal(c.tick(1,free),null);
    c.tick(.25,{...free,...change});assert.equal(c.tick(3600,free),null,why+": the first tick carries the whole absence");
    let quiet=TIMING.step;while(!c.tick(.25,free))quiet+=.25;
    assert.ok(quiet>=TIMING.settle-.25&&quiet<=TIMING.settle,why+" "+quiet);
  }
});
test("choices, needs, what was heard before, and the quiet after a block",()=>{
  const f={...free,doorOpen:false,engineOff:false,mode:"cabin"},heard=new Set();
  for(let i=0;i<30;i++){const p=choose(PIECES,heard,[],f,Math.random);assert.equal(p.kind,"cabin");assert.ok(!p.needs);heard.add(p.id);}
  assert.equal(choose([],new Set(),[],free,Math.random),null);
  const c=createChooser({pieces:PIECES,random:()=>0});
  for(let i=0;i<59;i++)assert.equal(c.tick(1,free),null);
  c.tick(1,{...free,starting:true});for(let i=0;i<19;i++)assert.equal(c.tick(1,free),null);assert.ok(c.tick(1,free));
  assert.ok(c.now({...free,mode:"off"}),"the button works while random play is off");
  const rest=createChooser({pieces:PIECES,heard:[...PIECES.slice(1).map(p=>p.id),"gone"],random:()=>0});
  assert.ok(!rest.heard.includes("gone"));assert.equal(rest.now(free).id,PIECES[0].id);
});
test("cabin crew speak only before the engines run, while the cockpit door may be open",()=>{
  const crew=cabin.filter(p=>p.lines.some(l=>ROLES[l.role].sound==="cabin"));assert.equal(crew.length,4);
  for(const p of crew)assert.ok(p.needs?.includes("engineOff"),p.id);
  assert.ok(SOUND.cabin.gain>=SOUND.flightDeck.gain,"not quieter than the pilots");
});
test("a piece that is the only one left to fit does not come over and over by itself",()=>{
  const running={...free,doorOpen:false,engineOff:false,mode:"cabin"},c=createChooser({pieces:PIECES,random:()=>0});
  assert.equal(c.again(running),false);const first=c.now(running);assert.equal(first.id,"c-turtle-plane");
  assert.equal(c.again(running),true);assert.equal(c.again({...running,mode:"all"}),false);assert.equal(c.again({...running,engineOff:true}),false);
  const f={...running,again:true};assert.equal(c.tick(3600,f),null);assert.match(statusText(f),/不會自己重播/);
  assert.equal(endedBy(f,false),"","it does not end the piece itself");assert.equal(c.now(f),first,"the button still plays it");
});
test("the setting is validated and old settings still load",()=>{
  assert.equal(DEFAULTS.chatter,"all");for(const mode of Object.keys(MODES))assert.equal(sanitize({chatter:mode}).chatter,mode);
  assert.equal(sanitize({chatter:"loud"}).chatter,"all");
  const old=sanitize({tier:"low",volume:{master:.5}});assert.equal(old.chatter,"all");assert.equal(old.volume.chatter,.6);
});

// ---- playing
const bench=(options={})=>speechBench({start:createPlayer,manifest,manifestFile:MANIFEST_FILE,busName:"chatter",...options});
const set=(piece,more)=>({baseUrl:"x/",manifestFile:MANIFEST_FILE,bus:"chatter",roles:ROLES,connect,heading:heading(piece),weakness:l=>weakness(piece,l),...more});
test("every piece plays to its end, with its label on every subtitle",async()=>{
  for(const piece of PIECES){
    const {atc:player,log,advance}=bench();
    player.play(piece,set(piece));await advance();
    assert.deepEqual(log.subtitles.map(s=>s.zh),piece.lines.flatMap(l=>l.cues.map(c=>c.zh)),piece.id);
    assert.ok(log.subtitles.every(s=>s.heading===heading(piece)));
    assert.deepEqual(log.subtitles.map(s=>!!s.weak),piece.lines.flatMap(l=>l.cues.map(()=>l.quotedIn?origins(piece,l).length===1:false)));
    assert.equal(log.waiting.filter(w=>w.text==="（略）").length,piece.lines.filter(l=>l.cut).length,piece.id);
    assert.deepEqual(log.ends,[{id:piece.id,reason:"completed"}]);
  }
});
test("announcements come through the open door, the pilots' own a little thinner, nothing stays connected",async()=>{
  const expected={"c-boarding":["lowpass",2600,1],"c-captain":["highpass",90,1]};
  for(const [id,[type,frequency,gain]] of Object.entries(expected)){
    const piece=PIECES.find(p=>p.id===id),{atc:player,log,bus,advance}=bench();
    player.play(piece,set(piece,{intro:()=>2}));await advance(2.5);
    assert.ok(Math.abs(log.sources[0].at-2)<.05,"the chime first");
    const [filter,level]=log.nodes;
    assert.equal(log.sources[0].connected,filter);assert.equal(filter.type,type);assert.equal(filter.frequency.value,frequency);assert.equal(filter.to,level);assert.equal(level.gain.value,gain);assert.equal(level.to,bus);
    player.stop();assert.ok(log.nodes.every(n=>n.to===null));assert.equal(log.sources[0].stopped,true);
  }
});
test("the chime has the volume of the announcement, and ends when the user stops it",async()=>{
  const piece=PIECES.find(p=>p.id==="c-captain");
  for(const stopped of [true,false]){
    const {atc:player,ctx,log,bus,advance}=bench(),played=[];
    const audio={ctx,bus:name=>{assert.equal(name,"chatter");return bus;},play:(name,how)=>{played.push([name,how.to]);return true;}};
    player.play(piece,set(piece,{intro:ends=>chime(audio,ends,()=>.5)}));await advance(1);
    const way=log.nodes[0];assert.deepEqual(played,[["chime",way]]);assert.equal(way.to,bus);assert.equal(log.sources.length,0,"nobody speaks yet");
    if(stopped){player.stop();assert.equal(way.to,null,"the chime is cut off");await advance(10);assert.equal(log.sources.length,0);}
    else{await advance(2);assert.equal(log.sources.length,1);assert.equal(way.to,null);}
  }
  assert.equal(chime(null,()=>assert.fail("no sound, nothing to end"),()=>.5),.3);
});
test("radio goes to its volume control without a detour",async()=>{
  const piece=radio[0],{atc:player,log,bus,advance}=bench();
  player.play(piece,set(piece));await advance(.1);assert.equal(log.nodes.length,0);assert.equal(log.sources[0].connected,bus);
});
