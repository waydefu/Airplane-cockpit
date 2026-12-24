// SPDX-License-Identifier: GPL-2.0-only
// What can be seen of the world outside: whether a window of the flight deck is in the picture at all, and whether a
// place outside can show through one. Pure rules, tested in Node. Both only ever err by saying yes.
// The windows belong to the aircraft, the questions are asked in the scene. Where the aircraft moves in the scene, both are
// brought into its frame first.

/** Corners of the six panes in the aircraft's own frame, as in the cockpit model: windscreen, sliding window, rear window */
const CAPTAIN=[
  [[-.49,.86,.02],[-.93,.42,.02],[-.90,.39,.16],[-.47,.43,.87],[-.43,.46,.90],[-.04,.90,.79],[-.05,.91,.76]],
  [[-.01,.90,.83],[-.38,.47,.94],[-.36,.42,.99],[.13,.32,1.32],[.31,.32,1.39],[.33,.35,1.38],[.33,.87,1.03],[.30,.90,.99]],
  [[.41,.90,1.04],[.38,.87,1.05],[.38,.35,1.40],[.41,.32,1.43],[.92,.32,1.61],[.95,.34,1.60],[.96,.39,1.58],[.96,.76,1.34],[.82,.90,1.20]]
];
/** A small glass cover behind the captain (Plane.053) has nothing behind it in the model. */
const COVER=[[1.24,.955,.566],[1.24,1.097,.566],[1.24,1.097,.652],[1.24,.955,.652]];
export const WINDOWS=Object.freeze([...CAPTAIN,...CAPTAIN.map(pane=>pane.map(([x,y,z])=>[x,y,-z])),COVER]);
/** Metres around each pane that count as part of it: frames have openings a little larger than the glass. */
export const MARGIN=.08;
const EDGE=.005; // the same for something small outside: at the very edge a late picture of it does no harm

/**
 * One reusable object that answers for the camera last given to look(). open: the outside can be in the picture.
 * reaches(box): it is not too low for all windows. sees(x, y, z, radius, half): something of that size there can be. eye: where it is seen from, in the scene. pixels: how many of the picture a radian takes.
 * up: the sine of the highest elevation in view.
 */
