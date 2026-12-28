// the radio of the site (scripts/build-atc.mjs), in better quality, on the lines of the trailer; the pilots among themselves are heard in the room
import {radio} from "../../fix/scripts/build-atc.mjs";import {execFileSync} from "node:child_process";import fs from "node:fs";
const R="../radio/",out="plan/voice/";fs.mkdirSync(out,{recursive:true});const who={call1:"g",call2:"g",approved:"g",taxi:"g",bye:"g",awake:"p",request:"p",cleared:"t",lineup:"t",ready:"p",taxirb:"p"};
const P={g:{low:300,high:3600,noise:-44,squelch:true},t:{low:320,high:3500,noise:-44,squelch:true},p:{low:360,high:3400,noise:-44,squelch:true}};
for(const [id] of JSON.parse(fs.readFileSync(R+"lines.json","utf8"))){const src=`${R}dry/${id}.wav`,len=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",src]))+.12;
  if(who[id]){execFileSync("ffmpeg",["-loglevel","error","-y","-i",src,"-af","apad=pad_dur=0.12","-ar","22050","-ac","1",out+"in.wav"]);radio(out+"in.wav",out+id+".mp3",P[who[id]],len,"96k");}
  else execFileSync("ffmpeg",["-loglevel","error","-y","-i",src,"-af","highpass=f=140,lowpass=f=6500,equalizer=f=180:t=q:w=1:g=4,equalizer=f=2600:t=q:w=1:g=3,acompressor=threshold=0.08:ratio=5:attack=2:release=80:makeup=3,aecho=0.8:0.5:11|23|37:0.25|0.16|0.1","-ar","48000",out+id+".wav"]);}
