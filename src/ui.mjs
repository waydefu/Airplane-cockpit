// SPDX-License-Identifier: GPL-2.0-only
// Interface shell: dock and sheet, tabs, toasts, stored settings, press-and-hold steppers.
import {levelFrom} from "./haptics-logic.mjs";
export const qs=id=>document.getElementById(id);
const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
const KEY="a320-settings-v1";
export const DEFAULTS=Object.freeze({
  tier:"auto",fps:false,marksSeen:false,haptic:"middle",lookGrab:false,coach:true,coachFolded:false,time:17.5,weather:"clear",chatter:"all",toolsRest:true,placeStays:true,
  volume:Object.freeze({master:.8,cockpit:.9,ambient:.6,atc:.9,chatter:.6})
});
const clamp=(v,lo,hi,fallback)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback;
// Stored values are untrusted: anything out of range falls back to the default.
export function sanitize(raw){
  const r=raw&&typeof raw==="object"?raw:{},v=r.volume&&typeof r.volume==="object"?r.volume:{};
  return {
    tier:["auto","low","medium","high"].includes(r.tier)?r.tier:DEFAULTS.tier,
    fps:typeof r.fps==="boolean"?r.fps:DEFAULTS.fps,
    marksSeen:typeof r.marksSeen==="boolean"?r.marksSeen:DEFAULTS.marksSeen,
    haptic:levelFrom(r.haptic,DEFAULTS.haptic),
    lookGrab:typeof r.lookGrab==="boolean"?r.lookGrab:DEFAULTS.lookGrab,
    coach:typeof r.coach==="boolean"?r.coach:DEFAULTS.coach,
    coachFolded:typeof r.coachFolded==="boolean"?r.coachFolded:DEFAULTS.coachFolded,
    time:clamp(r.time,0,23.99,DEFAULTS.time),
    weather:["clear","few","scattered","broken","cloudy","rain","fog"].includes(r.weather)?r.weather:DEFAULTS.weather,
    chatter:["all","radio","cabin","off"].includes(r.chatter)?r.chatter:DEFAULTS.chatter,
    awake:r.awake!==false,toolsRest:r.toolsRest!==false,placeStays:r.placeStays!==false,
    volume:Object.fromEntries(Object.entries(DEFAULTS.volume).map(([k,d])=>[k,clamp(v[k],0,1,d)]))
  };
}
export function loadSettings(){
  try{return sanitize(JSON.parse(localStorage.getItem(KEY)));}catch{return sanitize(null);}
}
export function saveSettings(settings){
  try{localStorage.setItem(KEY,JSON.stringify(settings));}catch{/* private mode: settings last for this visit */}
}
// What a deliberate reload of the page hands over to the next one. Read once.
const KEPT="a320-reload-v1";
export function keepForReload(value){
  try{sessionStorage.setItem(KEPT,JSON.stringify(value));}catch{/* the page then starts from the beginning */}
}
export function takeKept(){
  try{const value=JSON.parse(sessionStorage.getItem(KEPT));sessionStorage.removeItem(KEPT);return value;}catch{return null;}
}
/** The guide or the bar of the departure has a button that is due: then nothing else may look like the main one. deck: the element around the picture. */
export const isMainButtonShown=deck=>[...deck.querySelectorAll("#coachGo,#departBar .solid")].some(button=>button.offsetHeight);
let toastTimer=0;
export function toast(message){
  const el=qs("targetInfo");
  el.textContent=message;el.classList.add("is-on");
  qs("coachSaid").classList.toggle("is-list",message.includes(" · ")); // several things that have happened by themselves: one line has to do
  qs("coachSaid").textContent=message; // shown in the strip of the guide instead, if that is open (styles.css)
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("is-on"),3200);
}
const TITLES={views:"視角",systems:"系統",ground:"地勤",scene:"場景",radio:"塔台",settings:"設定",more:"更多"};
const BEHIND_MORE=["more","scene","settings"]; // on a phone, see public/phone.css
/**
 * The panel. A page may consist of tabs ([data-tab], "系統") or of parts ([data-part]) that the switch in its head chooses
 * between. Every page comes back as it was left: with its tab or part, and scrolled to the same place.
 * isWhole(): the tools beside the picture come and go (tools-rest.mjs), so without a panel its middle is that of the page.
 */
