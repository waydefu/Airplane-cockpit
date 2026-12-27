#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Renders public/audio/atc/*.mp3 and atc.json from SCENARIOS in src/atc.mjs; with --set tower public/audio/tower/ from
// src/tower-calls.mjs; with --set crew public/audio/crew/ from src/crew-calls.mjs. Offline tool, not used by the site.
//   python3 -m venv VENV && VENV/bin/pip install piper-tts==1.9.2
//   node scripts/build-atc.mjs --python VENV/bin/python --voices DIR [--set tower|crew] [--keep-dry DIR] [--only ID,ID]
// Needs ffmpeg with libmp3lame. Missing voices are downloaded into --voices at the pinned revision and MD5-checked.
// Speech synthesis has a random part, so a rebuild sounds alike but is not byte-identical.
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync,copyFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {SCENARIOS,ROLES,MANIFEST_FILE,DISCLAIMER_ZH} from "../src/atc.mjs";
import {TOWER_FILE,TOWER_LINES,TOWER_NOTICE,TOWER_ROLES} from "../src/tower-calls.mjs";
import {CREW_FILE,CREW_LINES,CREW_NOTICE,CREW_ROLES} from "../src/crew-calls.mjs";

const AUDIO=resolve(dirname(fileURLToPath(import.meta.url)),"../public/audio");
const SETS={
atc:{out:join(AUDIO,"atc"),file:MANIFEST_FILE,notice:DISCLAIMER_ZH,lines:SCENARIOS.flatMap(s=>s.lines),roles:ROLES,bitrate:"24k"},
tower:{out:join(AUDIO,"tower"),file:TOWER_FILE,notice:TOWER_NOTICE,lines:TOWER_LINES,roles:TOWER_ROLES,bitrate:"16k"},
crew:{out:join(AUDIO,"crew"),file:CREW_FILE,notice:CREW_NOTICE,lines:CREW_LINES,roles:CREW_ROLES,bitrate:"24k",near:true}
};
export const REVISION="97f2183611472245675bc257b5849a85ad0e853e";
const REPO="https://huggingface.co/rhasspy/piper-voices/resolve/"+REVISION+"/";
// Only voices whose MODEL_CARD gives a public-domain or CC0 dataset, for the whole training chain: ljspeech, cori
// and kristin were trained from scratch, john was fine-tuned from kristin, joe (CC0) from the rdh base (CC0).
export const VOICES={
atis:{model:"en_US-ljspeech-high",path:"en/en_US/ljspeech/high/",md5:"dad093b5d2cff6a5fda99883ceda09d1",speed:1},
delivery:{model:"en_GB-cori-high",path:"en/en_GB/cori/high/",md5:"3474a80133d9a03e6870d2ac42c18806",speed:1},
ground:{model:"en_US-kristin-medium",path:"en/en_US/kristin/medium/",md5:"5fed42d2296baca042e2bf74785db725",speed:1.12},
tower:{model:"en_US-john-medium",path:"en/en_US/john/medium/",md5:"70480857f21f2560f3a232722023b36d",speed:1},
pilot:{model:"en_US-joe-medium",path:"en/en_US/joe/medium/",md5:"8dd388e2a102cbde27ca3fba4e78f488",speed:1}
};
/** For the voices that are not on the radio. mike: CC0, trained from the CC0 voice rdh. pitch: factor; the headset person is not the tower. */
export const MIKE={model:"en_US-mike-medium",path:"en/en_US/mike/medium/",md5:"4d59d1813484bedfb99a44204ce6e991"};
const NEAR={
captain:{...MIKE,speed:1.05},
pilot:VOICES.pilot,
delivery:{...VOICES.delivery,speed:1.05},
headset:{...VOICES.tower,speed:1.05,pitch:1.07}
};
// In the flight deck: the first officer beside us; the headset person and the purser on the interphone, a little narrower, without hiss.
const COLOUR={captain:[110,7000],pilot:[110,7000],delivery:[220,5000],headset:[260,4200]};
/** On the interphone the band is narrow already: 16 kbit/s are enough, as on the radio. The others are beside us. */
const NEAR_BITRATE={headset:"16k",delivery:"16k"};
const NEAR_TAIL=.12; // seconds of silence, so that the coder does not cut the last sound
// Radio colour per role: audio band in Hz, noise floor in dBFS, squelch tail or not.
const RADIO={
atis:{low:300,high:3400,noise:-50,squelch:false},
delivery:{low:320,high:3200,noise:-46,squelch:true},
ground:{low:300,high:3300,noise:-46,squelch:true},
tower:{low:320,high:3200,noise:-46,squelch:true},
pilot:{low:360,high:3100,noise:-46,squelch:true}
};
export const RATE=22050;
const HEAD=.12,CUE_GAP=.3,TAIL=.1,SQUELCH=.09,LOUDNESS=-18;

