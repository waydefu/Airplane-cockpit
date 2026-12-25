// SPDX-License-Identifier: GPL-2.0-only
// Plays recorded lines one after another with subtitles and a believable silence before each reply: the tower scenarios
// of atc.mjs and the pieces of chatter.mjs. There is one player on the page, so two voices can never overlap.
import {replyDelay,waitNotice} from "./speech-logic.mjs";

const NOTICE_S=2.5,UNLOCK_LIMIT_S=4,LOAD_LIMIT_S=12,LEAD_S=.02,SLOW_S=2;
const NOTICE_LABEL="系統",SLOW_TEXT="語音載入中…";

const estimate=cue=>.8+cue.en.length*.075;
/** Cue start times and length of one line: measured values if available, else scaled estimates. */
export function timing(clip,cues,actual){
  const valid=clip&&Number.isFinite(clip.duration)&&Array.isArray(clip.cues)&&clip.cues.length===cues.length&&clip.cues.every(Number.isFinite);
  if(valid)return {duration:actual||clip.duration,starts:clip.cues};
  const lengths=cues.map(estimate),sum=lengths.reduce((a,b)=>a+b,0),duration=actual||sum;
  let at=0;
  return {duration,starts:lengths.map(v=>{const t=at*duration/sum;at+=v;return t;})};
}
/**
 * onSubtitle({label,zh,en,id,role,heading,weak}), onWaiting(text) during a silence, onEnd({id,reason}) with reason
 * "completed", "stopped" or "error". audio: what audio.mjs returns, or anything less; without sound the subtitles go on.
 * audio.speech(seconds, bus, least) is told of every line, so that the background steps back.
 */