export function createSheet({onChange,isWhole=()=>false}){
  const sheet=qs("sidePanel"),deck=qs("simulator"),scrolled=new Map(),leafAt=new Map(),chosen={}; // chosen: the part of each page
  let current=null,tab=null,height=0;
  const partsOf=name=>all(`[data-page="${name}"] [data-part]`,sheet);
  const place=()=>current+"/"+(current==="systems"?tab:chosen[current]||"");
  const leave=()=>{
    if(current===null)return;
    scrolled.set(place(),sheet.scrollTop);
    if(current==="systems"&&!qs("leafNext").hidden)leafAt.set(tab,Number(qs("leafNext").dataset.at));
  };
  function arrive(){
    sheet.scrollTop=scrolled.get(place())||0;
    const holder=current==="systems"&&leaves();
    if(holder)holder.scrollLeft=(leafAt.get(tab)||0)*leafWidth(holder);
    tellLeaf();tellMore();
  }
  function open(name){
    const wasClosed=current===null;
    leave();
    current=name;sheet.dataset.open=name;sheet.hidden=false;
    qs("sheetTitle").textContent=TITLES[name];
    all(".page",sheet).forEach(p=>{p.hidden=p.dataset.page!==name;});
    qs("placeSwitch").hidden=name!=="views";
    showParts();
    if(wasClosed){sheet.classList.remove("is-opening");void sheet.offsetWidth;sheet.classList.add("is-opening");}
    arrive();sync();
  }
  function close(){
    if(current===null)return;
    const opener=all(`.dock [data-sheet="${current}"],#moreButton`).find(b=>b.offsetHeight),hadFocus=sheet.contains(document.activeElement);
    leave();
    current=null;sheet.hidden=true;sync();
    if(hadFocus)opener?.focus();
  }
  function sync(){
    deck.classList.toggle("sheet-open",current!==null);
    all("[data-sheet]").forEach(b=>b.setAttribute("aria-expanded",String(b.dataset.sheet===current||b.dataset.sheet==="more"&&BEHIND_MORE.includes(current))));
    measure();onChange?.(current,insets());
  }
  /** What stands above the panel follows its height, which depends on the page. */
  function measure(){height=current===null?0:sheet.offsetHeight;deck.style.setProperty("--sheet-now",height+"px");}
  // Part of the canvas covered by the interface, so the 3D view can be recentred in what is left. Above an open panel
  // there is little left: then the strip of the guide counts too, and the status line, as a cover of the other side.
  function insets(){
    if(current===null&&isWhole())return {right:0,bottom:0};
    const box=deck.getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
    if(current===null)return side?{right:Math.round(box.right-dock.left),bottom:0}:{right:0,bottom:Math.round(box.bottom-dock.top)};
    const coach=qs("coach").offsetHeight,above=document.querySelector(".status").getBoundingClientRect().bottom-box.top;
    const strip=coach?coach+10:0;
    return side?{right:Math.round(box.right-sheet.offsetLeft),bottom:Math.round(strip&&strip-above)}
      :{right:0,bottom:Math.round(box.bottom-dock.top+height+strip-above)};
  }
  /** What the dock and the panel cover at the right and at the bottom, in CSS pixels. */
  function cover(){
    const box=deck.getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
    return side?{right:box.right-(current===null?dock.left:box.left+sheet.offsetLeft),bottom:0}:{right:0,bottom:box.bottom-dock.top+(current===null?0:height)};
  }
  all("[data-sheet]").forEach(b=>b.addEventListener("click",()=>b.dataset.sheet===current?close():open(b.dataset.sheet)));
  qs("sheetClose").addEventListener("click",close);

  // ---- parts of a page ----
  function showParts(){
    const parts=partsOf(current),choice=qs("partSwitch");
    choice.hidden=!parts.length;choice.textContent="";
    if(!parts.length)return;
    chosen[current]||=parts[0].dataset.part;
    for(const part of parts){
      const on=part.dataset.part===chosen[current],button=document.createElement("button");
      part.hidden=!on;button.type="button";button.dataset.showPart=part.dataset.part;button.textContent=part.dataset.title;
      button.classList.toggle("is-current",on);button.setAttribute("aria-pressed",String(on));
      button.addEventListener("click",()=>selectPart(part.dataset.part));
      choice.append(button);
    }
  }
  function selectPart(name){
    if(chosen[current]===name)return;
    const hadFocus=qs("partSwitch").contains(document.activeElement);
    leave();chosen[current]=name;showParts();arrive();sync();
    if(hadFocus)qs("partSwitch").querySelector(".is-current").focus({preventScroll:true});
  }

  // ---- tabs, and the leaves of a tab ----
  const tabs=all("[data-tab]");
  tabs.forEach((b,i)=>{
    b.addEventListener("click",()=>selectTab(b.dataset.tab));
    b.addEventListener("keydown",e=>{
      const step=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!step)return;
      const next=tabs[(i+step+tabs.length)%tabs.length];selectTab(next.dataset.tab);next.focus();
    });
  });
  function selectTab(name){
    if(current==="systems")leave();
    tab=name;
    tabs.forEach(b=>{const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
    all("[data-panel]").forEach(p=>{p.hidden=p.dataset.panel!==name;});
    if(current==="systems"){arrive();measure();onChange?.(current,insets());}
  }
  const leaves=()=>document.querySelector(`.leaves[data-panel="${tab}"]`);
  const leafWidth=holder=>holder.children[1]?holder.children[1].offsetLeft-holder.children[0].offsetLeft:0; // 0: they are not side by side
  function tellLeaf(){
    const holder=current==="systems"&&leaves(),button=qs("leafNext"),wide=holder?leafWidth(holder):0;
    button.hidden=!wide;
    if(!wide)return;
    const end=holder.scrollLeft+holder.clientWidth>=holder.scrollWidth-2,at=end?holder.children.length-1:Math.round(holder.scrollLeft/wide);
    button.textContent=at+1+"/"+holder.children.length+(end?" ‹":" ›");button.dataset.at=at;
  }
  function showLeaf(at){const holder=leaves();holder.scrollTo({left:at*leafWidth(holder),behavior:"smooth"});}
  qs("leafNext").addEventListener("click",()=>{const at=Number(qs("leafNext").dataset.at)+1;showLeaf(at<leaves().children.length?at:0);});
  all(".leaves").forEach(holder=>holder.addEventListener("scroll",tellLeaf,{passive:true}));

  // ---- is there more below? ----
  function tellMore(){qs("moreBelow").hidden=current===null||sheet.scrollHeight-sheet.clientHeight-sheet.scrollTop<12;}
  sheet.addEventListener("scroll",tellMore,{passive:true});
  // The page grows and shrinks with its texts, and the phone may be turned.
  const sizes=new ResizeObserver(()=>{
    if(current===null)return;
    tellMore();tellLeaf();
    if(sheet.offsetHeight!==height){measure();onChange?.(current,insets());}
  });
  for(const e of [sheet,...sheet.querySelectorAll(".page")])sizes.observe(e); // a sheet that is as high as it gets stays so while its page still grows
  addEventListener("resize",()=>{measure();onChange?.(current,insets());}); // on a turned phone the dock moves to another side

  selectTab(tabs[0].dataset.tab);
  return {
    open,close,insets,cover,selectTab,selectPart,
    /** Scrolls the open page until this element is in view. */
    bring(element){
      const leaf=element.closest(".leaves > *");
      if(leaf&&leafWidth(leaf.parentElement))leaf.parentElement.scrollLeft=[...leaf.parentElement.children].indexOf(leaf)*leafWidth(leaf.parentElement);
      const box=element.getBoundingClientRect(),view=sheet.getBoundingClientRect(),bar=sheet.querySelector(current==="systems"?".tabs-bar":".sheet-head");
      // Upright the tabs are below the plates, next to the thumb.
      const below=bar.offsetTop>element.closest(".page").offsetTop+bar.offsetHeight,top=view.top+(below?0:bar.offsetHeight),bottom=view.bottom-(below?bar.offsetHeight:0);
      if(box.top<top)sheet.scrollTop-=top-box.top+8;
      else if(box.bottom>bottom)sheet.scrollTop+=box.bottom-bottom+36;
    },
    get current(){return current;},
    /** {page, tab, part} of what is open; page is null when nothing is. */
    get at(){return {page:current,tab,part:chosen[current]};}
  };
}
/** The buttons of the page behind 更多 that stand for another one, see index.html. */
export function bindCopies(){
  for(const copy of all("[data-press]")){const own=qs(copy.dataset.press);copy.hidden=own.hidden;copy.addEventListener("click",()=>own.click());}
}
// One tap = one step; holding repeats and speeds up.
export function bindStepper(button,step){
  let timer=0,repeated=false;
  const stop=()=>{clearTimeout(timer);timer=0;};
  button.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    repeated=false;stop();let wait=140;
    const again=()=>{repeated=true;step();wait=Math.max(35,wait*.9);timer=setTimeout(again,wait);};
    timer=setTimeout(again,420);
  });
  for(const type of ["pointerup","pointercancel","pointerleave"])button.addEventListener(type,stop);
  button.addEventListener("contextmenu",e=>e.preventDefault());
  button.addEventListener("click",()=>{if(repeated){repeated=false;return;}step();});
}
/** Fills a view picker from its view table; the CSS grid areas lay it out like the flight deck or the aircraft. */
export function buildViewMap(holder,views){
  for(const [id,view] of Object.entries(views)){
    const button=document.createElement("button");
    button.type="button";button.dataset.view=id;button.style.gridArea=view.area;button.textContent=view.title;
    holder.append(button);
  }
}
/** Shows the views of one place, "inside" or "outside", in the picker. */
export function showViewsOf(place){
  markChoice("place",place);
  all("[data-views-of]").forEach(map=>{map.hidden=map.dataset.viewsOf!==place;});
}
export function markChoice(attribute,value){
  all(`[data-${attribute}]`).forEach(b=>{
    const on=b.dataset[attribute]===String(value);
    b.classList.toggle("is-current",on);b.setAttribute("aria-pressed",String(on));
  });
}
