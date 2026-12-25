// SPDX-License-Identifier: GPL-2.0-only
// Shimmering air behind the APU and the engines. Nothing hazy is painted: what lies behind the hot air is drawn once more
// into a small picture of its own, before the main picture is begun, and shown again bent. haze-logic.mjs knows how hot the
// air is and where it goes. Everything here is in the frame of the aircraft, which carries its hot air along.
//
// Copying the finished picture instead would make the graphics chip of a phone put the whole picture down and take it up
// again in the middle of its work. The small picture is a separate, short piece of work, and it never contains the haze.
import * as THREE from "three";
import {createJets,coveredBy,pictureSize,swirls,keptAt,FAINTER} from "./haze-logic.mjs";

/** Share of the points of the screen that the picture may have; beyond it, it gets coarser. Nothing at the lowest level. */
const SHARES={low:0,medium:.18,high:.5};
const BEFORE=5.5;            // drawn after everything but rain and the glare of lamps, which lie on top (see environment.mjs)
const EVERY=.0325;           // seconds between two pictures of the shimmer: as often as the traffic behind it moves
/** The background is drawn anew when the camera has moved. Otherwise only this often, in seconds: behind shaking air nobody sees a person walk in steps. 示意 */
const KEPT=.1;
/** Turned faster than this many radians a second everything rushes past: the shimmer fades out, and the second picture is saved. 示意 */
const RUSH=.7,FADES_IN=.2;   // seconds
const LOOKS=.5;              // seconds between two looks whether a shimmer that was too weak or out of the picture has grown
const LEAST_POINTS=.35;      // a shimmer that moves nothing by this many points is left out
const MOST=.026;             // radians: no swirl bends more. Beyond, it would show islands of the background, which look like puffs of smoke. 示意
/** Bent light is gathered in some places and missing in others: thin bright and dark lines, as in the shadow of hot air on a wall. Without them nobody sees hot
 * air before a white hull or bare concrete. This much brighter or darker at most; no colour of its own. 示意 */
const LINES=.2;
const PATTERN=128,FINE=1/2.6,COARSE=1/7; // the pattern repeats after this many metres: its smallest swirls are 0.08 and 0.22 m. 示意
const DRIFT={apu:5,engine:8};  // metres per second at which swirls are seen to go, 示意: the real speed would only flicker

