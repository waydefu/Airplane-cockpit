// SPDX-License-Identifier: GPL-2.0-only
// Plays the sounds of the aircraft: GPL-2.0 FlightGear recordings (public/audio/a320/sources.json) and synthesised
// beds. The tables and rules are in audio-samples.mjs. Nothing is created or downloaded before unlock(), and nothing
// here runs per frame: fades and spool-ups are scheduled on the audio thread when the state changes.
import {APU_PLACE,LOOPS,SAMPLES,SYNTHESISED,ambientLevels,apuLater,apuLevel,apuRate,apuSpeedSettles,audioEvents,clamp01,placeNumber,readAudioState,soundForControl} from "./audio-samples.mjs";
import {renderBed} from "./audio-synth.mjs";


const ESSENTIAL=["button","fcu","switch","knob","lever","relay","chime"];
const EARLY=["avionics","apu","aircond","engineInside","engineOutside","starter"]; // so that a start is heard at once
const FOLLOW=.3; // seconds: the state arrives every quarter of a second, each step fades into the next
const CROSS_FADE=.5; // seconds between inside and outside
const OUTSIDE_CLICKS=.6;
const BUSES=["master","cockpit","ambient","atc","chatter"];
const GESTURES=["pointerup","touchend","keydown","click"];
/**
 * baseUrl is the audio directory that contains a320/; leave it out for the project's own.
 * fetchBytes(url, {signal, cache}) downloads one recording as Uint8Array. onFailures() is called whenever `failures`
 * (name to Error) has changed; retry() fetches those again and resolves when each of them has come or failed.
 * `env` replaces browser globals in tests. `ctx` and bus() are null until unlock().
 */
