// SPDX-License-Identifier: GPL-2.0-only
// The ring around the control that the guide points to in the 3D cockpit. It is an element of the page, so the 3D
// picture is not drawn for it. It is always put where the picture shows the control now, or will when it stops moving:
// whoever moves the picture tells it, see onMoved in viewer-camera.mjs. When the user looks elsewhere, it goes.
import {CONTROLS,controlById} from "./controls.mjs";
import {readList} from "./download.mjs";
import {clearShift,cornersOf,gapBetween,isClear,isRoomy,ringAround,squareView} from "./guide-mark-logic.mjs";
import {POSE_SIZE,TRANSITION_MS,views,writePose} from "./views.mjs";
const WAIT_MS=300;   // while the user has the picture in hand, this is how often it is asked again
// The interface above the free part of the picture, and below it.
const ABOVE=".topline > *, #netStatus, #subtitle",BELOW="#timeBox, #coach, #departBar, .grip-back, .toast.is-on";

/**
 * getPose(): the pose the 3D picture has or is going to, or nothing without one. getSelected(): the control that is being
 * turned; it has a ring of its own in the 3D picture. isBusy(): the picture may not move by itself now, because a control
 * is selected or a finger is down. isTurning(): it is on its way to that pose. onResized(step): the phone has been turned, and the control of this step needs another
 * picture. Otherwise the picture never moves to a control unless the user asks for it.
 */
