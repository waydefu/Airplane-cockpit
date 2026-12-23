// SPDX-License-Identifier: GPL-2.0-only
// Plays the sounds of the aircraft: GPL-2.0 FlightGear recordings (public/audio/a320/sources.json) and synthesised
// beds. The tables and rules are in audio-samples.mjs, the mix in audio-mixer.mjs. Nothing is created or downloaded before
// unlock(), and nothing here runs per frame: fades and spool-ups are scheduled on the audio thread when the state changes.
import {CLICKS,LOOPS,SAMPLES,ambientLevels,apuLater,apuLevel,apuRate,apuSpeedSettles,audioEvents,clamp01,clickFor,placeNumber,readAudioState} from "./audio-samples.mjs";
import {createPreparer} from "./audio-prepare.mjs";
import {BUSES,createMixer} from "./audio-mixer.mjs";
import {FIRST_EAR,openness} from "./mix-logic.mjs";

const used=new Set(Object.values(LOOPS).map(loop=>loop.sample));
// Everything that answers a press, first of all. "slide" is the one of them that is not a recording.
const ESSENTIAL=[...Object.keys(SAMPLES).filter(n=>!SAMPLES[n].loopEnd&&!SAMPLES[n].strokes),"slide"];
// So that a start is heard at once. What is heard only outside comes last.
const EARLY=["avionics","apu","airflow","aircond","shaft","startAir","engineInside","fan","burner","starter","engineOutside"].filter(n=>n==="apu"||used.has(n));
const FOLLOW=.3; // seconds: the state arrives every quarter of a second, each step fades into the next
const CLICKS_FIRST=1000; // milliseconds that the loops wait for the clicks at most: one stalled file must not silence every machine
const CROSS_FADE=.5; // seconds between inside and outside
const OUTSIDE_CLICKS=.6;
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
  const doc=env.document,volumes={master:1,cockpit:1,ambient:1,atc:1,chatter:1};
  const cache=new Map(),loaded=new Map(),failures=new Map(),wanted=new Map(),playing=new Map(),lastPlayed=new Map();
  const abort=new AbortController();
  let ctx=null,mixer=null,muted=false,disposed=false,armed=false,unlocking=null;
  let heard=null,next={},lastState=null,apu=null,speed=1,weather="clear",hours=12,place=0,ear=FIRST_EAR,presses=0;
  const preparer=createPreparer({getContext:()=>ctx,Offline:env.OfflineAudioContext||env.webkitOfflineAudioContext,isOver:()=>disposed,
    fetchFile:(file,cache)=>fetchBytes(new URL("a320/"+file,base).href,{signal:abort.signal,cache})});

  const gainFor=bus=>bus==="master"&&muted?0:volumes[bus];
  const audible=bus=>!muted&&volumes.master>0&&volumes[bus]>0;
  const running=()=>!!ctx&&ctx.state==="running";
  const busOf=name=>LOOPS[name].bus||"cockpit";

  // ---- buffers ----
  function fail(name,error){if(disposed)return;failures.set(name,error);onFailures();}
  // Resolves to {buffer,loopStart,loopEnd}, or null if it cannot be had. After a failure the next use retries, at most every 5 s.
  // Loops that are wanted by then start by themselves, whoever asked for the recording.
  function load(name){
    if(!ctx||disposed)return Promise.resolve(null);
    let p=cache.get(name);
    if(!p){
      p=preparer.prepare(name)
        .then(sample=>{if(disposed)return null;loaded.set(name,sample);if(failures.delete(name))onFailures();startWaiting(name);return sample;})
        .catch(error=>{setTimeout(()=>{if(cache.get(name)===p)cache.delete(name);},5000).unref?.();fail(name,error);return null;});
      cache.set(name,p);
    }
    return p;
  }
  function startWaiting(key){
    for(const name of wanted.keys())if(LOOPS[name].sample===key)applyLoop(name);
    if(key==="apu")applyApu();
  }
  function retry(){
    const names=[...failures.keys()];if(names.length){failures.clear();onFailures();}
    for(const name of names)cache.delete(name);
    return Promise.all(names.map(name=>name==="context"?unlock():load(name)));
  }

  // ---- loops ----
  // A voice remembers its last ramp so its present level is known without cancelAndHoldAtTime.
  const levelNow=(v,t)=>t>=v.t1?v.to:v.from+(v.to-v.from)*Math.max(0,(t-v.t0)/(v.t1-v.t0));
  function ramp(v,to,seconds){
    const t=ctx.currentTime,from=levelNow(v,t);
    v.from=from;v.to=to;v.t0=t;v.t1=t+Math.max(.01,seconds);
    const g=v.gain.gain;g.cancelScheduledValues(0);g.setValueAtTime(from,t);g.linearRampToValueAtTime(to,v.t1);
  }
  /** fromStart: begins with what stands before the loop, else anywhere in it. */
  function startVoice(sample,out,fromStart=false){
    const source=ctx.createBufferSource(),gain=ctx.createGain(),{buffer,loopStart,loopEnd}=sample;
    source.buffer=buffer;source.loop=true;source.loopStart=loopStart;source.loopEnd=loopEnd;
    gain.gain.value=0;source.connect(gain);gain.connect(out);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(0,fromStart?0:loopStart+Math.random()*(loopEnd-loopStart));
    return {source,gain,from:0,to:0,t0:0,t1:0,rate:0};
  }
  function applyLoop(name){
    const want=wanted.get(name),on=!!want?.on&&audible(busOf(name)),voice=playing.get(name),row=LOOPS[name];
    if(!ctx)return;
    if(!on){
      if(!voice)return;
      const fade=want?.fade??.4;
      if(row.runUp)glide(voice,voice.rate*row.runUp[0],fade);
      playing.delete(name);ramp(voice,0,fade);voice.source.stop(ctx.currentTime+fade+.05);
      return;
    }
    const sample=loaded.get(row.sample);
    if(!sample){load(row.sample);return;}
    const level=want.gain*row.gain;
    const loop=voice||startVoice(sample,mixer.out(row.from,busOf(name),row.alert),row.fromStart);
    if(!voice){playing.set(name,loop);if(row.runUp)loop.rate=want.rate*row.runUp[0];}
    if(!voice||voice.to!==level)ramp(loop,level,want.fade);
    if(loop.rate!==want.rate)glide(loop,want.rate,voice?FOLLOW:row.runUp?.[1]);
  }
  /** Changes the pitch; a new voice without a run-up starts with the right one. */
  function glide(voice,rate,seconds=FOLLOW){
    const param=voice.source.playbackRate,t=ctx.currentTime;
    param.cancelScheduledValues(0);param.setValueAtTime(voice.rate||rate,t);
    if(voice.rate)param.linearRampToValueAtTime(rate,t+seconds);
    voice.rate=rate;
  }
  /** Turns a looping sound on or off. Returns false for a name that is not a loop; the APU follows sync(). */
  function setLoop(name,on,{gain=1,fade=.6,rate=1}={}){
    if(!(name in LOOPS))return false;
    const w=wanted.get(name);
    if(w&&w.on===!!on&&w.gain===gain&&w.rate===rate){w.fade=fade;return true;}
    wanted.set(name,{on:!!on,gain,fade,rate});applyLoop(name);return true;
  }

  // ---- APU: one loop whose pitch and level follow the simulated speed ----
  const APU_POINTS=48;
  const apuNow=()=>apuLater(apu.unit,(ctx.currentTime-apu.at)*apu.speed);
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
    if(apu?.mode===mode&&apu.speed===speed&&Math.abs(apuNow()-n)<.08)return;
    if(apu?.mode==="stop")dropApu(); // that voice already has a stop time
    const fresh=!apu;
    if(fresh)apu=Object.assign(startVoice(sample,mixer.out("apu","cockpit")),{unit,mode,speed,at:ctx.currentTime});
    // Present values come from the schedule itself: AudioParam.value ignores automation in some browsers.
    const t=ctx.currentTime,present=apuNow(),{source:{playbackRate:rate},gain:{gain:level}}=apu;
    Object.assign(apu,{unit,mode,speed,at:t});
    rate.cancelScheduledValues(0);rate.setValueAtTime(apuRate(present),t);
    level.cancelScheduledValues(0);level.setValueAtTime(fresh?0:apuLevel(present),t);
    // Closer together at the beginning, where a run-down is steep.
    const seconds=mode==="run"?.4:Math.max(.05,apuSpeedSettles(unit)/speed),steps=mode==="run"?1:APU_POINTS;
    for(let i=1;i<=steps;i++){
      const after=seconds*(i/steps)**1.5,at=t+after,step=mode==="run"?1:apuLater(unit,after*speed);
      rate.linearRampToValueAtTime(apuRate(step),at);level.linearRampToValueAtTime(apuLevel(step),at);
    }
    if(mode==="stop")apu.source.stop(t+seconds+.05);
  }

  // ---- one-shots ----
  /**
   * Plays one of CLICKS now. What is not decoded yet is dropped, never played late.
   * to: the audio node it goes to instead of the volume control of the cockpit; the owner of the node looks after volume and end.
   */
  function play(kind,{gain=1,rate=1,to=null}={}){
    const make=CLICKS[kind];
    if(!make||!running()||(!to&&!audible("cockpit")))return false;
    const t=ctx.currentTime,here=list=>loaded.has(list[0][0]);let parts=make(Math.random,presses);
    for(const [name] of parts)if(!loaded.has(name))load(name);
    if(!here(parts))parts=[0,1].map(n=>make(()=>.5,n)).find(here); // of two that take turns, the one that has arrived
    if(!parts||t-(lastPlayed.get(kind)??-1)<.03)return false;
    lastPlayed.set(kind,t);presses++;
    for(const [name,level,speed,delay] of parts)if(loaded.has(name)){
      const source=ctx.createBufferSource(),volume=ctx.createGain();
      source.buffer=loaded.get(name).buffer;source.playbackRate.value=rate*speed;volume.gain.value=gain*level*(place?OUTSIDE_CLICKS:1);
      source.connect(volume);volume.connect(to||mixer.buses.cockpit);
      source.onended=()=>{source.disconnect();volume.disconnect();};
      source.start(delay?t+delay:0);
    }
    return true;
  }
  /** What a control sounds like when it is pressed or moved on by one step. */
  function press(id){return play(clickFor(id));}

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
  /** How many times faster than real the aircraft's time runs, to be told before sync(): the APU runs up and down with it. */
  function setSpeed(factor){speed=factor;}
  /** Levels of all aircraft loops from the state and the place of the listener. `crossing`: the place has just changed. */
  function applyLoops(state,crossing=false){
    const open=openness(state);
    mixer?.listen(place?ear:null,open,crossing?CROSS_FADE:FOLLOW*3);
    for(const [name,{hear,place:loudness,leak,fade}] of Object.entries(LOOPS)){
      if(!hear)continue; // follows the weather
      const {level,rate}=hear(state),gain=level*(leak&&!place?open:loudness[place]);
      setLoop(name,gain>0,{gain:gain||1,rate,fade:crossing?CROSS_FADE:!fade?FOLLOW:fade[gain>0?0:1]});
    }
  }
  /** "inside" the cockpit or "outside" on the apron. at: see setEar(). */
  function setPlace(name,at){
    if(at)ear=at;
    if(placeNumber(name)===place)return;
    place=placeNumber(name);
    if(lastState)applyLoops(lastState,true);
    applyAmbience(CROSS_FADE);
  }
  /** Where the listener stands outside and what he looks at, [x, y, z, x, y, z] in metres of the aircraft. Call it as often as the camera moves. */
  function setEar(at){
    if(!at||!place)return;
    ear=at;if(lastState)mixer?.listen(ear,openness(lastState),FOLLOW*2);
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
    for(const bus of BUSES)mixer.setVolume(bus);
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
    const clicks=Promise.race([Promise.all(ESSENTIAL.map(load)),new Promise(next=>setTimeout(next,CLICKS_FIRST))]);preparer.waitFor(clicks);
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
    mixer=createMixer(ctx,gainFor);mixer.listen(place?ear:null,openness(lastState),0);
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
    playing.clear();wanted.clear();loaded.clear();cache.clear();failures.clear();preparer.dispose();apu=null;
  }
  return {
    get ctx(){return ctx;},get ready(){return ESSENTIAL.every(name=>loaded.has(name));},get muted(){return muted;},get failures(){return failures;},
    /** Name to {ms, longest, bytes} of every sound that has been prepared, see audio-prepare.mjs. */
    get costs(){return preparer.costs;},
    /** What has been asked for and is not ready yet. */
    get pending(){return [...cache.keys()].filter(name=>!loaded.has(name)&&!failures.has(name));},
    unlock,retry,setVolume,setMuted,bus:name=>mixer?.buses[name]||null,
    /** Somebody speaks on this bus for so many seconds from now, 0: no longer. Loops step back meanwhile; presses, chimes and warnings do not. */
    speech(seconds,bus="atc"){if(!seconds||audible(bus))mixer?.speech(seconds);},
    play,press,setLoop,setWeather,setTime,setPlace,setEar,setSpeed,sync,dispose
  };
}
