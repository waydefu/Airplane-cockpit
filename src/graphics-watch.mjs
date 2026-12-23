// SPDX-License-Identifier: GPL-2.0-only
// Knows whether the graphics context of the canvas is there. It outlives the 3D view, which is built again after a loss:
// a second loss may come before the new view listens, and a browser only gives back a context whose loss was answered.

/** onBack(): the context has returned. Called before the listeners of a 3D view, which has its own part to restore. */
export function watchGraphics(canvas,{onBack}){
  let lost=false;
  canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();lost=true;});
  canvas.addEventListener("webglcontextrestored",()=>{lost=false;onBack();});
  return {get lost(){return lost;}};
}
