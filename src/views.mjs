// SPDX-License-Identifier: GPL-2.0-only
export const views={
captain:{p:[.24,.62,.52],t:[-.55,.30,.35],f:76},
main:{p:[.35,.38,.02],t:[-.53,.22,0],f:74},
overhead:{p:[.82,.10,0],t:[.35,1.07,0],f:76},
pedestal:{p:[.36,.51,.11],t:[-.14,-.10,0],f:64},
mcdu:{p:[-.08,.30,.185],t:[-.36,-.071,.185],f:42},
overview:{p:[.91,.64,.06],t:[-.3,.44,0],f:86},
power:{p:[.24,.59,0],t:[.065,.99,0],f:52},
apu:{p:[.08,.52,0],t:[-.12,.92,0],f:52},
fcu:{p:[.02,.39,.02],t:[-.37,.48,.02],f:52}
};
// A pose is nine numbers: position xyz, look-at target xyz, vertical field of view, and how many CSS pixels the
// picture is shifted left and up to stay centred in the part of the canvas the interface leaves free.
export const POSE_SIZE=9;
export function writePose(out,id){
  const v=views[id]||views.captain;
  out[0]=v.p[0];out[1]=v.p[1];out[2]=v.p[2];out[3]=v.t[0];out[4]=v.t[1];out[5]=v.t[2];out[6]=v.f;
  return out;
}
export const TRANSITION_MS=280;
// Interruptible camera move. start() copies the current pose, so a new view can begin mid-flight without a jump.
// step() and finish() always write the exact target pose at the end; nothing is allocated after creation.
export function createTransition(){
  const from=new Float64Array(POSE_SIZE),to=new Float64Array(POSE_SIZE);let begun=0,duration=0,active=false;
  return {
    get active(){return active;},
    start(current,target,ms=TRANSITION_MS){from.set(current);to.set(target);duration=ms;begun=-1;active=true;},
    step(now,out){
      if(!active)return false;
      if(begun<0)begun=now;
      const k=duration>0?(now-begun)/duration:1;
      if(k>=1){out.set(to);active=false;return true;}
      const s=Math.max(0,k),e=s*s*(3-2*s);
      for(let i=0;i<POSE_SIZE;i++)out[i]=from[i]+(to[i]-from[i])*e;
      return true;
    },
    finish(out){if(!active)return false;out.set(to);active=false;return true;},
    cancel(){active=false;}
  };
}
