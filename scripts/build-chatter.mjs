#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Renders public/audio/chatter (*.mp3, chatter.json, NOTICE.txt) from src/chatter-scripts.mjs and scripts/chatter-speech.mjs.
// Offline tool, not used by the site.
//   node scripts/build-chatter.mjs --python VENV/bin/python --voices DIR [--whisper MODEL [--takes 6]] [--only ID,ID] [--report FILE]
// An ID is a piece or a line. Needs what scripts/build-atc.mjs needs; with a faster-whisper model each line is spoken
// several times and the take that is understood best is kept (scripts/chatter-voice.py). --report writes what was understood.
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync,copyFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {PIECES,ROLES,NOTICE_ZH,MANIFEST_FILE} from "../src/chatter-scripts.mjs";
import {VOICES as ATC,REVISION,RATE,assemble,encode,ensureVoice,exec,ffmpeg,hash,radio,round,seconds} from "./build-atc.mjs";
import {spoken} from "./chatter-speech.mjs";
import {writeNotice} from "./chatter-notice.mjs";

const HERE=dirname(fileURLToPath(import.meta.url)),OUT=resolve(HERE,"../public/audio/chatter");
const CHAOWEN={model:"zh_CN-chaowen-medium",path:"zh/zh_CN/chaowen/medium/",md5:"6a5fa2ac1cdacad3deb10eb60844a35d",speed:1.075};
/**
 * mike: CC0, trained from the CC0 voice rdh. chaowen: CC0 recordings, but trained from a voice whose recordings are
 * CC BY 4.0, so it needs the credit in public/audio/chatter/NOTICE.txt. The others as in build-atc.mjs.
 * pitch: factor; the crew of the scenarios is lowered here so that nobody takes it for the crew of this aircraft.
 */
export const VOICES={
  controller:{...ATC.tower,speed:1.08},
  woman:{...ATC.ground,speed:1.05},
  crew:{model:"en_US-mike-medium",path:"en/en_US/mike/medium/",md5:"4d59d1813484bedfb99a44204ce6e991",speed:1.08},
  otherCrew:{...ATC.pilot,speed:.98,pitch:.92},
  purser:{...CHAOWEN,pitch:1.05},
  captain:{...CHAOWEN,pitch:.91},
  attendant:{...ATC.delivery,speed:1.12},
  firstOfficer:{...ATC.pilot,speed:1.05}
};
const RADIO={low:320,high:3200,noise:-46,squelch:true};
// Loudspeakers of the cabin: no deep or high tones, and the short echo of a narrow room.
const CABIN="highpass=f=180,highpass=f=180,lowpass=f=5500,acompressor=threshold=0.12:ratio=3:attack=5:release=120:makeup=1.3,aecho=1:0.9:18|31:0.12|0.08";
const LONG=3; // seconds: longer radio lines get 16 kbit/s, enough for their narrow band

/** Raises or lowers a voice without changing its speed. */
function pitched(file,pitch=1){
  const change=pitch===1?"anull":`asetrate=${Math.round(RATE*pitch)},atempo=${(1/pitch).toFixed(4)},aresample=${RATE}`;
  const raw=ffmpeg("-f","f32le","-ar",String(RATE),"-ac","1","-i",file,"-af",change,"-ac","1","-ar",String(RATE),"-f","f32le","-").stdout;
  return new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
}
async function main(){
  const arg=name=>{const i=process.argv.indexOf("--"+name);return i<0?null:process.argv[i+1];};
  const python=arg("python")||"python3",voices=resolve(arg("voices")||"piper-voices"),only=arg("only")?.split(",");
  const work=mkdtempSync(join(tmpdir(),"chatter-")),all=PIECES.flatMap(p=>p.lines.map(line=>({...line,piece:p.id})));
  const todo=only?all.filter(l=>only.includes(l.id)||only.includes(l.piece)):all;
  if(!todo.length)throw new Error("Unknown id: "+only);
  mkdirSync(voices,{recursive:true});mkdirSync(OUT,{recursive:true});
  for(const voice of Object.values(VOICES))await ensureVoice(voices,voice);
  try{
    const jobs=todo.map(line=>{
      const {model,speed}=VOICES[ROLES[line.role].voice],{mandarin,parts}=spoken(line);
      const subtitle=line.cues.map(c=>mandarin?c.zh:c.en.replaceAll("（略）","")).join(" ");
      return {id:line.id,model:join(voices,model+".onnx"),speed,mandarin,parts,subtitle};
    });
    writeFileSync(join(work,"jobs.json"),JSON.stringify(jobs));
    const said=exec(python,["-I",join(HERE,"chatter-voice.py"),join(work,"jobs.json"),work,arg("takes")||"6",...(arg("whisper")?[arg("whisper")]:[])],{stdio:["ignore","pipe","inherit"]});
    if(arg("report"))writeFileSync(arg("report"),said.stdout);
    const file=join(OUT,MANIFEST_FILE),clips=only&&existsSync(file)?JSON.parse(readFileSync(file)).clips:{};
    for(const {id,role,cues} of todo){
      const {voice,sound}=ROLES[role],parts=cues.map((_,i)=>pitched(join(work,id+"."+i+".f32"),VOICES[voice].pitch));
      const {starts,duration,samples}=assemble(parts),raw=join(work,"line.f32"),wav=join(work,"line.wav"),mp3=join(work,id+".mp3");
      writeFileSync(raw,Buffer.from(samples.buffer));
      ffmpeg("-f","f32le","-ar",String(RATE),"-ac","1","-i",raw,"-af",sound==="radio"?"anull":CABIN,wav);
      if(sound==="radio")radio(wav,mp3,RADIO,duration,duration>LONG?"16k":"24k");else encode(wav,mp3);
      const data=readFileSync(mp3);
      clips[id]={duration:round(seconds(mp3)),cues:starts.map((v,i)=>i?round(v):0),bytes:data.length,sha256:hash("sha256",data)};
      console.log(id.padEnd(18),clips[id].duration.toFixed(2)+" s",data.length+" B");
    }
    // Replace the old set only after every line has rendered.
    if(!only)for(const name of readdirSync(OUT))if(name.endsWith(".mp3"))rmSync(join(OUT,name));
    for(const {id} of todo)copyFileSync(join(work,id+".mp3"),join(OUT,id+".mp3"));
    const models=Object.fromEntries(Object.entries(VOICES).map(([k,v])=>[k,v.model])),ordered=Object.fromEntries(all.filter(l=>clips[l.id]).map(l=>[l.id,clips[l.id]]));
    writeFileSync(file,JSON.stringify({notice:NOTICE_ZH,voicesRevision:REVISION,voices:models,clips:ordered},null,1)+"\n");writeNotice();
    const rendered=Object.values(ordered);
    console.log("total",round(rendered.reduce((n,c)=>n+c.duration,0))+" s",rendered.reduce((n,c)=>n+c.bytes,0)+" B");
  }finally{rmSync(work,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
