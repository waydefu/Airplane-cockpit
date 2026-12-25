// node voice/radio9.mjs SITE: the radio of the site on the lines of say9.py: dry/ID.wav becomes out/ID.wav
import {execFileSync} from "node:child_process";const {radio}=await import(process.argv[2]+"/scripts/build-atc.mjs");
const P={t:{low:320,high:3500,noise:-44,squelch:true},p:{low:360,high:3400,noise:-44,squelch:true},g:{low:300,high:3600,noise:-44,squelch:true}},who={cleared:"t",lineup:"t",bye:"t",roger:"p",ready:"p",released:"p",brakes:"g"};
const T="silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05";
for(const [id,w] of Object.entries(who)){execFileSync("ffmpeg",["-loglevel","error","-y","-i",`dry/${id}.wav`,"-af",`${T},areverse,${T},areverse,apad=pad_dur=0.12`,"-ar","22050","-ac","1","in.wav"]);
  const len=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0","in.wav"]));radio("in.wav",`out/${id}.mp3`,P[w],len,"96k");execFileSync("ffmpeg",["-loglevel","error","-y","-i",`out/${id}.mp3`,"-ar","48000",`out/${id}.wav`]);console.log(id,len.toFixed(2));}
