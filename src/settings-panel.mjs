// SPDX-License-Identifier: GPL-2.0-only
// The switches and sliders of the page 設定: each shows its setting, changes it, tells whoever acts on it, and is remembered.
// What the settings are and may be is in ui.mjs. Time, weather and the picture quality belong to the scene, see app.mjs.
import {qs,saveSettings} from "./ui.mjs";
import {showRange} from "./panel-slide.mjs";
import {HAPTIC_LEVELS} from "./haptics-logic.mjs";
import {canVibrate,setHapticLevel,vibrate} from "./haptics.mjs";

/** How strong the phone vibrates. Choosing it lets it be felt; where a browser cannot, that is said instead of the choice. */
function bindHaptics(settings){
  setHapticLevel(settings.haptic);
  qs("hapticRow").hidden=!canVibrate();qs("hapticNone").hidden=canVibrate();
  const buttons=HAPTIC_LEVELS.map(({id,label})=>{
    const button=document.createElement("button");button.type="button";button.dataset.haptic=id;button.textContent=label;
    button.addEventListener("click",()=>{settings.haptic=id;setHapticLevel(id);show();vibrate("push");saveSettings(settings);});
    return button;
  });
  const show=()=>buttons.forEach(b=>{const on=b.dataset.haptic===settings.haptic;b.classList.toggle("is-current",on);b.setAttribute("aria-pressed",String(on));});
  qs("hapticChoice").append(...buttons);show();
}
/** getViewer(), getAudio(): or null while there is none. canStayAwake: this browser can keep the screen on. */
export function bindSettings({settings,getViewer,getAudio,canStayAwake}){
  function toggle(id,key,apply=()=>{}){
    qs(id).checked=settings[key];
    qs(id).addEventListener("change",e=>{settings[key]=e.target.checked;apply(settings[key]);saveSettings(settings);});
  }
  document.querySelectorAll("[data-volume]").forEach(input=>{
    const bus=input.dataset.volume;input.value=String(settings.volume[bus]);showRange(input);
    input.addEventListener("input",()=>{settings.volume[bus]=Number(input.value);getAudio()?.setVolume(bus,settings.volume[bus]);});
    input.addEventListener("change",()=>saveSettings(settings));
  });
  qs("fpsReadout").hidden=!settings.fps;
  toggle("fpsToggle","fps",on=>{qs("fpsReadout").hidden=!on;getViewer()?.invalidate?.();});
  toggle("lookGrabToggle","lookGrab",on=>getViewer()?.setLookGrab?.(on));
  bindHaptics(settings);
  qs("awakeRow").hidden=!canStayAwake;toggle("awakeToggle","awake");
  toggle("toolsRestToggle","toolsRest");toggle("placeStaysToggle","placeStays");
}
