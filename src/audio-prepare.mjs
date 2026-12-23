// SPDX-License-Identifier: GPL-2.0-only
// Gets a sound ready to be played: fetches and decodes a recording, makes the long loop out of the short one, or renders or
// calculates a synthesised sound. One after another, each in small pieces with pauses, so that nothing stutters while the cockpit opens.
import {SAMPLES} from "./audio-samples.mjs";
import {longLoopSteps,strokeSteps} from "./audio-texture.mjs";
import {BEDS,renderBed} from "./audio-beds.mjs";
import {SYNTHESISED,renderSynth} from "./audio-synth.mjs";
import {FLIGHT_SOUNDS,RATE as FLIGHT_RATE,flightSoundSteps} from "./flight-tones-logic.mjs";

const LOOP_RATE=22050; // Hz: that of the files; decoded at the rate of the device they would take twice the memory
const SLICE=4,REST=30; // milliseconds of work in one go; pause before each sound
const seedOf=name=>[...name].reduce((h,c)=>h*31+c.charCodeAt(0)|0,3);
const pause=ms=>new Promise(next=>setTimeout(next,ms));

/** getContext(): the running context. fetchFile(file, cache) resolves to the bytes. isOver(): nothing is needed any more. */
export function createPreparer({getContext,Offline,fetchFile,isOver}){
  const costs=new Map(),noise={};
  let queue=Promise.resolve();
  const inTurn=job=>{
    const turn=queue.then(()=>pause(REST)).then(()=>{if(isOver())throw new Error("disposed");return job();});
    queue=turn.catch(()=>{});return turn;
  };
  /** Counts the time the main thread is busy with a sound: in all, and the longest piece. */
  function meter(name){
    const cost={ms:0,longest:0,bytes:0};let since=performance.now();costs.set(name,cost);
    return {
      cost,go(){since=performance.now();},get spent(){return performance.now()-since;},
      stop(){const ms=performance.now()-since;cost.ms+=ms;cost.longest=Math.max(cost.longest,ms);}
    };
  }
  async function decode(bytes,rate){
    if(rate&&Offline)try{
      const buffer=await new Offline(1,1,rate).decodeAudioData(bytes.buffer.slice(0));
      if(buffer)return buffer;
    }catch{/* an old browser that has no such rate, or a damaged file: the next line tells */}
    return getContext().decodeAudioData(bytes.buffer);
  }
  function wrap(data,rate){
    const buffer=getContext().createBuffer(1,data.length,rate);buffer.getChannelData(0).set(data);return buffer;
  }
  async function shape(name,buffer,{loopStart=0,loopEnd=0,long,steady,slots,strokes:seconds}){
    if(!long&&!seconds)return {buffer,loopStart,loopEnd};
    const rate=buffer.sampleRate,data=buffer.getChannelData(0);
    if(seconds)return spread(name,strokeSteps(data,rate,slots,seconds),rate);
    return spread(name,longLoopSteps(data,Math.round(loopStart*rate),Math.round(loopEnd*rate),Math.round(long*rate),rate,{seed:seedOf(name),steady:steady!==false}),rate);
  }
  /** Runs a generator that makes samples, a few milliseconds at a time. It returns the samples, or {data, loopStart, loopEnd}. */
  async function spread(name,steps,rate){
    const clock=meter(name);
    for(;;){
      const {done,value}=steps.next();
      if(done){
        const made=value.data?value:{data:value,loopStart:0,loopEnd:value.length/rate},out={...made,buffer:wrap(made.data,rate)};
        clock.stop();return out;
      }
      if(clock.spent<SLICE)continue;
      clock.stop();await pause(0);if(isOver())throw new Error("disposed");clock.go();
    }
  }
  async function fetchRecording(name){
    const spec=SAMPLES[name],loop=!!(spec.long||spec.strokes||spec.loopEnd);
    for(let cache;;cache="reload"){ // the browser may have kept something else under this name, such as the login page of a hotel
      const bytes=await fetchFile(spec.file,cache);let buffer;
      try{buffer=await decode(bytes,loop&&LOOP_RATE);}
      catch(error){if(cache)throw new Error("聲音檔內容損壞（"+spec.file+"）",{cause:error});continue;}
      return loop?inTurn(()=>shape(name,buffer,spec)):{buffer,loopStart:0,loopEnd:0};
    }
  }
  async function render(name){
    const clock=meter(name);
    if(name in BEDS)return renderBed(name,Offline,async()=>{clock.stop();await pause(0);clock.go();});
    const made=renderSynth(name,Offline,noise);clock.stop();return made;
  }
  return {
    /** Resolves to {buffer, loopStart, loopEnd}. */
    async prepare(name){
      const sample=await(name in SAMPLES?fetchRecording(name):inTurn(()=>name in FLIGHT_SOUNDS?spread(name,flightSoundSteps(name),FLIGHT_RATE):render(name))),{length,numberOfChannels=1}=sample.buffer;
      const cost=costs.get(name)||{ms:0,longest:0};
      costs.set(name,Object.assign(cost,{bytes:length*numberOfChannels*4}));return sample;
    },
    /** What is not needed at once waits for this. */
    waitFor(promise){queue=promise.catch(()=>{});},
    /** Name to {ms, longest, bytes}: time on the main thread, its longest piece, memory. */
    costs,
    dispose(){noise.buffer=null;}
  };
}
