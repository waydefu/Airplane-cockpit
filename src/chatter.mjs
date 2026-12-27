// SPDX-License-Identifier: GPL-2.0-only
// Real radio exchanges and crew announcements that come by themselves now and then: choices, the card about the last
// piece, and the hand-over to the speech player. The rules are in chatter-logic.mjs, the pieces in chatter-scripts.mjs.
import {MODES,aircraftFacts,createChooser,endedBy,reasonText,statusText} from "./chatter-logic.mjs";
import {LISTEN_ZH,MANIFEST_FILE,PIECES,ROLES,SOUND,heading,weakness} from "./chatter-scripts.mjs";
import {between} from "./speech-logic.mjs";
import {markChoice} from "./ui.mjs";

const HEARD="a320-chatter-v1";
const CHIME_SECONDS=[2.7,3.1]; // two tones, then a breath before speaking
const element=(tag,text="",className="")=>{const el=document.createElement(tag);el.textContent=text;if(className)el.className=className;return el;};
function readHeard(){try{const list=JSON.parse(localStorage.getItem(HEARD));return Array.isArray(list)?list:[];}catch{return [];}}
function writeHeard(ids){try{localStorage.setItem(HEARD,JSON.stringify(ids));}catch{/* private mode: remembered for this visit */}}

/** The filter between a voice and the volume control; nothing for the radio, whose sound is in the files. */
export function connect({ctx,bus},line){
  const way=SOUND[ROLES[line.role].sound];
  if(!way)return null;
  const filter=ctx.createBiquadFilter(),level=ctx.createGain();
  filter.type=way.type;filter.frequency.value=way.frequency;level.gain.value=way.gain;
  filter.connect(level);level.connect(bus);
  return {input:filter,release(){filter.disconnect();level.disconnect();}};
}

/** The chime before an announcement, at the volume of the announcement. Returns the seconds until somebody speaks. */
export function chime(audio,ends,random){
  const bus=audio?.bus("chatter");
  if(!bus)return .3;
  const way=audio.ctx.createGain();way.connect(bus);ends(()=>way.disconnect());
  return audio.play("call",{to:way})?between(CHIME_SECONDS,random):.3;
}

/**
 * holder: empty element for the choices. settings.chatter is one of MODES; save() keeps it. player: of createAtc().
 * getAudio(): what createAudio() returned, or null. getFacts(): {state,inside,bare,loading,guideStep}; bare: the interface is hidden. notify(text): short message.
 */
export function createChatter({holder,settings,save,player,getAudio,getFacts,notify,random=Math.random,
  baseUrl=new URL("../public/audio/chatter/",import.meta.url).href}){
  const chooser=createChooser({pieces:PIECES,heard:readHeard(),random});
  let current=null,asked=false,last=null;

  // ---- choices ----
  const choices=element("div","","choices"),now=element("button","","quiet"),status=element("p","","hint"),card=element("details","","source");
  choices.setAttribute("role","group");choices.setAttribute("aria-label","隨機對話與機組廣播");
  for(const [id,label] of Object.entries(MODES)){
    const button=element("button",label);button.type="button";button.dataset.chatter=id;
    button.addEventListener("click",()=>{settings.chatter=id;save();markChoice("chatter",id);refresh();});
    choices.append(button);
  }
  now.type="button";now.id="chatterNow";status.id="chatterStatus";card.id="chatterCard";card.hidden=true;
  // A piece may have ended since the last tick: then this is a wish for the next one.
  now.addEventListener("click",()=>{if(current&&player.playing===current.id){player.stop();return;}ask();});
  const row=element("div","","chatter-now");row.append(status,now);
  holder.replaceChildren(choices,row,card);
  markChoice("chatter",settings.chatter);

  function facts(){
    const {state,...page}=getFacts(),audio=getAudio();
    const f={...page,...aircraftFacts(state),mode:settings.chatter,visible:!document.hidden,playing:!!player.playing,saveData:!!navigator.connection?.saveData,
      audio:audio?.ctx?.state==="running"&&!audio.muted&&settings.volume.master>0&&settings.volume.chatter>0};
    return {...f,again:chooser.again(f)};
  }

  // ---- playing ----
  function begin(piece,byUser){
    player.play(piece,{baseUrl,manifestFile:MANIFEST_FILE,bus:"chatter",roles:ROLES,connect,
      heading:heading(piece),weakness:line=>weakness(piece,line),intro:piece.kind==="cabin"?ends=>facts().audio?chime(getAudio(),ends,random):.3:null});
    current=last=piece;asked=byUser;writeHeard(chooser.heard);fillCard();refresh();
  }
  function ask(){
    const f=facts(),why=endedBy(f,true);
    if(why){notify(reasonText(why));return;}
    begin(chooser.now(f),true);
  }

  // ---- what the user sees ----
  function paragraph(head,text){
    const p=element("p");if(head)p.append(element("b",head));p.append(text);return p;
  }
  function links(piece){
    const p=paragraph("來源：","");
    Object.values(piece.sources).forEach(([name,href],i)=>{
      const a=element("a",name);a.href=href;a.target="_blank";a.rel="noopener noreferrer";
      p.append(i?"、":"",a);
    });
    return p;
  }
  function fillCard(){
    const {title,label,kind,date,place,description,note,cuts,weak,sources}=last,radio=kind==="radio";
    const parts=[element("summary","剛才播放："+title),paragraph(label+"・合成語音",radio?"。"+date+"，"+place+"。":"。"),paragraph("",description),paragraph("",note)];
    if(cuts)parts.push(paragraph("刪節：",cuts));
    if(weak)parts.push(paragraph("證據較弱：",weak));
    if(sources)parts.push(links(last));
    if(radio)parts.push(paragraph("",LISTEN_ZH));
    card.replaceChildren(...parts);card.hidden=false;
  }
  const put=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  function refresh(f=facts()){
    if(player.playing!==current?.id)current=null;
    put(status,current?"播放中，可隨時停止。":statusText(f));put(now,current?"停止":"現在來一段");
  }
  // A phone freezes a hidden page at once, so no tick would tell the chooser that the time from here on does not count.
  document.addEventListener("visibilitychange",()=>{if(document.hidden)chooser.tick(0,{visible:false});});
  return {
    /** Call it several times a second with the seconds since the last call. */
    tick(seconds){
      const f=facts();
      if(current&&player.playing===current.id){if(endedBy(f,asked))player.stop();}
      else{const piece=chooser.tick(seconds,f);if(piece){begin(piece,false);return;}}
      refresh(f);
    },
    refresh
  };
}