const VERTEX=/*glsl*/`
uniform vec3 uFrom[3],uAlong[3],uBend[3];uniform vec4 uShape[3]; // uShape: length, radius, spread, half
varying vec3 vPos;flat varying int vJet;
void main(){
  // position: share of the length, and a circle around it; both ends are closed.
  int j=vJet=gl_InstanceID;
  if(uShape[j].x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float s=position.x*uShape[j].x;vec3 middle=uFrom[j]+uAlong[j]*s+uBend[j]*(s*s),side=normalize(cross(uAlong[j],vec3(0.,1.,0.))),up=cross(side,uAlong[j]);
  vPos=middle+(side*position.y+up*position.z)*((uShape[j].y+uShape[j].z*s)*1.12)-uAlong[j]*(position.x<=0.?.05:0.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vPos,1.);
  // As far away as the middle of the jet, so that whatever stands before that hides it, and what stands behind does not.
  vec4 m=projectionMatrix*modelViewMatrix*vec4(middle,1.);
  gl_Position.z=m.w>1.?m.z/m.w*gl_Position.w:-.9999*gl_Position.w;
}`;
const FRAGMENT=/*glsl*/`
uniform vec3 uFrom[3],uAlong[3],uBend[3],uEye,uRight,uUp,uAhead;uniform vec4 uShape[3],uDrift[3],uPart;uniform float uAngle[3],uKept; // uKept: share of the shimmer that is left, less at night
uniform vec2 uPerRadian,uInPicture,uPoint,uDepthRange;uniform sampler2D uPicture,uSwirls;uniform highp sampler2D uDepth;
varying vec3 vPos;flat varying int vJet;
// Metres of depth in the small picture, and how far light bent at a depth of dist still goes: nothing that touches the hot air
// is displaced, however much the light is bent, and the hull a few metres behind it hardly; the horizon is.
float farOf(vec2 at){float d=texture2D(uDepth,at).r*2.-1.,n=uDepthRange.x,f=uDepthRange.y;return 2.*n*f/(f+n-d*(f-n));}
float roomAt(vec2 at,float dist){float f=farOf(at);return max(0.,1.-dist/f)*smoothstep(.4,5.,f-dist);}
void main(){
  vec3 from=uFrom[vJet]-uEye,along=uAlong[vJet],bend=uBend[vJet],ray=normalize(vPos-uEye);vec4 shape=uShape[vJet];
  // Where the line of sight comes nearest to the jet, once for a straight jet and once more for the bent one.
  float same=dot(ray,along),across=max(1.-same*same,.02),s=clamp((same*dot(ray,from)-dot(along,from))/across,0.,shape.x);
  vec3 middle=from+along*s+bend*(s*s);float t=dot(middle,ray),deep=min((shape.y+shape.z*s)/sqrt(across),shape.x*.5);
  vec2 sum=vec2(0.);float most=0.;
  for(int i=-1;i<2;i++){
    vec3 p=ray*max(t+deep*.65*float(i),.3),q=p-from;float at=dot(q,along),k=clamp(at,0.,shape.x);
    vec3 aside=q-along*at-bend*(k*k);float r=length(aside)/(shape.y+shape.z*k),in_=max(0.,1.-r*r);
    float heat=pow(1.+k*k/(shape.w*shape.w),-${(FAINTER/2).toFixed(4)})*in_*sqrt(in_)*smoothstep(-.12,.10,at)*(1.-smoothstep(shape.x*.45,shape.x,at));
    vec2 x=vec2(dot(q,uRight),dot(q,uUp))+float(i)*vec2(1.37,2.11);
    vec2 g=mix(texture2D(uSwirls,x*${FINE.toFixed(5)}-uDrift[vJet].xy).rg,texture2D(uSwirls,x*${COARSE.toFixed(5)}-uDrift[vJet].zw).rg,.25+.5*smoothstep(0.,7.,k));
    sum+=(g*2.-1.)*(heat*(.72+.28*smoothstep(0.,5.,k)));most+=heat;
  }
  // The pattern's usual slope is a third of its range, two layers and three depths: times 2.4 makes the usual angle uAngle.
  vec2 here=(gl_FragCoord.xy-uPart.xy)*uPart.zw,angle=sum*(uAngle[vJet]*2.4);
  angle*=uKept/(1.+length(angle)*${(1/MOST).toFixed(1)});
  // It goes for what is found at the other end too: the edge of the nozzle must not appear a second time beside itself.
  float dist=dot(middle,uAhead),room=roomAt(here,dist);
  // Beside the edge of something near the smooth edge of the main picture stays.
  for(int i=0;i<3;i++)room=min(room,roomAt(here+uPoint*(i==0?vec2(0.,1.3):i==1?vec2(1.1,-.7):vec2(-1.1,-.7)),dist));
  vec2 there=here+angle*uPerRadian*room;
  room=min(room,roomAt(there,dist));there=here+angle*uPerRadian*room;
  if(roomAt(there,dist)<room*.5||any(lessThan(there,vec2(0.)))||any(greaterThan(there,uInPicture)))there=here;
  float points=most*uAngle[vJet]*uKept*uPerRadian.y*room/uPoint.y; // how many points of the picture it moves things by
  // Swirls smaller than a point only blur, a little.
  vec2 soft=uPoint*min(.3+points*.1,.9);
  float lines=1.+clamp((sum.x*.6+sum.y)*uAngle[vJet]*uKept*90.,-1.,1.)*${LINES.toFixed(3)}*smoothstep(.0,.3,most)*smoothstep(.3,2.,dist);
  // Four samples side by side; one that would catch the edge of something nearer is left out, or it would draw a thin line there.
  vec3 c=vec3(0.);float count=0.;
  for(int i=0;i<4;i++){
    vec2 aside=i==0?vec2(.4,1.):i==1?vec2(-1.,.4):i==2?vec2(-.4,-1.):vec2(1.,-.4);
    if(farOf(there+(soft+uPoint)*aside)<dist+.6)continue;
    c+=texture2D(uPicture,there+soft*aside).rgb;count++;
  }
  gl_FragColor=vec4(c/max(count,1.)*lines,count>0.?smoothstep(.2,1.1,points)*smoothstep(.02,.1,room):0.); // the picture holds finished colours
}`;