export function createAudio({baseUrl,onFailures=()=>{},fetchBytes,env=globalThis}={}){
  const base=baseUrl?new URL(baseUrl,env.document?.baseURI||import.meta.url):new URL("../public/audio/",import.meta.url);
  if(!base.pathname.endsWith("/"))base.pathname+="/";
  const doc=env.document,volumes={master:1,cockpit:1,ambient:1,atc:1,chatter:1},buses={};
  const cache=new Map(),loaded=new Map(),failures=new Map(),wanted=new Map(),playing=new Map(),lastPlayed=new Map(),noiseCache={};
  const abort=new AbortController();
  let ctx=null,muted=false,disposed=false,armed=false,unlocking=null;
  let heard=null,next={},lastState=null,apu=null,weather="clear",hours=12,place=0,apuPlace=null,ambientQueue=Promise.resolve();

  const gainFor=bus=>bus==="master"&&muted?0:volumes[bus];
  const audible=bus=>!muted&&volumes.master>0&&volumes[bus]>0;
  const running=()=>!!ctx&&ctx.state==="running";
  // A loop is one of LOOPS, or a bed that the weather asks for under its own name.
  const sampleOf=name=>LOOPS[name]?.sample||name;
  const busOf=name=>LOOPS[name]?LOOPS[name].bus||"cockpit":"ambient";
  const isLoop=name=>name in LOOPS||name in SYNTHESISED;

  // ---- buffers ----
  function fail(name,error){if(disposed)return;failures.set(name,error);onFailures();}
  // Resolves to {buffer,loopStart,loopEnd}, or null if it cannot be had. After a failure the next use retries, at most every 5 s.
  // Loops that are wanted by then start by themselves, whoever asked for the recording.
  function load(name){
    if(!ctx||disposed)return Promise.resolve(null);
    let p=cache.get(name);
    if(!p){
      p=(name in SYNTHESISED?queueBed(name):fetchSample(name))
        .then(sample=>{if(disposed)return null;loaded.set(name,sample);if(failures.delete(name))onFailures();startWaiting(name);return sample;})
        .catch(error=>{setTimeout(()=>{if(cache.get(name)===p)cache.delete(name);},5000).unref?.();fail(name,error);return null;});
      cache.set(name,p);
    }
    return p;
  }
  function startWaiting(key){
    for(const name of wanted.keys())if(sampleOf(name)===key)applyLoop(name);
    if(key==="apu")applyApu();
  }
  function retry(){
    const names=[...failures.keys()];if(names.length){failures.clear();onFailures();}
    for(const name of names)cache.delete(name);
    return Promise.all(names.map(name=>name==="context"?unlock():load(name)));
  }
  // One bed at a time, each in its own task and after the clicks, so entering the cockpit does not stutter.
  function queueBed(name){
    const turn=ambientQueue.then(()=>new Promise(next=>setTimeout(next,30))).then(()=>{
      if(disposed)throw new Error("disposed");
      return renderBed(name,env.OfflineAudioContext||env.webkitOfflineAudioContext,noiseCache);
    });
    ambientQueue=turn.catch(()=>{});return turn;
  }
  async function fetchSample(name){
    const spec=SAMPLES[name];
    for(let cache;;cache="reload"){ // the browser may have kept something else under this name, such as the login page of a hotel
      const bytes=await fetchBytes(new URL("a320/"+spec.file,base).href,{signal:abort.signal,cache});
      try{
        const buffer=await ctx.decodeAudioData(bytes.buffer);
        return {buffer,loopStart:spec.loopStart||0,loopEnd:spec.loopEnd||buffer.duration};
      }catch(error){if(cache)throw new Error("聲音檔內容損壞（"+spec.file+"）",{cause:error});}
    }
  }

  // ---- loops ----
  // A voice remembers its last ramp so its present level is known without cancelAndHoldAtTime.
  const levelNow=(v,t)=>t>=v.t1?v.to:v.from+(v.to-v.from)*Math.max(0,(t-v.t0)/(v.t1-v.t0));
  function ramp(v,to,seconds){
    const t=ctx.currentTime,from=levelNow(v,t);
    v.from=from;v.to=to;v.t0=t;v.t1=t+Math.max(.01,seconds);
    const g=v.gain.gain;g.cancelScheduledValues(0);g.setValueAtTime(from,t);g.linearRampToValueAtTime(to,v.t1);
  }
  function startVoice(sample,out,pan=0){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=sample.buffer;source.loop=true;source.loopStart=sample.loopStart;source.loopEnd=sample.loopEnd;
    const panner=pan&&ctx.createStereoPanner?ctx.createStereoPanner():null;
    gain.gain.value=0;source.connect(gain);
    if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(out);}else gain.connect(out);
    source.onended=()=>{source.disconnect();gain.disconnect();panner?.disconnect();};
    source.start(0,sample.loopStart+Math.random()*(sample.loopEnd-sample.loopStart));
    return {source,gain,from:0,to:0,t0:0,t1:0,rate:0};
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
    const key=sampleOf(name),sample=loaded.get(key);
    if(!sample){load(key);return;}
    const level=want.gain*(SAMPLES[key]||SYNTHESISED[key]).gain;
    const loop=voice||startVoice(sample,buses[busOf(name)],LOOPS[name]?.pan);
    if(!voice)playing.set(name,loop);
    if(!voice||voice.to!==level)ramp(loop,level,want.fade);
    if(loop.rate!==want.rate)glide(loop,want.rate);
  }
  /** Changes the pitch; a new voice starts with the right one. */
  function glide(voice,rate){
    const param=voice.source.playbackRate,t=ctx.currentTime;
    param.cancelScheduledValues(0);param.setValueAtTime(voice.rate||rate,t);
    if(voice.rate)param.linearRampToValueAtTime(rate,t+FOLLOW);
    voice.rate=rate;
  }
  /** Turns a looping sound on or off. Returns false for a name that is not a loop; the APU follows sync(). */
  function setLoop(name,on,{gain=1,fade=.6,rate=1}={}){
    if(!isLoop(name))return false;
    const w=wanted.get(name);
    if(w&&w.on===!!on&&w.gain===gain&&w.rate===rate){w.fade=fade;return true;}
    wanted.set(name,{on:!!on,gain,fade,rate});applyLoop(name);return true;
  }

  // ---- APU: one loop whose pitch and level follow the simulated speed ----
  const APU_POINTS=48;
  const apuNow=()=>apuLater(apu.unit,ctx.currentTime-apu.at);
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
    if(!sample){load("apu");return;}
    const n=heard.apuN,unit=heard.unit;
    // sync() repeats while the speed changes; a schedule that is already right is left alone.
    if(apu?.mode===mode&&Math.abs(apuNow()-n)<.08)return;
    if(apu?.mode==="stop")dropApu(); // that voice already has a stop time
    const fresh=!apu;
    if(fresh)apu=Object.assign(startVoice(sample,apuPlace),{unit,mode,at:ctx.currentTime});
    // Present values come from the schedule itself: AudioParam.value ignores automation in some browsers.
    const t=ctx.currentTime,present=apuNow(),{source:{playbackRate:rate},gain:{gain:level}}=apu;
    Object.assign(apu,{unit,mode,at:t});
    rate.cancelScheduledValues(0);rate.setValueAtTime(apuRate(present),t);
    level.cancelScheduledValues(0);level.setValueAtTime(fresh?0:apuLevel(present),t);
    // Closer together at the beginning, where a run-down is steep.
    const seconds=mode==="run"?.4:Math.max(.05,apuSpeedSettles(unit)),steps=mode==="run"?1:APU_POINTS;
    for(let i=1;i<=steps;i++){
      const after=seconds*(i/steps)**1.5,at=t+after,step=mode==="run"?1:apuLater(unit,after);
      rate.linearRampToValueAtTime(apuRate(step),at);level.linearRampToValueAtTime(apuLevel(step),at);
    }
    if(mode==="stop")apu.source.stop(t+seconds+.05);
  }

  // ---- one-shots ----
  /**
   * Plays a one-shot now. A sound that is not decoded yet is dropped, never played late.
   * to: the audio node it goes to instead of the volume control of the cockpit; the owner of the node looks after volume and end.
   */
  function play(name,{gain=1,rate=1,pan=0,to=null}={}){
    const spec=SAMPLES[name];
    if(!spec||spec.loopEnd||!running()||(!to&&!audible("cockpit")))return false;
    const sample=loaded.get(name);
    if(!sample){load(name);return false;}
    const t=ctx.currentTime;
    if(t-(lastPlayed.get(name)??-1)<.03)return false;
    lastPlayed.set(name,t);
    const source=ctx.createBufferSource(),level=ctx.createGain();
    source.buffer=sample.buffer;source.playbackRate.value=rate;level.gain.value=gain*spec.gain*(place?OUTSIDE_CLICKS:1);
    source.connect(level);
    let panner=null;
    if(pan&&ctx.createStereoPanner){
      panner=ctx.createStereoPanner();panner.pan.value=Math.min(1,Math.max(-1,pan));
      level.connect(panner);panner.connect(to||buses.cockpit);
    }else level.connect(to||buses.cockpit);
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
    applyLoops(state);
    if(heard.master)load("apu"); // ahead of the START press
    applyApu();
  }
  /** Levels of all aircraft loops from the state and the place of the listener. `crossing`: the place has just changed. */
  function applyLoops(state,crossing=false){
    for(const name of Object.keys(LOOPS)){
      const {hear,place:loudness,fade}=LOOPS[name],{level,rate}=hear(state),gain=level*loudness[place];
      setLoop(name,gain>0,{gain:gain||1,rate,fade:crossing?CROSS_FADE:!fade?FOLLOW:fade[gain>0?0:1]});
    }
  }
  /** "inside" the cockpit or "outside" on the apron: the same machines sound different there. */
  function setPlace(name){
    if(placeNumber(name)===place)return;
    place=placeNumber(name);
    if(lastState)applyLoops(lastState,true);
    applyAmbience(CROSS_FADE);
    apuPlace?.gain.setTargetAtTime(APU_PLACE[place],ctx.currentTime,CROSS_FADE/3);
  }
  // Weather and local time select the synthesised outside noise.
  function applyAmbience(fade){
    if(!ctx||disposed)return;
    const levels=ambientLevels(weather,hours,place);
    for(const name of Object.keys(levels))setLoop(name,levels[name]>0,{gain:levels[name]||1,fade});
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
    await clicks;if(disposed)return;
    // The rest is small; fetch it early so power-up is heard at once.
    for(const name of EARLY)await load(name);
  }
  /** Call from a user gesture. Resolves true once the context runs; samples follow, see `ready`. */
  function unlock(){
    if(disposed)return Promise.resolve(false);
    if(unlocking)return unlocking;
    if(ctx)return running()?Promise.resolve(true):resume();
    const Context=env.AudioContext||env.webkitAudioContext;
    if(!Context)return Promise.resolve(false);
    try{ctx=new Context({latencyHint:"interactive"});}
    catch(error){ctx=null;fail("context",error);return Promise.resolve(false);}
    for(const bus of BUSES){buses[bus]=ctx.createGain();buses[bus].gain.value=gainFor(bus);}
    buses.master.connect(ctx.destination);
    for(const bus of BUSES)if(bus!=="master")buses[bus].connect(buses.master);
    apuPlace=ctx.createGain();apuPlace.gain.value=APU_PLACE[place];apuPlace.connect(buses.cockpit);
    ctx.addEventListener?.("statechange",onStateChange);
    doc?.addEventListener("visibilitychange",onVisibility);
    arm();
    begin().catch(error=>fail("context",error));
    const limit=new Promise(done=>setTimeout(()=>done(running()),1500));
    unlocking=Promise.race([resume(),limit]).then(ok=>{if(ok)disarm();unlocking=null;return ok;});
    return unlocking;
  }
  function dispose(){
    if(disposed)return;disposed=true;
    abort.abort();disarm();doc?.removeEventListener("visibilitychange",onVisibility);
    if(ctx){
      ctx.removeEventListener?.("statechange",onStateChange);
      for(const v of [...playing.values(),apu])try{v?.source.stop();}catch{/* already stopped */}
      if(ctx.state!=="closed")Promise.resolve(ctx.close()).catch(()=>{});
    }
    playing.clear();wanted.clear();loaded.clear();cache.clear();failures.clear();noiseCache.buffer=null;apu=null;
  }
  return {
    get ctx(){return ctx;},get ready(){return ESSENTIAL.every(name=>loaded.has(name));},get muted(){return muted;},get failures(){return failures;},
    unlock,retry,setVolume,setMuted,bus:name=>buses[name]||null,
    play,press,setLoop,setWeather,setTime,setPlace,sync,dispose
  };
}
