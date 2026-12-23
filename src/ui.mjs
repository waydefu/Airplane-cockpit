// SPDX-License-Identifier: GPL-2.0-only
// Interface shell: dock and sheet, tabs, toasts, stored settings, press-and-hold steppers.
export const qs=id=>document.getElementById(id);
const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
const KEY="a320-settings-v1";
export const DEFAULTS=Object.freeze({
  tier:"auto",fps:false,marksSeen:false,haptic:true,lookGrab:false,coach:true,time:17.5,weather:"clear",chatter:"all",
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
    haptic:typeof r.haptic==="boolean"?r.haptic:DEFAULTS.haptic,
    lookGrab:typeof r.lookGrab==="boolean"?r.lookGrab:DEFAULTS.lookGrab,
    coach:typeof r.coach==="boolean"?r.coach:DEFAULTS.coach,
    time:clamp(r.time,0,23.99,DEFAULTS.time),
    weather:["clear","cloudy","rain","fog"].includes(r.weather)?r.weather:DEFAULTS.weather,
    chatter:["all","radio","cabin","off"].includes(r.chatter)?r.chatter:DEFAULTS.chatter,
    awake:r.awake!==false,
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
let toastTimer=0;
export function toast(message){
  const el=qs("targetInfo");
  el.textContent=message;el.classList.add("is-on");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("is-on"),3200);
}
const TITLES={views:"視角",systems:"系統",ground:"地勤",scene:"場景",radio:"塔台",settings:"設定"};
export function createSheet({onChange}){
  const sheet=qs("sidePanel"),deck=qs("simulator");
  let current=null;
  function open(name){
    const wasClosed=current===null;
    current=name;sheet.hidden=false;sheet.scrollTop=0;
    qs("sheetTitle").textContent=TITLES[name];
    all(".page",sheet).forEach(p=>{p.hidden=p.dataset.page!==name;});
    qs("placeSwitch").hidden=name!=="views";
    if(wasClosed){sheet.classList.remove("is-opening");void sheet.offsetWidth;sheet.classList.add("is-opening");}
    sync();
  }
  function close(){
    if(current===null)return;
    const opener=document.querySelector(`[data-sheet="${current}"]`),hadFocus=sheet.contains(document.activeElement);
    current=null;sheet.hidden=true;sync();
    if(hadFocus)opener?.focus();
  }
  function sync(){
    deck.classList.toggle("sheet-open",current!==null);
    all("[data-sheet]").forEach(b=>b.setAttribute("aria-expanded",String(b.dataset.sheet===current)));
    onChange?.(current,insets());
  }
  // Part of the canvas covered by the interface, so the 3D view can be recentred in what is left.
  function insets(){
    const box=deck.getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect();
    const side=dock.height>dock.width,cover=current===null?null:sheet.getBoundingClientRect();
    return side?{right:Math.round(box.right-(cover?cover.left:dock.left)),bottom:0}
      :{right:0,bottom:Math.round(box.bottom-(cover?cover.top:dock.top))};
  }
  all("[data-sheet]").forEach(b=>b.addEventListener("click",()=>b.dataset.sheet===current?close():open(b.dataset.sheet)));
  qs("sheetClose").addEventListener("click",close);
  addEventListener("resize",()=>onChange?.(current,insets())); // on a turned phone the dock moves to another side
  all("[data-tab]").forEach((b,i,tabs)=>{
    b.addEventListener("click",()=>selectTab(b.dataset.tab));
    b.addEventListener("keydown",e=>{
      const step=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!step)return;
      const next=tabs[(i+step+tabs.length)%tabs.length];selectTab(next.dataset.tab);next.focus();
    });
  });
  function selectTab(name){
    all("[data-tab]").forEach(b=>{const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
    all("[data-panel]").forEach(p=>{p.hidden=p.dataset.panel!==name;});
  }
  selectTab(all("[data-tab]")[0].dataset.tab);
  return {open,close,insets,selectTab,get current(){return current;}};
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
