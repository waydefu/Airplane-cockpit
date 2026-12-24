// SPDX-License-Identifier: GPL-2.0-only
// On a phone the tools around the 3D picture (readouts, round buttons, dock) are put away while nobody uses them, and
// the strip of the guide and the subtitles become small. One button brings everything back. How it looks: styles.css,
// .is-resting.
import {qs} from "./ui.mjs";
const USED_MS=5000;    // the tools stay this long after they were touched
const PICTURE_MS=1500; // and this long after a finger went to the picture: then it is the picture that is wanted
const AGAIN_MS=1000;   // something needs them now: this is how often it is asked again

/** mayRest(): nothing needs the tools now. onChange(): what covers the picture has changed. */
export function createToolsRest({mayRest,onChange}){
  const deck=qs("simulator"),button=qs("toolsButton");let timer=0;
  const isResting=()=>deck.classList.contains("is-resting");
  function put(on){
    if(on===isResting())return;
    deck.classList.toggle("is-resting",on);button.hidden=!on;onChange();
  }
  // Whoever goes through the page with the keyboard must not lose what is in use.
  const isInUse=()=>!!deck.querySelector(":is(.topline,.place,.dock) :focus-visible,.place:focus-visible");
  function restIn(ms){
    clearTimeout(timer);
    timer=setTimeout(()=>{if(mayRest()&&!isInUse())put(true);else restIn(AGAIN_MS);},ms);
  }
  /** Shows the tools, and puts them away again later. */
  function wake(){put(false);restIn(USED_MS);}
  button.addEventListener("click",e=>{
    wake();
    if(e.detail===0)deck.querySelector(".dock button").focus({preventScroll:true}); // pressed with a key
  });
  for(const type of ["pointerdown","keydown"])deck.addEventListener(type,e=>{if(!isResting())restIn(e.target===qs("world")?PICTURE_MS:USED_MS);},{capture:true,passive:true});
  restIn(USED_MS);
  return {
    wake,
    /** Something else may need the tools now, a panel for example. */
    check(){if(isResting()&&!mayRest())wake();}
  };
}
