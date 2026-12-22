// SPDX-License-Identifier: GPL-2.0-only
// The subtitle box of the page: who speaks, both languages, what is awaited, and a button that ends it.
import {qs} from "./ui.mjs";

/** Returns what speech-player.mjs reports to: show(line), wait(text), hide(). */
export function createSubtitle({onStop}){
  const set=(id,text="")=>{const el=qs(id);el.textContent=text;el.hidden=!text;};
  const wait=(text="")=>{set("subtitleWait",text);qs("subtitle").hidden=false;};
  qs("subtitleStop").addEventListener("click",onStop);
  return {
    show(line){
      set("subtitleTag",line.heading);set("subtitleWho",line.label);set("subtitleWeak",line.weak);
      qs("subtitleWho").dataset.who=line.role;
      set("subtitleZh",line.zh);set("subtitleEn",line.en);
      wait();
    },
    wait,
    hide(){
      qs("subtitle").hidden=true;
      for(const id of ["subtitleTag","subtitleWho","subtitleWeak","subtitleZh","subtitleEn","subtitleWait"])set(id);
    }
  };
}
