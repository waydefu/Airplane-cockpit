// SPDX-License-Identifier: GPL-2.0-only
// Cockpit sound: GPL-2.0 FlightGear samples (public/audio/a320/sources.json) plus
// synthesised wind, rain and distant apron noise. Nothing is created or downloaded
// before unlock(), and nothing here runs per frame: all fades and spool-ups are
// scheduled once on the audio thread. Engines are not simulated, so none are heard.
import {hasAc,hasDc} from "./sim.mjs";

// Same durations as sim.mjs, so one schedule per phase stays in step with the simulated speed.
export const APU_START_SECONDS=8,APU_STOP_SECONDS=16;
// loopStart/loopEnd come from sources.json; tests keep both in step.
export const SAMPLES=Object.freeze({
  button:{file:"button.wav",gain:.5},
  fcu:{file:"fcu.wav",gain:.45},
  switch:{file:"switch.wav",gain:.4},
  knob:{file:"knob.wav",gain:.3},
  lever:{file:"lever.wav",gain:.55},
  relay:{file:"relay.wav",gain:.6},
  chime:{file:"chime.mp3",gain:.35},
  avionics:{file:"avionics.mp3",gain:.32,loopStart:.149977,loopEnd:4.068345},
  aircond:{file:"aircond.mp3",gain:.6,loopStart:.149977,loopEnd:3.551338},
  apu:{file:"apu.mp3",gain:.22,loopStart:.149977,loopEnd:2.871066}
});
const ESSENTIAL=["button","fcu","switch","knob","lever","relay","chime"];
const AMBIENT_RATE=24000,LEAD=.25,FADE=.6;
export const AMBIENT=Object.freeze({
  wind:{seconds:12.1,channels:1,gain:.3},
  gust:{seconds:8.7,channels:2,gain:.3},
  apron:{seconds:10.3,channels:1,gain:.3},
  rain:{seconds:6.1,channels:2,gain:.6}
});
const WEATHER=Object.freeze({
  clear:{wind:.5,gust:.35,apron:1,rain:0},
  cloudy:{wind:.8,gust:.7,apron:.9,rain:0},
  rain:{wind:1,gust:.8,apron:.5,rain:1},
  fog:{wind:.25,gust:.1,apron:.6,rain:0}
});
const CONTROL_SOUNDS=[
  [/^(ParkBrk|[LR]cutoff)$/,"lever"],[/^(fd|ap)[12]$/,"fcu"],
  [/Swtch$|ModeKnb$|^eng_mode$/,"switch"],[/Knb$|[-_]sel$|_lt/,"knob"]
];
/** Mechanical sound of a control. It says the control moved, not that a system reacted. */
export function soundForControl(id){return CONTROL_SOUNDS.find(([pattern])=>pattern.test(id))?.[1]||"button";}

const clamp01=v=>Math.min(1,Math.max(0,Number(v)||0));
/** Audible APU speed for simulated N 0..1: slow on the starter, then accelerating. */
export function apuSpeed(progress){const p=clamp01(progress);return .3*p+.7*p*p*(3-2*p);}
const apuRate=n=>.22+.78*apuSpeed(n);
const apuLevel=n=>SAMPLES.apu.gain*Math.pow(apuSpeed(n),1.3);
/** Ambient loop levels for weather and local time; Songshan's apron is quiet at night. */
export function ambientLevels(weather,hours=12){
  const w=WEATHER[weather]||WEATHER.clear,h=((Number(hours)||0)%24+24)%24;
  return {...w,apron:w.apron*(h>=23||h<6?.3:1)};
}
/** The parts of the simulator state that can be heard. Writes into `out`. */
export function readAudioState(s,out={}){
  out.bat1=!!s.batteries?.[0];out.bat2=!!s.batteries?.[1];
  out.ext=!!s.externalPower;out.gen=!!(s.apuAvailable&&s.apuGenerator);
  out.ac=hasAc(s);out.dc=hasDc(s);
  out.bleed=!!(s.apuAvailable&&s.apuBleed); // packs are not simulated and are assumed ON
  out.belts=!!s.seatbelts;
  out.master=!!s.apuMaster;
  out.apu=s.apuAvailable?"run":s.apuStarting?"start":s.apuN>0?"stop":"off";
  out.apuN=out.apu==="run"?1:clamp01(s.apuN/100);
  return out;
}
/** Calls emit(name,options) for every one-shot caused by going from `a` to `b`. */
export function audioEvents(a,b,emit){
  if(a.ext!==b.ext)emit("relay");
  if(a.gen!==b.gen)emit("relay",{gain:.7,rate:1.08});
  if(a.bat1!==b.bat1||a.bat2!==b.bat2)emit("relay",{gain:.35,rate:1.25});
  if(a.belts!==b.belts&&b.dc)emit("chime");
}