const DIGITS=["zero","one","two","three","four","five","six","seven","eight","niner"];
// Written form to spoken form: digits one by one, whole thousands of feet, ICAO "niner".
export function toSpeech(text){
return text
.replace(/start up, (?=DEMOAIR)/g,"start up; ") // a longer pause, or "up" runs into the call sign
.replace(/\b(\d+)000 feet\b/g,(_,n)=>[...n].map(d=>DIGITS[d]).join(" ")+" thousand feet")
.replace(/\b(\d)00 metres\b/g,(_,n)=>DIGITS[n]+" hundred metres")
.replace(/\d+/g,n=>[...n].map(d=>DIGITS[d]).join(" "))
.replace(/DEMOAIR/g,"Demo air").replace(/QNH/g,"Q N H").replace(/CAVOK/g,"Cav, oh, kay").replace(/Alfa/g,"Alpha")
.replace(/Climb to/g,"[[ klˈaɪm tuː ]]").replace(/Songshan/g,"[[ sˈʌŋ ʃˈɑːn ]]").replace(/Taitung/g,"[[ tˈaɪtˈʊŋ ]]").replace(/, dewpoint/g,"; dew point");
}

export function exec(command,args,options={}){
const result=spawnSync(command,args,{maxBuffer:1<<28,...options});
if(result.status!==0)throw new Error(command+" failed: "+(result.error||result.stderr));
return result;
}
export const ffmpeg=(...args)=>exec("ffmpeg",["-hide_banner","-nostats","-y",...args]);
export const hash=(kind,data)=>createHash(kind).update(data).digest("hex");
/** Which text a clip was recorded from; atc.test.mjs compares it with the present one. */
export const textHash=line=>hash("sha256",line.cues.map(c=>c.en).join("\n")).slice(0,16);
export const round=v=>Math.round(v*1000)/1000;

export async function ensureVoice(dir,{model,path,md5}){
for(const name of [model+".onnx",model+".onnx.json"]){
const file=join(dir,name);
if(existsSync(file))continue;
const response=await fetch(REPO+path+name);
if(!response.ok)throw new Error(name+": HTTP "+response.status);
writeFileSync(file,Buffer.from(await response.arrayBuffer()));
}
const actual=hash("md5",readFileSync(join(dir,model+".onnx")));
if(actual!==md5)throw new Error("MD5 mismatch: "+model);
}
// Speech as float samples with silence trimmed from both ends.
function synthesise(python,voices,work,voice,text){
const wav=join(work,"piper.wav");
exec(python,["-m","piper","-m",join(voices,voice.model+".onnx"),"-f",wav,"--length-scale",String(1/voice.speed),
"--noise-scale","0.4","--noise-w-scale","0.4","--sentence-silence","0.22"],{input:text+"\n"});
const trim="silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.07";
const raw=ffmpeg("-i",wav,"-af",`aresample=${RATE},${trim},areverse,${trim},areverse`,"-ac","1","-f","f32le","-").stdout;
return new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
}
export function radio(input,output,{low,high,noise,squelch},duration,bitrate){
const amp=db=>Math.pow(10,db/20).toFixed(5),end=duration-SQUELCH;
const band=`highpass=f=${low},highpass=f=${low},lowpass=f=${high},lowpass=f=${high}`;
// The 2.2 kHz lift keeps consonants clear through the narrow band.
const voice=`[0:a]${band},equalizer=f=2200:t=q:w=0.7:g=5,dynaudnorm=f=150:g=5:p=0.7:m=6,acompressor=threshold=0.1:ratio=6:attack=3:release=90:makeup=1.2,asoftclip=type=tanh,${band},lowpass=f=${high}[v]`;
const hiss=`anoisesrc=r=${RATE}:d=${duration}:c=white:a=1:s=320,${band},volume=${amp(noise+6)}[h]`;
const burst=`anoisesrc=r=${RATE}:d=${duration}:c=white:a=1:s=321,highpass=f=500,lowpass=f=${high},volume='${squelch?amp(-15):0}*(between(t,0,0.025)*0.5+gte(t,${end}))':eval=frame[b]`;
// Short frames keep the squelch edges sharp when the gate is evaluated per frame.
const graph=`${voice};${hiss};${burst.replace("anoisesrc=","anoisesrc=n=64:")};[v][h][b]amix=inputs=3:normalize=0:duration=longest`;
const mixed=output.replace(/\.mp3$/,".wav");
ffmpeg("-i",input,"-filter_complex",graph,"-ar",String(RATE),"-c:a","pcm_f32le",mixed);
encode(mixed,output,bitrate);
}
/** A voice that is not on the radio: its band, and another pitch at the same speed. */
function colour(input,output,[low,high],pitch=1,bitrate){
const mixed=output.replace(/\.mp3$/,".wav"),change=pitch===1?"":`asetrate=${Math.round(RATE*pitch)},aresample=${RATE},atempo=${(1/pitch).toFixed(4)},`;
ffmpeg("-i",input,"-af",`${change}highpass=f=${low},lowpass=f=${high},acompressor=threshold=0.12:ratio=3:attack=5:release=120:makeup=1.3`,"-ar",String(RATE),"-c:a","pcm_f32le",mixed);
encode(mixed,output,bitrate);
}
/** Same loudness for every clip, then a small mono file. */
export function encode(wav,output,bitrate="24k"){
const report=String(ffmpeg("-i",wav,"-af","ebur128","-f","null","-").stderr);
const loudness=Number(report.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)[1]);
ffmpeg("-i",wav,"-af",`volume=${LOUDNESS-loudness}dB,alimiter=limit=0.8:level=false`,
"-ar","16000","-ac","1","-c:a","libmp3lame","-b:a",bitrate,"-map_metadata","-1","-id3v2_version","0",output);
}
/** Puts the cues of one line behind each other, with room for the squelch at the end. */
export function assemble(parts){
const starts=[];let at=HEAD;
for(const p of parts){starts.push(at);at+=p.length/RATE+CUE_GAP;}
const duration=at-CUE_GAP+TAIL+SQUELCH,samples=new Float32Array(Math.ceil(duration*RATE));
parts.forEach((p,i)=>samples.set(p,Math.round(starts[i]*RATE)));
return {starts,duration,samples};
}
export const seconds=file=>ffmpeg("-i",file,"-ac","1","-ar","16000","-f","s16le","-").stdout.length/2/16000;

