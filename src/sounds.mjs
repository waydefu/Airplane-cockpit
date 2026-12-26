// SPDX-License-Identifier: GPL-2.0-only
// Starts everything that is heard: the sounds of the aircraft, the radio demo, the tower on the way and the random exchanges. Each arrives by
// itself after the page, may fail by itself and can be tried again. What is played when is decided in the modules that
// are fetched here.
import {initialState} from "./sim.mjs";
import {downloads,DownloadError,PRIORITY} from "./download.mjs";
import {importCode} from "./code.mjs";
import {qs,toast,saveSettings} from "./ui.mjs";

/**
 * getPlace(): "inside" or "outside". getFacts(): see chatter.mjs. isFresh(): what the browser kept of the program is no
 * use. load: like importCode(), for the tests. progress: see progress-logic.mjs, and subtitle.mjs for subtitle.
 */
export function createSounds({settings,progress,subtitle,getState,getPlace,getFacts,isFresh,load=importCode}){
  let audio=null,atc=null,chatter=null,tower=null,soundBusy=false,soundTrouble=null,chatterBusy=false;
  /** Sound and the radio demo. The retry button calls it again for what could not be fetched. */
  async function start(){
    if(soundBusy)return;soundBusy=true;soundTrouble=null;
    if(progress.get("sound"))progress.start("sound");
    let note="";
    if(audio)await audio.retry();
    else try{
      const {createAudio}=await load("sound",{fresh:isFresh()});
      audio=createAudio({baseUrl:new URL("./public/audio/",document.baseURI).href,
        fetchBytes:(url,options)=>downloads.fetchBytes(url,{...options,priority:PRIORITY.scenery}),onFailures:()=>tellSound()});
      for(const [bus,volume] of Object.entries(settings.volume))audio.setVolume(bus,volume);
      await audio.unlock();
      audio.setWeather?.(settings.weather);audio.setTime?.(settings.time);audio.setPlace(getPlace());audio.sync(getState(),initialState());
    }catch(error){
      audio=null;console.warn("音效無法使用",error);
      if(error instanceof DownloadError)soundTrouble=error;
      else{note="無法啟動（"+error.message+"）";toast("這個瀏覽器無法播放聲音，其他功能不受影響。");}
    }
    // Subtitles work without sound, so the radio demo does not depend on the step above; sound may also arrive later.
    if(!atc)try{
      const {createAtc,createTower}=await load("radio",{fresh:isFresh()});
      atc=createAtc({audio:{get ctx(){return audio?.ctx;},bus:name=>audio.bus(name),unlock:()=>audio?.unlock(),speech:(...line)=>audio?.speech(...line)},
        fetch:async(url,{signal})=>new Response(await downloads.fetchBytes(url,{signal,priority:PRIORITY.asked})),
        onSubtitle:subtitle.show,onWaiting:subtitle.wait,onEnd:()=>{subtitle.hide();listRadio();}});
      tower=createTower({player:atc.player});listRadio();
    }catch(error){
      soundTrouble||=error;console.warn("塔台示範無法使用",error);
      qs("atcList").textContent="塔台示範沒有載入成功，可按畫面上方的「重試」。";
    }
    soundBusy=false;tellSound(note);
  }
  /** A missing program part counts first, then the recordings that did not come. */
  function tellSound(note=""){
    if(soundBusy)return;
    const failed=[...audio?.failures.values()||[]],error=soundTrouble||failed[0]&&new Error(failed.length+" 個聲音沒有載入成功。"+failed[0].message);
    if(error)progress.fail("sound",error,start);else progress.done("sound",note||progress.get("sound")?.note);
  }
  /** Random radio exchanges and announcements: last of all, once the cockpit and everything else has arrived. */
  async function startChatter(){
    if(chatter||chatterBusy)return;chatterBusy=true;
    try{
      const {createChatter}=await load("chatter",{fresh:isFresh()});
      chatter=createChatter({holder:qs("chatterPanel"),settings,save:()=>saveSettings(settings),player:atc.player,getAudio:()=>audio,notify:toast,
        getFacts});
      progress.done("chatter");chatterBusy=false;
    }catch(error){console.warn("隨機對話無法使用",error);progress.fail("chatter",error,()=>{chatterBusy=false;void startChatter();});}
  }
  // Weather-bound broadcasts are only offered when they agree with the view outside.
  function listRadio(playing=atc?.playing){
    if(!atc)return;
    const list=qs("atcList");list.textContent="";
    for(const scenario of atc.scenarios){
      if(scenario.weather&&scenario.weather!==settings.weather&&playing!==scenario.id)continue;
      const button=document.createElement("button"),words=document.createElement("span"),note=document.createElement("em"),tail=document.createElement("small"),active=playing===scenario.id;
      button.type="button";words.textContent=scenario.title;note.textContent=scenario.description;words.append(note);
      tail.textContent=active?"停止":"播放";button.append(words,tail);button.classList.toggle("is-playing",active);
      button.addEventListener("click",()=>{
        if(active)atc.stop();
        else{atc.start(scenario.id);listRadio(scenario.id);}
      });
      list.append(button);
    }
  }
  return {
    start,
    /** The sounds of the aircraft, see audio.mjs; null until they are there, or without them. */
    get audio(){return audio;},
    stopSpeech(){atc?.stop();},
    /** Somebody speaks, or an answer is awaited. Voices always take real time. */
    get speaking(){return !!atc?.playing;},
    /** Time has passed on the page, `speed` times as fast as real. */
    passed(state,speed){audio?.setSpeed?.(speed);audio?.sync(state);},
    /** Something that was waited for is done. */
    announce(){audio?.announce?.();},
    setWeather(id){audio?.setWeather?.(id);listRadio();},
    /** Some real seconds have passed. isQuiet: the cockpit and everything else has arrived. inHurry: time runs fast, so nobody begins to speak by himself. */
    tick(seconds,isQuiet,inHurry=false){
      tower?.tick(getState(),inHurry,document.hidden,seconds);
      if(chatter){if(!inHurry||atc.playing)chatter.tick(seconds);}
      else if(atc&&!chatterBusy&&isQuiet)void startChatter();
    }
  };
}