/** Equal-power fold of the tail after the loop into its start, so the loop wraps without a seam. */
export function foldLoop(data,start,length,fade){
  for(let i=0;i<fade;i++){
    const t=(i+.5)/fade*Math.PI/2;
    data[start+i]=data[start+i]*Math.sin(t)+data[start+length+i]*Math.cos(t);
  }
  return data;
}
export function fillNoise(data,seed=1){
  let x=seed>>>0||1;
  for(let i=0;i<data.length;i++){x=Math.imul(x,1664525)+1013904223|0;data[i]=x/2147483648;}
  return data;
}

// Builds one ambient bed on an OfflineAudioContext; the browser renders it off the main thread.
async function renderAmbient(name,Offline,noiseCache){
  const spec=AMBIENT[name],length=Math.round(spec.seconds*AMBIENT_RATE);
  const lead=Math.round(LEAD*AMBIENT_RATE),fade=Math.round(FADE*AMBIENT_RATE);
  const ctx=new Offline(spec.channels,lead+length+fade,AMBIENT_RATE);
  if(!noiseCache.buffer){
    noiseCache.buffer=ctx.createBuffer(1,Math.round(13.3*AMBIENT_RATE),AMBIENT_RATE); // buffers may be shared between contexts
    fillNoise(noiseCache.buffer.getChannelData(0),20261);
  }
  const noise=noiseCache.buffer;
  const merger=spec.channels>1?ctx.createChannelMerger(spec.channels):null;
  if(merger)merger.connect(ctx.destination);
  const outputs=[];
  for(let ch=0;ch<spec.channels;ch++){
    const g=ctx.createGain();
    if(merger)g.connect(merger,0,ch);else g.connect(ctx.destination);
    outputs.push(g);
  }
  const source=(buffer,offset)=>{const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.start(0,offset);return s;};
  const chain=(from,to,gain,...filters)=>{
    let node=from;
    for(const [type,frequency,Q=.7] of filters){
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=Q;node.connect(f);node=f;
    }
    const g=ctx.createGain();g.gain.value=gain;node.connect(g);g.connect(to);return {gain:g,last:node};
  };
  // Swell with a whole number of cycles per loop, so the level also matches at the seam.
  const swell=(param,cycles,depth)=>{
    const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=cycles/spec.seconds;g.gain.value=depth;
    o.connect(g);g.connect(param);o.start();
  };
  outputs.forEach((out,ch)=>{
    const white=source(noise,1.7+ch*5.3);
    if(name==="wind"){
      const a=chain(white,out,.9,["lowpass",190],["highpass",45]);swell(a.gain.gain,2,.3);swell(a.gain.gain,5,.15);
    }else if(name==="gust"){
      const a=chain(white,out,.35,["bandpass",430,1.1],["lowpass",900]);swell(a.gain.gain,1,.2);swell(a.gain.gain,3,.1);
      swell(a.last.frequency,2,170);
    }else if(name==="apron"){
      const a=chain(white,out,.9,["lowpass",130],["highpass",50]);swell(a.gain.gain,1,.25);
      const b=chain(white,out,.05,["bandpass",620,3]);swell(b.gain.gain,2,.03);
    }else if(name==="rain"){
      chain(white,out,.1,["highpass",900],["lowpass",4200]);
      // Single drops on the skin and windshield: sparse impulses through two resonances.
      const drops=ctx.createBuffer(1,lead+length+fade,AMBIENT_RATE),d=drops.getChannelData(0);
      let x=77+ch*991;
      const random=()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>8)/16777216;};
      for(let i=0;i<d.length;i+=1+Math.floor(-Math.log(1-random())*AMBIENT_RATE/140))d[i]=(random()<.5?-1:1)*(.25+random()**4*2.4);
      const hits=ctx.createBufferSource();hits.buffer=drops;hits.start();
      chain(hits,out,1.6,["bandpass",2300,2.2]);chain(hits,out,1.7,["bandpass",620,3]);
    }
  });
  const buffer=await ctx.startRendering();
  for(let ch=0;ch<spec.channels;ch++)foldLoop(buffer.getChannelData(ch),lead,length,fade);
  return {buffer,loopStart:lead/AMBIENT_RATE,loopEnd:(lead+length)/AMBIENT_RATE};
}

