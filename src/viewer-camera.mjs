// SPDX-License-Identifier: GPL-2.0-only
// Where the picture is taken from. Inside, the eye stays at the point of the chosen view and only the head turns
// (look.mjs). Outside, the camera walks around a point of the aircraft (OrbitControls) within the limits of its view.
// Both are in the aircraft's own frame: if the aircraft ever moves, the world is moved around it, not the cameras.
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {createLook} from "./look.mjs";
import {MOVING_PX} from "./gesture-logic.mjs";
import {views,writePose,createTransition,POSE_SIZE,TRANSITION_MS} from "./views.mjs";
import {writeOutsidePose} from "./views-outside.mjs";
const NOWHERE={x:-1e4,y:-1e4}; // no finger is on the picture
/**
 * near and far: the camera of the flight deck and the one of the outside world. They share one projection apart from
 * their depth limits. mayMove(): false makes changes of view instant. onChange() asks for a new picture. onCloser(spot
 * | null): the picture has come closer to a control, which stays at that spot of the page, or is back at its usual
 * distance; back() and home() lead back. onMoved(how): the picture inside goes somewhere else. "hand": the user moves it;
 * "view": to the usual picture of a view, or back to where it was; "turn": by itself, to a control or beside a panel.
 */
export function createViewerCamera({canvas,near,far,grab=false,mayMove,onChange,onCloser,onMoved}){
  const pose=new Float64Array(POSE_SIZE),wanted=new Float64Array(POSE_SIZE),transition=createTransition();
  const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
  let width=1,height=1,insideView="",outsideView=null,held=false; // outsideView: id, or null while inside; held: the user may not move it
  let farther=null; // the pose before the picture came closer by itself
  const look=createLook({pose,size:()=>({width,height}),onChange:moved,isStill:()=>reducedMotion.matches,grab});
  const orbit=new OrbitControls(far,canvas);
  orbit.enabled=false;orbit.dampingFactor=.08;orbit.screenSpacePanning=true;
  let walking=false,walked=false; // outside: a finger or the wheel is at work; the user has left the usual place of the view
  orbit.addEventListener("start",()=>{walking=true;});orbit.addEventListener("end",()=>{walking=false;});
  orbit.addEventListener("change",()=>{walked||=walking;onChange();});

  function project(){
    for(const camera of [near,far]){
      camera.fov=pose[6];camera.aspect=width/height;
      camera.setViewOffset(width,height,pose[7],pose[8],width,height); // also updates the projection
    }
  }
  function apply(){
    for(const camera of [near,far]){camera.position.set(pose[0],pose[1],pose[2]);camera.lookAt(pose[3],pose[4],pose[5]);camera.updateMatrixWorld();}
    orbit.target.set(pose[3],pose[4],pose[5]);
    project();onChange();
  }
  /** Outside, the orbit moves the camera itself: brings the pose up to date before something else goes on from it. */
  function read(){
    if(!outsideView||transition.active)return;
    pose[0]=far.position.x;pose[1]=far.position.y;pose[2]=far.position.z;
    pose[3]=orbit.target.x;pose[4]=orbit.target.y;pose[5]=orbit.target.z;
  }
  function finish(){if(transition.finish(pose))apply();}
  function stop(){
    look.stop();
    if(!outsideView)return;
    // One undamped step uses up what is left of a drag, otherwise it would push the camera off the next view.
    orbit.enableDamping=false;orbit.update();orbit.enableDamping=!reducedMotion.matches;
  }
  function moveTo(instant,how="turn"){
    const jump=instant||reducedMotion.matches||!mayMove();
    transition.start(pose,wanted,jump?0:TRANSITION_MS);
    if(jump)finish();else onChange();
    if(!outsideView)onMoved(how);
  }
  function choose(){orbit.enabled=!held&&!!outsideView;}
  function usualDistance(){if(farther){farther=null;onCloser(null);}}
  /** The user has moved the picture. Zoomed out again by hand, there is nothing left to go back from. */
  function moved(){if(farther&&pose[6]>=farther[6])usualDistance();apply();if(!outsideView)onMoved("hand");}
  /** Turns the head and zooms; the eye stays. */
  function turnTo(target,how){look.stop();wanted.set(target.subarray(0,7));moveTo(false,how);}
  return {
    get outside(){return outsideView!==null;},
    target:orbit.target,look,
    /** Read only: the pose now, see views.mjs. */
    pose,
    /** The pose the picture is going to, or has. */
    get goal(){return transition.active?wanted:pose;},
    /** The picture turns by itself, too fast to press what is shown. */
    get moving(){return transition.active||look.speed>MOVING_PX;},
    /** On the way to the goal. */
    get turning(){return transition.active;},
    /** A press or the wheel: what moves by itself stands still. */
    halt(){finish();look.stop();},
    turnTo:target=>turnTo(target),
    /** The same, coming closer: back() returns to the present pose. */
    comeCloser(target,spot){farther||=Float64Array.from(pose);onCloser(spot);turnTo(target);},
    back(){const to=farther;usualDistance();if(to)turnTo(to,"view");},
    /** Back to the picture this inside view starts with. */
    home(){this.showInside(insideView);},
    /**
     * Goes to an inside view. Coming from outside, the picture is cut: a flight would go through the skin. closer: a pose
     * {p, t, f} straight before something of this view; back() and home() lead to the usual picture of the view.
     */
    showInside(id,{instant=false,closer=null}={}){
      if(!transition.active)stop();
      const cut=outsideView!==null;outsideView=null;insideView=id;usualDistance();choose();
      writePose(wanted,id,width/height);
      if(closer){farther=Float64Array.from(wanted);writePose(wanted,closer);onCloser(NOWHERE);}
      moveTo(instant||cut,"view");
    },
    /** own: from where the user has walked to, see writeOutsidePose(). */
    showOutside(id,{own=false}={}){
      if(!transition.active){stop();if(own){read();wanted.set(pose);}}
      outsideView=id;usualDistance();choose();walked=own;
      const {min,max}=writeOutsidePose(wanted,id,(width-2*wanted[7])/height,{own});
      orbit.minDistance=min;orbit.maxDistance=max;moveTo(true);
    },
    /** Size of the picture in CSS pixels. */
    resize(w,h){
      const turned=width<height!==w<h;width=w;height=h;
      if(turned&&outsideView)this.showOutside(outsideView,{own:walked});else if(turned&&views[insideView]?.across)this.showInside(insideView,{instant:true});else project(); // a turned phone frames the subject again
    },
    /** Part of the canvas covered by the interface, in CSS pixels. The view recentres in what is left. */
    setInsets({right=0,bottom=0}={}){
      const x=right/2,y=bottom/2;
      if(wanted[7]===x&&wanted[8]===y)return;
      if(!transition.active){stop();read();wanted.set(pose);}
      wanted[7]=x;wanted[8]=y;moveTo(false);
    },
    /** Call once per frame. */
    update(now,dt){
      if(transition.step(now,pose))apply();
      else if(outsideView)orbit.update();
      else look.update(dt);
    },
    /** Takes the camera from the user, for the frame-rate test: returns the pose to change and functions to show it and to give it back. */
    borrow(){
      finish();stop();read();
      const back=Float64Array.from(pose);held=true;choose();
      return {pose,apply,giveBack(){pose.set(back);held=false;choose();apply();}};
    },
    /** true: dragging moves the flight deck along; false: dragging points where to look. */
    setGrab(on){look.grab=on;},
    dispose(){orbit.dispose();}
  };
}