export function createGuideMark({deck,canvas,getState,getPose,getSelected,isBusy,isTurning,onResized}){
  const ring=document.createElement("div"),scratch=new Float64Array(POSE_SIZE);
  ring.className="guide-mark";ring.hidden=true;ring.setAttribute("aria-hidden","true");canvas.after(ring);
  // step: what the ring is around or, while it is waited for, will be. given: what frame() was told last, and led: what
  // it answered.
  let loading=null,meta=null,step=null,height=0,given={right:0,bottom:0},led=null,drawn=null,drawing=0,going=0;
  let arrived=""; // the step whose ring has come in: it moves once to lead the eye, and from then on only stands there
  const load=()=>loading||=readList(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url))
    .then(list=>{meta={parts:new Map(list.parts.map(p=>[p.name,p])),axes:list.axes};}).catch(error=>{loading=null;throw error;});
  const STILL={m41:0,m42:0},slidIn=e=>e.getAnimations().length?new DOMMatrix(getComputedStyle(e).transform):STILL;
  /** Where something stands on the canvas. While it still slides in, that is where it will stand. */
  const placeOf=(e,box)=>{const {left,top,right,bottom}=e.getBoundingClientRect(),{m41,m42}=slidIn(e),x=box.left+m41,y=box.top+m42;return {left:left-x,top:top-y,right:right-x,bottom:bottom-y};};
  /** The places of what is on show and takes room, on the canvas. */
  const isSeen=e=>{const {clipPath,visibility}=getComputedStyle(e);return clipPath==="none"&&visibility!=="hidden";};
  const shown=(selector,box)=>[...deck.querySelectorAll(selector)].filter(e=>e.offsetHeight&&isSeen(e)).map(e=>placeOf(e,box));
  /** What is free of the interface: between what stands above and the strip of the guide, left of the panel or the dock. */
  function freePart(){
    const box=canvas.getBoundingClientRect(),dock=placeOf(deck.querySelector(".dock"),box),side=dock.bottom-dock.top>dock.right-dock.left;
    const panel=shown("#sidePanel",box)[0],edge=panel||dock;
    return {left:0,right:side?edge.left:box.width,top:Math.max(0,...shown(ABOVE,box).map(p=>p.bottom)),
      bottom:Math.min(side?box.height:edge.top,...shown(BELOW,box).map(p=>p.top))};
  }
  /** The insets that bring the control of a pose into the free part. */
  function lead(at){const shift=clearShift(at,freePart(),{x:given.right/2,y:given.bottom/2});return {right:2*shift.x,bottom:2*shift.y};}
  const cornersFor=id=>cornersOf(meta.parts.get(id),meta.axes[id]||meta.axes[id+".axis"],controlById(id).motion.angle?.(getState()));
  /** How a pose shows a control, before the picture is shifted: the ring, with the distance to the next control as `gap`. */
  function seen(id,pose){
    const size={width:canvas.clientWidth,height:canvas.clientHeight};
    const at=other=>ringAround(pose,cornersFor(other),size),own=at(id);if(!own)return null;
    const gap=gapBetween(own,CONTROLS.filter(c=>c.id!==id&&meta.parts.has(c.id)).map(c=>at(c.id)));
    return {...ringAround(pose,cornersFor(id),size,gap),gap};
  }
  /** The same on the canvas, as the picture is or will be. */
  function now(id){
    const pose=getPose(),at=pose&&seen(id,pose);
    return at?{...at,x:at.x-pose[7],y:at.y-pose[8]}:null;
  }
  const NO_SHIFT={x:0,y:0};
  /** Is the middle of the ring in the free part, and all of it clear of the bar of a selected control? */
  function inSight(at){
    const {left,top,right,bottom}=freePart(),[bar]=shown(".grip-bar",canvas.getBoundingClientRect());
    if(at.x<left||at.x>right||at.y<top||at.y>bottom)return false;
    return !bar||at.x+at.width/2<=bar.left||at.x-at.width/2>=bar.right||at.y+at.height/2<=bar.top||at.y-at.height/2>=bar.bottom;
  }
  function draw(){
    const at=step&&!step.waiting&&step.id!==getSelected()&&now(step.id);
    ring.hidden=!at||!inSight(at);drawn=ring.hidden?null:at;if(!drawn)return;
    const which=step.id+" "+step.position;if(which!==arrived){arrived=which;void ring.offsetWidth;ring.classList.add("is-arriving");} // measured in between, or the class that has just gone would not begin anew
    const width=Math.round(at.width),height=Math.round(at.height); // whole pixels: thin lines stay sharp
    Object.assign(ring.style,{width:width+"px",height:height+"px",transform:"translate("+Math.round(at.x-width/2)+"px,"+Math.round(at.y-height/2)+"px)"});
  }
  /** The picture goes somewhere else by itself, or what covers it has changed. On the way the ring would be wrong. */
  function settle(){ring.hidden=true;ring.classList.remove("is-arriving");clearTimeout(drawing);if(step)drawing=setTimeout(arrive,TRANSITION_MS+60);}
  /** The way begins with the first picture of it, which may be late. A press on the way only stops the picture: the ring asks for one when it stands. */
  function arrive(){if(step&&isTurning())drawing=setTimeout(arrive,60);else draw();}
  /** With this shift the picture is as it was when the ring was drawn: then the ring stays, and does not blink. */
  function isDrawn(at,{right,bottom}){return !ring.hidden&&!!drawn&&Math.hypot(at.x-right/2-drawn.x,at.y-bottom/2-drawn.y)<1&&Math.abs(at.width-drawn.width)<1;}
  function goOn(after){
    clearTimeout(going);
    going=setTimeout(()=>{if(!step||step.waiting)return;if(isBusy())goOn(WAIT_MS);else onResized(step);},after);
  }
  function hide(){clearTimeout(drawing);clearTimeout(going);step=led=null;ring.hidden=true;}
  return {
    hide,settle,freePart,
    /** The pose {p, t, f} that shows the control of a step upright and in the middle, see squareView(); null: not known. */
    async closer({id,view}){
      try{await load();}catch(error){console.warn("找不到控制器的位置",error);return null;}
      if(!meta.parts.has(id))return null;
      const corners=cornersFor(id),middle=corners[0].map((_,k)=>corners.reduce((sum,c)=>sum+c[k],0)/corners.length);
      return squareView(views[view],middle,at=>seen(id,writePose(scratch,at)).gap);
    },
    /** Puts the ring around the control of a step in the picture that is being shown now. Call frame() afterwards. */
    show(next){if(meta?.parts.has(next.id)){step=next;arrived="";height=canvas.clientHeight;settle();}},
    /** The middle of the ring on the page, or of where it will be. */
    spot(){const at=step&&now(step.id),box=canvas.getBoundingClientRect();return at?{x:at.x+box.left,y:at.y+box.top}:{x:0,y:0};},
    /**
     * insets: what the interface covers, see ui.mjs. Returns them so that the control is in the free part. While the user
     * has the picture in hand it stays as it is, unless the interface has changed.
     */
    frame(insets){
      const isSame=insets.right===given.right&&insets.bottom===given.bottom;given=insets;
      if(!step||step.waiting&&isSame)return isSame&&led||insets; // nothing is pointed at: the picture stays as it is
      if(height===canvas.clientHeight&&!isBusy()&&led){
        const pose=getPose(),at=pose&&seen(step.id,pose),to=at&&lead(at);
        if(at&&isDrawn(at,to)){draw();return led=to;}
      }
      settle();
      if(height!==canvas.clientHeight){height=canvas.clientHeight;if(!step.waiting)goOn(TRANSITION_MS+60);} // on a turned phone everything has another size
      if(isBusy())return isSame&&led||(led=null,insets);
      const pose=getPose(),at=pose&&seen(step.id,pose);if(!at)return insets;
      return led=lead(at);
    },
    /** Something above the free part has come or gone. Is the control covered now, and would frame() move it? */
    isDisplaced(){
      const pose=step&&!step.waiting&&getPose(),at=pose&&seen(step.id,pose);if(!at||isClear(at,{x:pose[7],y:pose[8]},freePart()))return false;
      const to=lead(at);return Math.abs(to.right/2-pose[7])>1||Math.abs(to.bottom/2-pose[8])>1;
    },
    /**
     * The guide has gone on. A control that this picture shows as well gets the ring at once, also after something has
     * been waited for. For any other the user asks: the picture stays where it is, and the head turns only for a press.
     */
    follow(next){
      if(!step||next&&next.id===step.id&&next.position===step.position&&next.waiting===step.waiting)return;
      if(!next?.id||next.view!==step.view){hide();return;}
      step=next;clearTimeout(going);settle();
      if(next.waiting)return;
      const at=now(next.id);
      if(at&&isRoomy(at.gap)&&isClear(at,NO_SHIFT,freePart())){if(!isTurning())draw();}else step=null; // led is kept, so the picture does not even slide back
    },
    /** Does something at this place of the page lie over the control of a step, as the picture is now? */
    isUnder(next,rect){
      if(!next.id)return false;if(!meta){void load().catch(()=>{});return false;}
      const at=meta.parts.has(next.id)&&now(next.id);if(!at)return false;
      const {left,top}=canvas.getBoundingClientRect(),x=at.x+left,y=at.y+top;
      return x+at.width/2>rect.left&&x-at.width/2<rect.right&&y+at.height/2>rect.top&&y-at.height/2<rect.bottom;
    }
  };
}