export function createOutlook(){
  const planes=new Float64Array(20),last=new Float64Array(16).fill(NaN),shown=[],eye=[0,0,0],seenFrom=[0,0,0];
  const turn=new Float64Array(16),spot=[0,0,0],shipBox={min:[0,0,0],max:[0,0,0]}; // the scene as the aircraft sees it
  let behindGlass=null,moved=false,tilted=false,lowest=-Math.PI/2; // the lowest elevation that can be seen through a window
  function intoShip(x,y,z){for(let i=0;i<3;i++)spot[i]=turn[i]*x+turn[i+4]*y+turn[i+8]*z+turn[i+12];}
  /** m: from the scene to the aircraft, 16 numbers column by column, or null where they are the same. */
  function setTurn(m){moved=!!m;tilted=moved&&Math.hypot(m[4],m[6])>1e-9;if(moved)turn.set(m);}
  /** The box around the eight corners of a box of the scene. */
  function boxInShip(min,max){
    shipBox.min.fill(Infinity);shipBox.max.fill(-Infinity);
    for(let k=0;k<8;k++){
      intoShip(k&1?max.x:min.x,k&2?max.y:min.y,k&4?max.z:min.z);
      for(let i=0;i<3;i++){shipBox.min[i]=Math.min(shipBox.min[i],spot[i]);shipBox.max[i]=Math.max(shipBox.max[i],spot[i]);}
    }
  }
  function boxReaches(minX,minZ,maxX,maxY,maxZ){
    const up=maxY-eye[1];if(up<=0)return false;
    return Math.atan2(up,Math.hypot(Math.max(minX-eye[0],0,eye[0]-maxX),Math.max(minZ-eye[2],0,eye[2]-maxZ)))>=lowest;
  }
  const away=(i,x,y,z)=>planes[i]*x+planes[i+1]*y+planes[i+2]*z+planes[i+3]; // metres inside the edge of the picture
  /** m: elements of the projection matrix times the view matrix, column by column. Four edges, then the plane of the eye. */
  function setPlanes(m){
    for(let i=0;i<5;i++){
      const row=i>>1,sign=i===4?0:i&1?-1:1,o=i*4;
      for(let c=0;c<4;c++)planes[o+c]=m[c*4+3]+sign*m[c*4+row];
      const length=Math.hypot(planes[o],planes[o+1],planes[o+2]);for(let c=0;c<4;c++)planes[o+c]/=length;
    }
  }
  /** Cuts off what lies beyond each plane in turn: the corners of what is in the picture, if anything. */
  function inPicture(pane){
    let rest=pane;
    for(let i=0;i<20&&rest.length;i+=4){
      const from=rest;rest=[];
      from.forEach((p,k)=>{
        const q=from[(k+1)%from.length],dp=away(i,...p)+MARGIN,dq=away(i,...q)+MARGIN;
        if(dp>=0)rest.push(p);
        if(dp>=0!==dq>=0){const t=dp/(dp-dq);rest.push(p.map((v,c)=>v+(q[c]-v)*t));}
      });
    }
    return rest;
  }
  /** Between two corners above the horizon nothing is lower than the lower one of them; else assume the worst. */
  function lookLow(corners){
    for(const [x,y,z] of corners){
      const across=Math.hypot(x-eye[0],z-eye[2]),up=y-eye[1]-MARGIN;
      lowest=Math.min(lowest,up<=0?-Math.PI/2:Math.atan2(up,across+MARGIN));
    }
  }
  /**
   * The planes through the eye and each edge of what is in the picture of a pane, four numbers each: a normal that points
   * inwards, and how far beyond it something is still in view, as a sine: the margin, and corners on the wrong side of an edge.
   */
  function edges(corners){
    const out=[];
    corners.forEach((p,i)=>{
      const q=corners[(i+1)%corners.length],[ax,ay,az]=p.map((v,c)=>v-eye[c]),[bx,by,bz]=q.map((v,c)=>v-eye[c]);
      let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;const l=Math.hypot(x,y,z);if(l<1e-6)return;
      const sides=corners.map(([u,v,w])=>((u-eye[0])*x+(v-eye[1])*y+(w-eye[2])*z)/l/(Math.hypot(u-eye[0],v-eye[1],w-eye[2])||1)),low=Math.min(...sides),high=Math.max(...sides),sign=high>-low?1:-1;
      out.push(x*sign/l,y*sign/l,z*sign/l,Math.max(0,Math.min(high,-low))+EDGE/Math.max(MARGIN,Math.min(Math.hypot(ax,ay,az),Math.hypot(bx,by,bz))));
    });
    return out;
  }
  const size=(x,y,z,radius,half)=>radius*Math.hypot(x,z)+half*Math.abs(y); // of an upright cylinder along a direction
  function through(pane,dx,dy,dz,far,radius,half){
    for(let i=0;i<pane.length;i+=4)if(pane[i]*dx+pane[i+1]*dy+pane[i+2]*dz<-size(pane[i],pane[i+1],pane[i+2],radius,half)-pane[i+3]*far)return false;
    return true;
  }
  /** Of the directions on the inner side of all planes `from` (four numbers each) none is higher than this sine. */
  function highest(from,count){
    let up=1;for(let i=0;i<count;i+=4)if(from[i+1]<0)up=Math.min(up,Math.sqrt(1-from[i+1]**2)+(from===planes?0:from[i+3]));
    return up;
  }
  const outlook={
    open:true,pixels:1,up:1,eye:seenFrom,
    /**
     * position: {x, y, z} of the eye. inside: seen from the flight deck, else nothing is in the way. m and position are in the
     * frame of the aircraft; toShip: the matrix from the scene to that frame, or null where they are the same.
     */
    look(m,position,pixels,inside,toShip=null){
      setTurn(toShip);
      if(moved){const x=position.x-turn[12],y=position.y-turn[13],z=position.z-turn[14];for(let i=0;i<3;i++)seenFrom[i]=turn[i*4]*x+turn[i*4+1]*y+turn[i*4+2]*z;}
      else{seenFrom[0]=position.x;seenFrom[1]=position.y;seenFrom[2]=position.z;}
      if(inside===behindGlass&&pixels===outlook.pixels&&last.every((v,i)=>v===m[i]))return outlook.open; // nothing moved in the aircraft
      last.set(m);shown.length=0;setPlanes(m);eye[0]=position.x;eye[1]=position.y;eye[2]=position.z;
      behindGlass=inside;outlook.pixels=pixels;lowest=inside?Math.PI/2:-Math.PI/2;outlook.open=!inside;
      if(inside)for(const pane of WINDOWS){const corners=inPicture(pane);if(corners.length){outlook.open=true;shown.push(edges(corners));lookLow(corners);}}
      outlook.up=highest(planes,16);if(inside)outlook.up=Math.min(outlook.up,Math.max(0,...shown.map(pane=>highest(pane,pane.length))));
      return outlook.open;
    },
    /** Does something within this box {min, max} reach high enough? Looking up at the overhead panel, a parked aircraft does not. */
    reaches({min,max}){
      if(lowest<=0)return true;
      if(!moved)return boxReaches(min.x,min.z,max.x,max.y,max.z);
      boxInShip(min,max);return boxReaches(shipBox.min[0],shipBox.min[2],shipBox.max[0],shipBox.max[1],shipBox.max[2]);
    },
    sees(x,y,z,radius=0,half=radius){
      if(!outlook.open)return false;
      if(moved){intoShip(x,y,z);[x,y,z]=spot;if(tilted)radius=half=Math.hypot(radius,half);} // a leaning cylinder counts as a ball
      for(let i=0;i<20;i+=4)if(away(i,x,y,z)<-size(planes[i],planes[i+1],planes[i+2],radius,half))return false;
      if(!behindGlass)return true;
      const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2],far=Math.hypot(dx,dy,dz);
      if(far<=Math.hypot(radius,half))return true;
      for(const pane of shown)if(through(pane,dx,dy,dz,far,radius,half))return true;
      return false;
    }
  };
  return outlook;
}