const BUSES=["master","cockpit","ambient","atc"];
const GESTURES=["pointerup","touchend","keydown","click"];
/**
 * baseUrl is the audio directory that contains a320/; leave it out for the project's own.
 * `env` replaces browser globals in tests. `ctx` and bus() are null until unlock().
 */
export function createAudio({baseUrl,onError=()=>{},env=globalThis}={}){
  const base=baseUrl?new URL(baseUrl,env.document?.baseURI||import.meta.url):new URL("../public/audio/",import.meta.url);
  if(!base.pathname.endsWith("/"))base.pathname+="/";
  const doc=env.document,volumes={master:1,cockpit:1,ambient:1,atc:1},buses={};
  const cache=new Map(),loaded=new Map(),wanted=new Map(),playing=new Map(),lastPlayed=new Map(),noiseCache={};
  const abort=new AbortController();
  let ctx=null,muted=false,ready=false,disposed=false,armed=false,unlocking=null;
  let heard=null,next={},lastState=null,apu=null,weather="clear",hours=12,ambientQueue=Promise.resolve();

  const gainFor=bus=>bus==="master"&&muted?0:volumes[bus];
  const audible=bus=>!muted&&volumes.master>0&&volumes[bus]>0;
  const running=()=>!!ctx&&ctx.state==="running";
  const busOf=name=>name in AMBIENT?"ambient":"cockpit";

  // ---- buffers ----
  // Resolves to {buffer,loopStart,loopEnd}, or null if it cannot be had. After a failure the next use retries, at most every 5 s.
  function load(name){
    if(!ctx||disposed)return Promise.resolve(null);
    let p=cache.get(name);
    if(!p){
      p=(name in AMBIENT?queueAmbient(name):fetchSample(name))
        .then(sample=>{if(disposed)return null;loaded.set(name,sample);return sample;})
        .catch(error=>{setTimeout(()=>cache.delete(name),5000).unref?.();if(!disposed)onError(name,error);return null;});
      cache.set(name,p);
    }
    return p;
  }
  // One bed at a time, each in its own task and after the clicks, so entering the cockpit does not stutter.
  function queueAmbient(name){
    const turn=ambientQueue.then(()=>new Promise(next=>setTimeout(next,30))).then(()=>{
      if(disposed)throw new Error("disposed");
      return renderAmbient(name,env.OfflineAudioContext||env.webkitOfflineAudioContext,noiseCache);
    });
    ambientQueue=turn.catch(()=>{});return turn;
  }
  async function fetchSample(name){
    const spec=SAMPLES[name];
    const response=await env.fetch(new URL("a320/"+spec.file,base).href,{signal:abort.signal});
    if(!response.ok)throw new Error("HTTP "+response.status+" "+spec.file);
    const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
    return {buffer,loopStart:spec.loopStart||0,loopEnd:spec.loopEnd||buffer.duration};
  }

  // ---- loops ----
  // A voice remembers its last ramp so its present level is known without cancelAndHoldAtTime.
  const levelNow=(v,t)=>t>=v.t1?v.to:v.from+(v.to-v.from)*Math.max(0,(t-v.t0)/(v.t1-v.t0));
  function ramp(v,to,seconds){
    const t=ctx.currentTime,from=levelNow(v,t);
    v.from=from;v.to=to;v.t0=t;v.t1=t+Math.max(.01,seconds);
    const g=v.gain.gain;g.cancelScheduledValues(0);g.setValueAtTime(from,t);g.linearRampToValueAtTime(to,v.t1);
  }
  function startVoice(name,sample){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=sample.buffer;source.loop=true;source.loopStart=sample.loopStart;source.loopEnd=sample.loopEnd;
    gain.gain.value=0;source.connect(gain);gain.connect(buses[busOf(name)]);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(0,sample.loopStart+Math.random()*(sample.loopEnd-sample.loopStart));
    return {source,gain,from:0,to:0,t0:0,t1:0};
  }
  function applyLoop(name){
    const want=wanted.get(name),on=!!want?.on&&audible(busOf(name)),voice=playing.get(name);
    if(!ctx)return;
    if(!on){
      if(!voice)return;
      const fade=want?.fade??.4;
      playing.delete(name);ramp(voice,0,fade);voice.source.stop(ctx.currentTime+fade+.05);
      return;
    }
    const sample=loaded.get(name);
    if(!sample){load(name).then(s=>{if(s)applyLoop(name);});return;}
    const level=want.gain*(SAMPLES[name]||AMBIENT[name]).gain;
    if(voice){if(voice.to!==level)ramp(voice,level,want.fade);return;}
    const fresh=startVoice(name,sample);
    playing.set(name,fresh);ramp(fresh,level,want.fade);
  }
  /** Turns a looping sound on or off. Returns false for a name that is not a loop. */
  function setLoop(name,on,{gain=1,fade=.6}={}){
    if(name==="apu"||!(name in AMBIENT||SAMPLES[name]?.loopEnd))return false; // the APU follows sync()
    const w=wanted.get(name);
    if(w&&w.on===!!on&&w.gain===gain){w.fade=fade;return true;}
    wanted.set(name,{on:!!on,gain,fade});applyLoop(name);return true;
  }

  // ---- APU: one loop whose pitch and level follow the simulated speed ----
  const APU_SLOPE={start:1/APU_START_SECONDS,run:0,stop:-1/APU_STOP_SECONDS};
  const apuNow=()=>clamp01(apu.n+APU_SLOPE[apu.mode]*(ctx.currentTime-apu.at));
  function dropApu(){
    const t=ctx.currentTime,level=apu.gain.gain;
    level.cancelScheduledValues(0);level.setValueAtTime(apuLevel(apuNow()),t);level.linearRampToValueAtTime(0,t+.4);
    apu.source.stop(t+.45);apu=null;
  }
  function applyApu(){
    if(!ctx)return;
    const mode=heard?.apu||"off";
    if(mode==="off"||!audible("cockpit")){if(apu)dropApu();return;}
    const sample=loaded.get("apu");
    if(!sample){load("apu").then(got=>{if(got)applyApu();});return;}
    const n=heard.apuN;
    // sync() repeats while the speed changes; a schedule that is already right is left alone.
    if(apu?.mode===mode&&Math.abs(apuNow()-n)<.08)return;
    if(apu?.mode==="stop")dropApu(); // that voice already has a stop time
    const fresh=!apu;
    if(fresh)apu=Object.assign(startVoice("apu",sample),{n,mode,at:ctx.currentTime});
    // Present values come from the schedule itself: AudioParam.value ignores automation in some browsers.
    const t=ctx.currentTime,present=apuNow(),{source:{playbackRate:rate},gain:{gain:level}}=apu;
    Object.assign(apu,{n,mode,at:t});
    rate.cancelScheduledValues(0);rate.setValueAtTime(apuRate(present),t);
    level.cancelScheduledValues(0);level.setValueAtTime(fresh?0:apuLevel(present),t);
    const end=mode==="stop"?0:1,seconds=mode==="run"?.4:Math.max(.05,Math.abs((end-n)/APU_SLOPE[mode])),steps=mode==="run"?1:16;
    for(let i=1;i<=steps;i++){
      const at=t+seconds*i/steps,step=n+(end-n)*i/steps;
      rate.linearRampToValueAtTime(apuRate(step),at);level.linearRampToValueAtTime(apuLevel(step),at);
    }
    if(mode==="stop")apu.source.stop(t+seconds+.05);
  }

  // ---- one-shots ----
  /** Plays a one-shot now. A sound that is not decoded yet is dropped, never played late. */
  function play(name,{gain=1,rate=1,pan=0}={}){
    const spec=SAMPLES[name];
    if(!spec||spec.loopEnd||!running()||!audible("cockpit"))return false;
    const sample=loaded.get(name);
    if(!sample){load(name);return false;}
    const t=ctx.currentTime;
    if(t-(lastPlayed.get(name)??-1)<.03)return false;
    lastPlayed.set(name,t);
    const source=ctx.createBufferSource(),level=ctx.createGain();
    source.buffer=sample.buffer;source.playbackRate.value=rate;level.gain.value=gain*spec.gain;
    source.connect(level);
    let panner=null;
    if(pan&&ctx.createStereoPanner){
      panner=ctx.createStereoPanner();panner.pan.value=Math.min(1,Math.max(-1,pan));
      level.connect(panner);panner.connect(buses.cockpit);
    }else level.connect(buses.cockpit);
    source.onended=()=>{source.disconnect();level.disconnect();panner?.disconnect();};
    source.start();return true;
  }
  /** Click for a control press or a knob step, with slight variation so repeats do not sound mechanical. */
  function press(id){return play(soundForControl(id),{rate:.96+Math.random()*.08});}

  // ---- state ----
  /**
   * Call after any state change. `state` may be the same mutated object each time:
   * what was last heard is remembered here, so `prev` only matters on the first call.
   */
  function sync(state,prev){
    if(disposed||!state)return;
    lastState=state;readAudioState(state,next);
    const before=heard||(prev&&prev!==state?readAudioState(prev):null);
    if(before)audioEvents(before,next,play);
    const spare=heard||{};heard=next;next=spare;
    setLoop("avionics",heard.ac,{fade:heard.ac?2.5:1.4});
    setLoop("aircond",heard.bleed,{fade:heard.bleed?3:2});
    if(heard.master)load("apu"); // ahead of the START press
    applyApu();
  }
  // Weather and local time select the synthesised outside noise.
  function applyAmbience(fade){
    if(!ctx||disposed)return;
    const levels=ambientLevels(weather,hours);
    for(const name of Object.keys(AMBIENT))setLoop(name,levels[name]>0,{gain:levels[name]||1,fade});
  }
  function setWeather(kind){weather=kind;applyAmbience(2);}
  function setTime(value){hours=value;applyAmbience(2);}

  // ---- mix ----
  function applyMix(){
    if(!ctx)return;
    for(const bus of BUSES)buses[bus].gain.setTargetAtTime(gainFor(bus),ctx.currentTime,.03);
    for(const name of wanted.keys())applyLoop(name); // silent buses keep no loop running
    applyApu();
  }
  function setVolume(bus,value){
    if(!(bus in volumes))return false;
    volumes[bus]=clamp01(value);applyMix();return true;
  }
  function setMuted(value){muted=!!value;applyMix();}

  // ---- context life cycle ----
  function arm(){
    if(armed||disposed)return;armed=true;
    for(const type of GESTURES)env.addEventListener?.(type,resume,{capture:true,passive:true});
  }
  function disarm(){
    if(!armed)return;armed=false;
    for(const type of GESTURES)env.removeEventListener?.(type,resume,{capture:true});
  }
  // resume() may stay pending until a gesture, so nothing waits for it without a time limit.
  function resume(){
    if(!ctx||disposed||doc?.hidden)return Promise.resolve(false);
    return Promise.resolve(ctx.resume()).then(()=>{if(lastState)sync(lastState);return running();},()=>false);
  }
  function onStateChange(){
    if(disposed||doc?.hidden)return;
    if(ctx.state==="running")disarm();else arm(); // e.g. a phone call on iOS
  }
  function onVisibility(){
    if(!ctx||disposed)return;
    if(doc.hidden)Promise.resolve(ctx.suspend()).catch(()=>{});
    else{arm();resume().then(ok=>{if(ok)disarm();});}
  }
  async function begin(){
    const clicks=Promise.all(ESSENTIAL.map(load));ambientQueue=clicks;
    applyAmbience(3);applyMix();
    const essentials=await clicks;
    if(disposed)return;
    ready=essentials.every(Boolean);
    // The rest is small; fetch it early so power-up is heard at once.
    for(const name of ["avionics","apu","aircond"])await load(name);
  }
  /** Call from a user gesture. Resolves true once the context runs; samples follow, see `ready`. */
  function unlock(){
    if(disposed)return Promise.resolve(false);
    if(unlocking)return unlocking;
    if(ctx)return running()?Promise.resolve(true):resume();
    const Context=env.AudioContext||env.webkitAudioContext;
    if(!Context)return Promise.resolve(false);
    try{ctx=new Context({latencyHint:"interactive"});}
    catch(error){ctx=null;onError("context",error);return Promise.resolve(false);}
    for(const bus of BUSES){buses[bus]=ctx.createGain();buses[bus].gain.value=gainFor(bus);}
    buses.master.connect(ctx.destination);
    for(const bus of BUSES)if(bus!=="master")buses[bus].connect(buses.master);
    ctx.addEventListener?.("statechange",onStateChange);
    doc?.addEventListener("visibilitychange",onVisibility);
    arm();
    begin().catch(error=>onError("samples",error));
    const limit=new Promise(done=>setTimeout(()=>done(running()),1500));
    unlocking=Promise.race([resume(),limit]).then(ok=>{if(ok)disarm();unlocking=null;return ok;});
    return unlocking;
  }
  function dispose(){
    if(disposed)return;disposed=true;ready=false;
    abort.abort();disarm();doc?.removeEventListener("visibilitychange",onVisibility);
    if(ctx){
      ctx.removeEventListener?.("statechange",onStateChange);
      for(const v of [...playing.values(),apu])try{v?.source.stop();}catch{/* already stopped */}
      if(ctx.state!=="closed")Promise.resolve(ctx.close()).catch(()=>{});
    }
    playing.clear();wanted.clear();loaded.clear();cache.clear();noiseCache.buffer=null;apu=null;
  }
  return {
    get ctx(){return ctx;},get ready(){return ready;},get muted(){return muted;},
    unlock,setVolume,setMuted,bus:name=>buses[name]||null,
    play,press,setLoop,setWeather,setTime,sync,dispose
  };
}