/** A closed tube around the jet. Its triangles face inwards: the far side is drawn, and it stays when the camera is inside. */
function tube(rings=9,sides=10){
  const position=[],index=[];
  const ring=(x,r)=>{for(let j=0;j<sides;j++){const a=j/sides*2*Math.PI;position.push(x,Math.cos(a)*r,Math.sin(a)*r);}};
  ring(0,0);for(let i=0;i<rings;i++)ring((i/(rings-1))**1.4,1/Math.cos(Math.PI/sides));ring(1,0);
  for(let i=0;i<=rings;i++)for(let j=0;j<sides;j++){const a=i*sides+j,b=i*sides+(j+1)%sides;index.push(a,b,a+sides,b,b+sides,a+sides);}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));g.setIndex(index);g.instanceCount=3;
  return g;
}

/** ship: where the aircraft is, see viewer-pose.mjs. */
export function createHaze({renderer,tier="medium",ship}){
  const logic=createJets(),{jets}=logic,vectors=()=>jets.map(()=>new THREE.Vector3()),fours=()=>jets.map(()=>new THREE.Vector4());
  let seed=4711;const random=()=>(seed=seed*16807%2147483647)/2147483647;
  const pattern=new THREE.DataTexture(swirls(PATTERN,random),PATTERN,PATTERN,THREE.RGFormat);
  pattern.wrapS=pattern.wrapT=THREE.RepeatWrapping;pattern.magFilter=THREE.LinearFilter;pattern.minFilter=THREE.LinearMipmapLinearFilter;pattern.generateMipmaps=true;pattern.needsUpdate=true;
  const u={
    uFrom:{value:jets.map(j=>new THREE.Vector3(...j.source.from))},uAlong:{value:jets.map(j=>new THREE.Vector3(...j.source.along))},uBend:{value:vectors()},
    uShape:{value:fours()},uDrift:{value:fours()},uAngle:{value:new Float32Array(jets.length)},uKept:{value:1},
    uEye:{value:new THREE.Vector3()},uRight:{value:new THREE.Vector3()},uUp:{value:new THREE.Vector3()},uAhead:{value:new THREE.Vector3()},uPart:{value:new THREE.Vector4()},
    uPerRadian:{value:new THREE.Vector2()},uInPicture:{value:new THREE.Vector2()},uPoint:{value:new THREE.Vector2()},uDepthRange:{value:new THREE.Vector2()},
    uPicture:{value:null},uDepth:{value:null},uSwirls:{value:pattern}
  };
  const material=new THREE.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,uniforms:u,transparent:true,depthWrite:false,toneMapped:false});
  const object=new THREE.Mesh(tube(),material);object.name="haze";object.frustumCulled=false;object.matrixAutoUpdate=false;object.renderOrder=BEFORE;object.visible=false;
  const second=new THREE.Camera(),crop=new THREE.Matrix4(),matrix=new THREE.Matrix4(),view=new THREE.Matrix4(),before=new THREE.Matrix4(),rect=[0,0,0,0,0],size=new THREE.Vector2(),drawn=new THREE.Vector2(),scale=[1,1],hidden=[];
  second.matrixAutoUpdate=second.matrixWorldAutoUpdate=false;
  let target=null,on=true,any=false,idle=0,age=Infinity,part=null,triangles=0,calm=1;const ahead=new THREE.Vector3();

  function release(){target?.depthTexture.dispose();target?.dispose();target=null;u.uPicture.value=u.uDepth.value=null;}
  /** Grows when needed, in steps, and stays: a new one for every movement of the camera would cost more than it saves. */
  function allocate(width,height){
    if(target&&target.width>=width&&target.height>=height)return;
    const w=Math.max(target?.width||0,Math.ceil(width*1.15/64)*64),h=Math.max(target?.height||0,Math.ceil(height*1.15/64)*64);
    release();
    target=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
    // Finished colours, made by the very programs of the main picture: three.js would otherwise compile all of them again.
    target.isXRRenderTarget=true;target.texture.colorSpace=THREE.SRGBColorSpace;target.texture.internalFormat="RGBA8";
    target.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
    target.depthTexture.minFilter=target.depthTexture.magFilter=THREE.NearestFilter;
    u.uPicture.value=target.texture;u.uDepth.value=target.depthTexture;
  }
  /** What the jets cover of this picture, or null. view: the camera in the frame of the aircraft. Leaves out what is too far away to be seen shimmering. */
  function place(camera){
    const p=camera.projectionMatrix.elements,e=view.elements,perRadian=size.y*p[5]/2;let shown=false;
    jets.forEach((jet,i)=>{
      const {from,along}=jet.source,k=Math.min(3,jet.length*.4),distance=Math.hypot(from[0]+along[0]*k-e[12],from[1]+along[1]*k-e[13],from[2]+along[2]*k-e[14]);
      const points=jet.angle*u.uKept.value*perRadian*Math.min(1,jet.half/k)**FAINTER*Math.min(1,30/distance)*calm;
      jet.shown=jet.length>0&&points>LEAST_POINTS;shown||=jet.shown;
      u.uAngle.value[i]=jet.angle*calm;u.uBend.value[i].fromArray(jet.bend);u.uShape.value[i].set(jet.shown?jet.length:0,jet.source.radius,jet.source.spread,jet.half);
    });
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(ship.toScene);scale[0]=p[0];scale[1]=p[5];
    if(!shown||!coveredBy(jets,matrix.elements,scale,rect))return null;
    const found=pictureSize(rect,size.x,size.y,SHARES[tier]);
    return found.width>8&&found.height>8?found:null;
  }
  function takePicture(scene,camera){
    const {x,y,width,height,scale:k}=part,w=Math.round(width*k),h=Math.round(height*k);allocate(w,h);
    // The same view, cut down to the part.
    const X=size.x,Y=size.y,cx=(2*x+width)/X-1,cy=(2*y+height)/Y-1;
    crop.makeScale(X/width,Y/height,1).setPosition(-cx*X/width,-cy*Y/height,0);
    // What stands before all the hot air is left out: less to draw, and none of it can smear into the shimmer.
    const near=Math.max(camera.near,rect[4]*.98),far=camera.far;matrix.copy(camera.projectionMatrix);matrix.elements[10]=-(far+near)/(far-near);matrix.elements[14]=-2*far*near/(far-near);
    second.projectionMatrix.multiplyMatrices(crop,matrix);second.projectionMatrixInverse.copy(second.projectionMatrix).invert();
    second.matrixWorld.copy(camera.matrixWorld);second.matrixWorldInverse.copy(camera.matrixWorldInverse);second.layers.mask=camera.layers.mask;
    scene.traverseVisible(o=>{if(o.renderOrder>=BEFORE&&(o.isMesh||o.isPoints))hidden.push(o);});
    for(const o of hidden)o.visible=false;
    const was=renderer.getRenderTarget(),auto=renderer.autoClear,count=renderer.info.render.triangles;
    renderer.setRenderTarget(target);renderer.autoClear=false;renderer.clear(); // all of it: then nothing old has to be fetched
    target.viewport.set(0,0,w,h);renderer.setRenderTarget(target);renderer.render(scene,second);triangles=renderer.info.render.triangles-count;
    target.viewport.set(0,0,target.width,target.height);renderer.setRenderTarget(was);renderer.autoClear=auto;
    for(const o of hidden)o.visible=true;hidden.length=0;
    const px=1/target.width,py=1/target.height,p=camera.projectionMatrix.elements,e=view.elements;
    u.uPart.value.set(x,y,k*px,k*py);u.uPoint.value.set(px,py);u.uInPicture.value.set((w-.5)*px,(h-.5)*py);
    u.uPerRadian.value.set(p[0]*X/2*k*px,p[5]*Y/2*k*py);u.uDepthRange.value.set(near,far);
    u.uEye.value.set(e[12],e[13],e[14]);u.uRight.value.set(e[0],e[1],e[2]);u.uUp.value.set(e[4],e[5],e[6]);u.uAhead.value.set(-e[8],-e[9],-e[10]);
  }
  /** Swirls go with the jet. Two layers at two speeds: they never look the same twice. */
  function drift(dt){
    const e=view.elements,fraction=x=>x-Math.floor(x);
    jets.forEach(({source:{id,along},flow,rush},i)=>{
      const v=DRIFT[id==="apu"?"apu":"engine"]*Math.max(.12,Math.sqrt(Math.min(1.5,flow)))*rush*dt,d=u.uDrift.value[i];
      const x=along[0]*e[0]+along[1]*e[1]+along[2]*e[2],y=along[0]*e[4]+along[1]*e[5]+along[2]*e[6];
      // The coarse layer also climbs and the fine one boils sideways, or the whole would look like a picture that is pulled along.
      d.set(fraction(d.x+(x*v+.35*dt)*FINE),fraction(d.y+(y*v+.5*dt)*FINE),fraction(d.z+(x*v*.6-.2*dt)*COARSE),fraction(d.w+(y*v*.6+.7*dt)*COARSE));
    });
  }
  return {
    object,jets,
    setState(state){logic.setState(state);},
    /**
     * dt in seconds. rain: whether it falls; night: how far the lamps are lit, 0 to 1. Returns true when the shimmer
     * asks for a new picture: not more often than the traffic does, so an aircraft at the stand is drawn no oftener than before.
     */
    update(dt,{rain=0,night=0}={}){
      const had=any;u.uKept.value=keptAt(night);any=logic.update(dt,{rain:rain>0})&&on&&SHARES[tier]>0;idle+=dt;age+=dt;
      if(any!==had){if(!any){release();part=null;}return true;}
      return any&&idle>=(part||calm<1?EVERY:LOOKS);
    },
    /** Call right before the main picture is begun. The one of the background is kept while nothing has changed. */
    prepare(scene,camera){
      renderer.getDrawingBufferSize(size);if(!size.equals(drawn)){drawn.copy(size);release();}
      const dt=Math.min(.1,idle),e=camera.matrixWorld.elements,turned=Math.acos(Math.min(1,-(ahead.x*e[8]+ahead.y*e[9]+ahead.z*e[10])));idle=0;
      ahead.set(-e[8],-e[9],-e[10]);if(dt>0)calm=Math.max(0,Math.min(1,calm+(turned/dt>RUSH?-dt:dt)/FADES_IN));
      view.multiplyMatrices(ship.toShip,camera.matrixWorld);part=any?place(camera):null;object.visible=!!part;
      if(!part)return;
      object.matrix.copy(ship.toScene);object.matrixWorldNeedsUpdate=true;
      drift(dt);
      if(age<(logic.speed>.1?0:KEPT)&&before.equals(matrix)&&target)return;
      before.copy(matrix);age=0;takePicture(scene,camera);
    },
    /** While nobody looks from outside the small picture is given back, and the heat is afterwards what the state says. */
    setActive(active){if(active)logic.settle();else{release();part=null;object.visible=false;}},
    setTier(id){if(SHARES[id]!==SHARES[tier])release();tier=id;},
    /** "Reduced motion" leaves the shimmer out. */
    setAmbientMotion(value){on=value;},
    /** For tests and measurements: the part of the picture and the points drawn a second time. */
    get status(){return {shown:object.visible,part,points:part?Math.round(part.width*part.height*part.scale**2):0,triangles,bytes:target?target.width*target.height*8:0};},
    dispose(){release();pattern.dispose();object.geometry.dispose();material.dispose();}
  };
}