async function main(){
const arg=name=>{const i=process.argv.indexOf("--"+name);return i<0?null:process.argv[i+1];};
const {out:OUT,file:FILE,notice,lines:all,bitrate,roles,near}=SETS[arg("set")||"atc"],speakers=near?NEAR:VOICES;
const python=arg("python")||"python3",voices=resolve(arg("voices")||"piper-voices"),dry=arg("keep-dry");
mkdirSync(voices,{recursive:true});mkdirSync(OUT,{recursive:true});if(dry)mkdirSync(dry,{recursive:true});
for(const voice of Object.values(speakers))await ensureVoice(voices,voice);
const work=mkdtempSync(join(tmpdir(),"atc-"));
const only=arg("only")?.split(","),todo=only?all.filter(l=>only.includes(l.id)):all;
if(!todo.length)throw new Error("Unknown line id: "+only);
const clips=only?JSON.parse(readFileSync(join(OUT,FILE))).clips:{};
try{
for(const line of todo){
const {role,id,cues}=line;
const key=roles[role].voice,parts=cues.map(c=>synthesise(python,voices,work,speakers[key],toSpeech(c.en)));
const {starts,duration,samples}=near?{starts:[0],duration:parts[0].length/RATE+NEAR_TAIL,samples:Float32Array.from([...parts[0],...Array(Math.round(NEAR_TAIL*RATE)).fill(0)])}:assemble(parts);
const raw=join(work,"line.f32"),wav=join(work,"line.wav"),mp3=join(work,id+".mp3");
writeFileSync(raw,Buffer.from(samples.buffer));
ffmpeg("-f","f32le","-ar",String(RATE),"-ac","1","-i",raw,wav);
if(dry)copyFileSync(wav,join(dry,id+".wav"));
if(near)colour(wav,mp3,COLOUR[key],speakers[key].pitch,NEAR_BITRATE[key]||bitrate);else radio(wav,mp3,RADIO[key],duration,bitrate);
const data=readFileSync(mp3);
clips[id]={duration:round(seconds(mp3)),cues:starts.map((v,i)=>i?round(v):0),bytes:data.length,sha256:hash("sha256",data),text:textHash(line)};
console.log(id.padEnd(16),clips[id].duration.toFixed(2)+" s",data.length+" B");
}
// Replace the old set only after every line has rendered.
if(!only)for(const name of readdirSync(OUT))if(name.endsWith(".mp3"))rmSync(join(OUT,name));
for(const {id} of todo)copyFileSync(join(work,id+".mp3"),join(OUT,id+".mp3"));
}finally{rmSync(work,{recursive:true,force:true});}
const models=Object.fromEntries(Object.entries(speakers).map(([k,v])=>[k,v.model]));
writeFileSync(join(OUT,FILE),JSON.stringify({notice,voicesRevision:REVISION,voices:models,clips},null,1)+"\n");
const rendered=Object.values(clips);
console.log("total",round(rendered.reduce((n,c)=>n+c.duration,0))+" s",rendered.reduce((n,c)=>n+c.bytes,0)+" B");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