export function createPlayer({audio,onSubtitle,onWaiting,onEnd,random=Math.random,
  fetch:load=(...a)=>globalThis.fetch(...a),setTimer=(f,ms)=>setTimeout(f,ms),clearTimer=t=>clearTimeout(t)}={}){
  let run=null,disposed=false;
  const manifests=new Map(),kept=new Map(); // kept: address of a clip that is wanted at once, and its data as a promise
  const call=(f,value)=>{try{f?.(value);}catch(error){console.error("Subtitle callback failed",error);}};
  const notice=(en,zh)=>call(onSubtitle,{speaker:NOTICE_LABEL,label:NOTICE_LABEL,en,zh,id:"notice",role:"system"});
  function show({set},line,cue){
    const {label}=set.roles[line.role];
    call(onSubtitle,{speaker:label,label,en:cue.en,zh:cue.zh,id:line.id,role:line.role,heading:set.heading,weak:set.weakness?.(line)});
  }

  // Everything a run waits on goes through these, so stop() leaves nothing behind.
  const after=(r,seconds,f)=>{const t=setTimer(()=>{r.timers.delete(t);if(!r.dead)f();},Math.max(0,seconds*1000));r.timers.add(t);return t;};
  const cancel=(r,t)=>{clearTimer(t);r.timers.delete(t);};
  const sleep=(r,seconds)=>new Promise(resolve=>after(r,seconds,resolve));
  const limit=(r,promise,seconds)=>new Promise((resolve,reject)=>{
    const t=after(r,seconds,()=>reject(new Error("timeout")));
    const done=f=>v=>{cancel(r,t);f(v);};
    Promise.resolve(promise).then(done(resolve),done(reject));
  });

  async function getFile(r,name,read){
    const response=await load(r.set.baseUrl+name,{signal:r.abort.signal});
    if(!response.ok)throw new Error(name+": HTTP "+response.status);
    return response[read]();
  }
  const running=()=>{try{const ctx=audio?.ctx;return ctx&&ctx.state==="running"?ctx:null;}catch{return null;}};
  async function output(r,unlocked){
    if(!running())await limit(r,unlocked,UNLOCK_LIMIT_S).catch(()=>{});
    const ctx=running();
    if(!ctx)return null;
    try{const bus=audio.bus(r.set.bus);return bus?{ctx,bus}:null;}catch{return null;}
  }
  const loadClip=(r,out,id)=>limit(r,(kept.get(r.set.baseUrl+id)?.then(data=>data.slice(0))||getFile(r,id+".mp3","arrayBuffer")).then(data=>out.ctx.decodeAudioData(data)),LOAD_LIMIT_S);

  function speak(r,{ctx,bus},buffer,line,clip){
    return new Promise(resolve=>{
      const source=ctx.createBufferSource(),{starts}=timing(clip,line.cues,buffer.duration);
      const way=r.set.connect?.({ctx,bus},line); // filters between the voice and the volume control, or none
      source.buffer=buffer;source.connect(way?way.input:bus);r.source=source;
      r.release=()=>{source.disconnect();way?.release();r.source=r.release=null;};
      source.onended=()=>{r.release?.();if(!r.dead)resolve();};
      const begin=ctx.currentTime+LEAD_S;
      source.start(begin);audio.speech?.(LEAD_S+buffer.duration,r.set.bus,r.set.least);
      // Follow the audio clock, not wall time: a suspended context also holds the subtitles.
      const next=k=>{
        show(r,line,line.cues[k]);
        if(k+1<starts.length)arm(k+1);
      };
      const arm=k=>{
        const left=begin+starts[k]-ctx.currentTime;
        if(left<=.01)next(k);
        else after(r,ctx.state==="running"?left:Math.max(left,.25),()=>arm(k));
      };
      next(0);
    });
  }
  async function caption(r,line,clip){
    const {duration,starts}=timing(clip,line.cues);
    for(let k=0;k<starts.length;k++){
      show(r,line,line.cues[k]);
      await sleep(r,(starts[k+1]??duration)-starts[k]);
    }
  }
  /** The silence before a reply. The next clip is on its way meanwhile, so a download is hidden by it, not added to it. */
  function pause(r,next){
    const delay=replyDelay(next,random),quiet=waitNotice(next,delay);
    if(quiet)after(r,quiet.at,()=>call(onWaiting,quiet.text));
    return sleep(r,delay);
  }
  async function arrived(r,clip){
    const slow=after(r,SLOW_S,()=>call(onWaiting,SLOW_TEXT));
    try{return await clip;}finally{cancel(r,slow);}
  }
  async function perform(r,lines,unlocked){
    const {baseUrl,manifestFile,intro}=r.set;
    if(!manifests.has(baseUrl))limit(r,getFile(r,manifestFile,"json"),LOAD_LIMIT_S).then(v=>manifests.set(baseUrl,v),()=>{});
    let out=await output(r,unlocked),upcoming=null;
    if(r.dead)return;
    const silent=async why=>{
      console.warn("Speech unavailable",why);
      out=null;upcoming=null;
      notice("Audio unavailable. Subtitles only.","語音無法播放，改為僅顯示字幕。");
      await sleep(r,NOTICE_S);
    };
    if(!out)await silent("no running audio output");
    else if(intro){
      upcoming=loadClip(r,out,lines[0].id);upcoming.catch(()=>{});
      await sleep(r,intro(end=>{r.release=end;}));
      r.release?.();r.release=null;
    }
    for(let i=0;i<lines.length;i++){
      const line=lines[i],next=lines[i+1];
      let buffer=null;
      if(out){
        try{buffer=await arrived(r,upcoming||loadClip(r,out,line.id));}
        catch(error){if(r.dead)return;await silent(error);}
        if(r.dead)return;
      }
      const clip=manifests.get(baseUrl)?.clips?.[line.id];
      if(buffer){
        // Fetch only the next clip while this one plays: small download peak, one decoded clip in reserve.
        upcoming=next?loadClip(r,out,next.id):null;
        upcoming?.catch(()=>{});
        try{await speak(r,out,buffer,line,clip);}
        catch(error){if(r.dead)return;await silent(error);await caption(r,line,clip);}
      }else await caption(r,line,clip);
      if(next)await pause(r,next);
    }
  }
  function finish(r,reason){
    if(r.dead)return;
    r.dead=true;run=null;
    r.abort.abort();
    r.timers.forEach(clearTimer);r.timers.clear();
    if(r.source){r.source.onended=null;try{r.source.stop();}catch{/* had not begun */}}
    try{r.release?.();audio?.speech?.(0);}catch{/* never connected */}
    call(onEnd,{id:r.id,reason});
  }
  const stop=()=>{if(run)finish(run,"stopped");};
  return {
    /** Id of what is playing, or null. */
    get playing(){return run?run.id:null;},
    /**
     * Plays item {id,lines:[{id,role,cues:[{en,zh}],wait,cut}]} instead of whatever is playing. set: baseUrl with
     * trailing slash, manifestFile, bus, roles; and if wanted heading, weakness(line), intro(ends) that makes a sound,
     * hands ends() what silences it and returns the seconds until the first line, connect({ctx,bus},line) that returns
     * {input,release()}.
     * Call from a user gesture if the sound may still be locked. Never throws.
     */
    play(item,set){
      if(disposed)return false;
      stop();
      const r=run={id:item.id,set,dead:false,timers:new Set(),source:null,release:null,abort:new AbortController()};
      let unlocked=null;
      if(!running())try{unlocked=audio?.unlock?.();}catch(error){console.warn("Audio unlock failed",error);}
      perform(r,item.lines,unlocked).then(()=>finish(r,"completed"),error=>{
        if(r.dead)return;
        console.error("Speech failed",error);
        notice("Playback interrupted.","播放中斷。");
        finish(r,"error");
      });
      return true;
    },
    /** Fetches the clips of these lines of a set before they are due, for what cannot wait for the network. Call it as often as you like. */
    prepare(lines,{baseUrl}){
      for(const {id} of lines)if(!kept.has(baseUrl+id)){
        const data=getFile({set:{baseUrl},abort:new AbortController()},id+".mp3","arrayBuffer");
        kept.set(baseUrl+id,data);data.catch(()=>kept.delete(baseUrl+id)); // asked for again
      }
    },
    notice,stop,
    dispose(){stop();disposed=true;}
  };
}
