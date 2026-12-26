// SPDX-License-Identifier: GPL-2.0-only
// The whole screen, without the bars of the phone. From an icon on the home screen the manifest asks for it. An icon that was added before
// the manifest said so still opens with the status bar: there the first touch asks for it, because a browser grants it only to a touch.
/** Shows the button where the browser can do it, and keeps an app on an Android phone in the whole screen until the user leaves it by the button. */
export function bindFullscreen({button,notify,page=document,view=window}){
  const root=page.documentElement,shows=mode=>view.matchMedia("(display-mode: "+mode+")").matches;
  if(!root.requestFullscreen||shows("fullscreen")&&!page.fullscreenElement){button.hidden=true;return;} // it cannot, or it already has it
  const enter=()=>root.requestFullscreen({navigationUI:"hide"});
  let byItself=shows("standalone")&&/Android/.test(view.navigator.userAgent),asking=false;
  button.addEventListener("click",event=>{
    event.stopPropagation(); // the answer below is not for this press
    byItself=false;(page.fullscreenElement?page.exitFullscreen():enter()).catch(()=>notify("瀏覽器不允許全螢幕"));
  });
  if(byItself)page.addEventListener("click",()=>{
    if(!byItself||asking||page.fullscreenElement)return;
    asking=true;enter().catch(()=>{byItself=false;}).finally(()=>{asking=false;}); // refused once: the button is still there, nobody is bothered again
  });
}
