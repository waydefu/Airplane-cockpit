// SPDX-License-Identifier: GPL-2.0-only
// 按鍵行程、旋鈕轉動、告示燈、FCU 數字窗、面板背光與震動。
// 效能作法：同材質的活動部件在載入時併成一個 mesh（每材質 1 次繪製），
// 動作只改寫該部件的頂點；熄滅的燈不佔繪製；背光與泛光在頂點著色器計算，不增加燈光或貼圖。
import * as THREE from "three";
import {controlById} from "./controls.mjs";
import {COLORS} from "./displays-pen-logic.mjs";
import {CONTROL_MOTION,NUDGE_DEG,PRESS_HOLD,FCU_PARTS,KNOWN_LAMPS,GLYPHS,SEGMENTS,FCU_GLASS,DIGIT_WINDOWS,
  ownerOf,standsStill,axisFor,rotationInto,approach,encoderTurn,lampOn,lampTest,fcuDigits,digitPositions,writeDigitUvs,
  isLampUv,isUnlitLabelUv,splitLampTriangles,hapticFor,lampLevels,HAPTIC_SELECT,HAPTIC_GAP} from "./feedback-logic.mjs";

const DISPLAY=/\.screen\d?$|_screen$|^dcduScreen/;
const PRESS_TAU=.02,TURN_TAU={knob:.05,dimmer:.05,switch:.03,encoder:.045,lever:.1,handle:.1},NUDGE_TAU=.03;
const nameOf=o=>{for(let p=o;p;p=p.parent)if(p.userData?.sourceName)return p.userData.sourceName;return o.name||"";};
const isStatic=o=>{for(let p=o;p;p=p.parent)if(p.userData?.static||/^static:/.test(p.userData?.sourceName||p.name||""))return true;return false;};
const annunciatorGroup=o=>{for(let p=o;p;p=p.parent)if(p.userData?.group==="annunciators")return true;return false;};
const sameImage=(a,b)=>!!a&&!!b&&(a===b||a.source===b.source);

/** 同材質部件合併後的動態 mesh。頂點座標是世界座標。 */
class PartPool {
  constructor(material,lamp){this.material=material;this.lamp=lamp;this.parts=[];this.mesh=null;}
  add(name,source,motion){this.parts.push({name,source,motion,start:0,count:0,visible:!this.lamp,range:{start:0,count:0}});}
  build(parent){
    let vertices=0,indices=0;
    for(const p of this.parts){
      const g=p.source.geometry;p.start=vertices;p.count=g.attributes.position.count;
      vertices+=p.count;indices+=g.index?g.index.count:p.count;
    }
    this.base=new Float32Array(vertices*3);this.normals=this.lamp?null:new Float32Array(vertices*3);
    const uv=new Float32Array(vertices*2),index=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
    const v=new THREE.Vector3(),inverse=new THREE.Matrix4().copy(parent.matrixWorld).invert(),m=new THREE.Matrix4(),nm=new THREE.Matrix3();
    // materials.mjs 的烘焙表面資料（遮蔽、窗光、粗糙度）隨頂點一起合併
    const surface=this.lamp?[]:["surfaceA","surfaceB"].filter(name=>this.parts.every(p=>p.source.geometry.attributes[name])).map(name=>({name,data:new Uint8Array(vertices*4)}));
    let k=0;
    for(const p of this.parts){
      const g=p.source.geometry,pos=g.attributes.position,nor=g.attributes.normal,tex=g.attributes.uv;
      m.multiplyMatrices(inverse,p.source.matrixWorld);nm.getNormalMatrix(m);
      for(let i=0;i<p.count;i++){
        const o=(p.start+i)*3;
        v.fromBufferAttribute(pos,i).applyMatrix4(m);this.base[o]=v.x;this.base[o+1]=v.y;this.base[o+2]=v.z;
        if(this.normals&&nor){v.fromBufferAttribute(nor,i).applyMatrix3(nm).normalize();this.normals[o]=v.x;this.normals[o+1]=v.y;this.normals[o+2]=v.z;}
        if(tex){uv[(p.start+i)*2]=tex.getX(i);uv[(p.start+i)*2+1]=tex.getY(i);}
      }
      for(const s of surface)s.data.set(g.attributes[s.name].array,p.start*4);
      const n=g.index?g.index.count:p.count;
      for(let i=0;i<n;i++)index[k++]=p.start+(g.index?g.index.getX(i):i);
      p.source.visible=false;
    }
    const geometry=new THREE.BufferGeometry();
    this.position=new THREE.BufferAttribute(this.base.slice(),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position",this.position);
    if(this.normals){this.normal=new THREE.BufferAttribute(this.normals.slice(),3).setUsage(THREE.DynamicDrawUsage);geometry.setAttribute("normal",this.normal);}
    geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    for(const s of surface)geometry.setAttribute(s.name,new THREE.BufferAttribute(s.data,4,true));
    geometry.setIndex(new THREE.BufferAttribute(index,1));
    this.mesh=new THREE.Mesh(geometry,this.material);
    this.mesh.name=(this.lamp?"feedback:lamps:":"feedback:parts:")+(this.material.name||"");
    // 分布於整個駕駛艙，剔除沒有意義；點選交給原節點與 hitbox。
    this.mesh.frustumCulled=false;this.mesh.raycast=()=>{};
    this.mesh.matrixAutoUpdate=false;
    parent.add(this.mesh);
    if(this.lamp)for(const p of this.parts)this.write(p);
    this.refreshVisibility();
  }
  refreshVisibility(){
    let any=false;for(const p of this.parts)if(p.visible){any=true;break;}
    this.mesh.visible=any;
  }
  touch(attribute,part){
    const ranges=attribute.updateRanges,r=part.range;
    // three 合併範圍時會改寫物件，因此每次都重設，且同一物件只放一次。
    r.start=part.start*3;r.count=part.count*3;
    if(!ranges.includes(r))ranges.push(r);
    attribute.needsUpdate=true;
  }
  /** 依部件的行程與角度重寫頂點；隱藏的燈收縮成一點（退化三角形，不產生像素）。 */
  write(part){
    const a=part.start*3,b=a+part.count*3,src=this.base,dst=this.position.array,m=part.motion;
    if(!part.visible){for(let i=a;i<b;i+=3){dst[i]=src[a];dst[i+1]=src[a+1];dst[i+2]=src[a+2];}}
    else if(!m)for(let i=a;i<b;i++)dst[i]=src[i];
    else{
      const r=m.matrix,p=m.pivot,dx=m.push[0]*m.travel*m.depth,dy=m.push[1]*m.travel*m.depth,dz=m.push[2]*m.travel*m.depth;
      const px=p[0],py=p[1],pz=p[2];
      for(let i=a;i<b;i+=3){
        const x=src[i]-px,y=src[i+1]-py,z=src[i+2]-pz;
        dst[i]=r[0]*x+r[1]*y+r[2]*z+px+dx;dst[i+1]=r[3]*x+r[4]*y+r[5]*z+py+dy;dst[i+2]=r[6]*x+r[7]*y+r[8]*z+pz+dz;
      }
      if(this.normals&&m.angle!==m.normalAngle){
        const n=this.normals,q=this.normal.array;
        for(let i=a;i<b;i+=3){const x=n[i],y=n[i+1],z=n[i+2];q[i]=r[0]*x+r[1]*y+r[2]*z;q[i+1]=r[3]*x+r[4]*y+r[5]*z;q[i+2]=r[6]*x+r[7]*y+r[8]*z;}
        // 位置與法線各需自己的範圍物件。
        const rn=part.normalRange||={start:0,count:0};rn.start=a;rn.count=b-a;
        if(!this.normal.updateRanges.includes(rn))this.normal.updateRanges.push(rn);
        this.normal.needsUpdate=true;
      }
    }
    this.touch(this.position,part);
  }
  dispose(){
    this.mesh?.parent?.remove(this.mesh);this.mesh?.geometry.dispose();
    for(const p of this.parts)p.source.visible=true;
    if(this.lamp)this.material.dispose();
  }
}

/** 在既有材質加入燈光項：頂點計算、片段只多一次乘加。所有材質共用同一組 uniform。 */
function lightMaterial(material,uniforms,label){
  if(material.userData.cockpitLamps)return;
  material.userData.cockpitLamps=true;
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.onBeforeCompile=function(shader,renderer){
    previous?.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace("#include <common>",`#include <common>
uniform vec3 uCkFlood,uCkPedestal,uCkDome,uCkPanel,uCkOverhead;varying vec3 vCkLamp;`)
      .replace("#include <project_vertex>",`#include <project_vertex>
{
vec3 p=(modelMatrix*vec4(transformed,1.)).xyz,n=normalize(mat3(modelMatrix)*objectNormal),d;
// 遮光罩下緣的燈管：只照主儀表板
d=vec3(-.50,.345,clamp(p.z,-.72,.72))-p;float r=length(d);
vCkLamp=uCkFlood*(max(dot(n,d)/max(r,1e-3),0.)*.6+.4)*step(p.x,-.36)*step(p.y,.36)*max(n.x,0.)/(1.+r*r*22.);
// 頂部朝中央操縱台的聚光
d=vec3(.51,1.10,0.)-p;r=length(d);d/=r;
vCkLamp+=uCkPedestal*max(dot(n,d),0.)*smoothstep(.86,.97,dot(d,vec3(.33035,.94386,0.)))/(1.+r*r*.45);
// 頂燈：後方天花板
d=vec3(.64,1.24,0.)-p;r=length(d);
vCkLamp+=uCkDome*(max(dot(n,d)/r,0.)*.8+.2)/(1.+r*r*.5);
${label?"vCkLamp+=p.y>.8?uCkOverhead:uCkPanel;":""}
}`);
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vCkLamp;")
      .replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vCkLamp;");
  };
  material.customProgramCacheKey=function(){return (key?.call(this)||"")+(label?"|ck-label":"|ck");};
  material.needsUpdate=true;
}

function digitTexture(){
  const w=32,h=48,canvas=document.createElement("canvas");canvas.width=w*GLYPHS.length;canvas.height=h;
  const c=canvas.getContext("2d");if(!c)return null;
  c.fillStyle="#030303";c.fillRect(0,0,canvas.width,h);
  const t=4.6,l=6,r=26,top=4,mid=24,bottom=44;
  // [x0,y0,x1,y1]：橫段與直段，兩端削尖
  const bars={a:[l,top,r,top],g:[l,mid,r,mid],d:[l,bottom,r,bottom],f:[l,top,l,mid],b:[r,top,r,mid],e:[l,mid,l,bottom],c:[r,mid,r,bottom]};
  [...GLYPHS].forEach((glyph,i)=>{
    // 不亮的筆畫也隱約看得到，和真的七段顯示一樣。
    if(glyph!=="_")for(const s of [..."abcdefg"].sort((p,q)=>SEGMENTS[glyph].includes(p)-SEGMENTS[glyph].includes(q))){
      c.fillStyle=SEGMENTS[glyph].includes(s)?COLORS.segment:"#1c1608";
      const [x0,y0,x1,y1]=bars[s],e=t/2,g=.7,x=i*w;c.beginPath();
      if(y0===y1){c.moveTo(x+x0+g,y0);c.lineTo(x+x0+e+g,y0-e);c.lineTo(x+x1-e-g,y0-e);c.lineTo(x+x1-g,y0);c.lineTo(x+x1-e-g,y0+e);c.lineTo(x+x0+e+g,y0+e);}
      else{c.moveTo(x+x0,y0+g);c.lineTo(x+x0+e,y0+e+g);c.lineTo(x+x0+e,y1-e-g);c.lineTo(x+x0,y1-g);c.lineTo(x+x0-e,y1-e-g);c.lineTo(x+x0-e,y0+e+g);}
      c.closePath();c.fill();
    }
  });
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

export function createFeedback({model,meta,getState}){
  model.updateMatrixWorld(true);
  const uniforms={uCkFlood:{value:new THREE.Color(0)},uCkPedestal:{value:new THREE.Color(0)},uCkDome:{value:new THREE.Color(0)},
    uCkPanel:{value:new THREE.Color(0)},uCkOverhead:{value:new THREE.Color(0)}};
  // 顏色取自 XML 的 backlighting emission（線性值），亮度為視覺調整。
  const TINT={uCkFlood:[1,.93,.8],uCkPedestal:[1,.95,.86],uCkDome:[1,.96,.88],uCkPanel:[1,.725,.259],uCkOverhead:[1,.824,.518]};
  const setUniform=(key,level)=>{const t=TINT[key];uniforms[key].value.setRGB(t[0]*level,t[1]*level,t[2]*level);};
  const motions=new Map(),active=[],pools=new Map(),lampPools=[],staticLamps=[],lampMaterials=new Map(),bulbs=new Set(),levels={},options={isNight:false,panel:null,flood:null};
  let dirty=true,haptics=true,disposed=false,digits=null,lastTest=null;

  for(const [id,spec] of Object.entries(CONTROL_MOTION)){
    const axis=axisFor(id,meta);if(!axis)continue;
    motions.set(id,{id,spec,pivot:axis.pivot,axis:axis.direction,push:spec.push||axis.direction,travel:spec.travel||(spec.kind==="encoder"?.0012:0),
      depth:0,hold:0,angle:0,target:0,offset:0,normalAngle:0,matrix:rotationInto(new Float32Array(9),axis.direction,0),pressedAt:-1,running:false,members:[]});
  }

  // 蒐集活動部件
  const nodes=[];
  model.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position)nodes.push(o);});
  const dynamicNodes=nodes.filter(o=>!isStatic(o));
  // 最佳化模型只保留活動部件為獨立節點，全部併批；原始模型有上千節點時只併控制器相關部件。
  const optimized=dynamicNodes.length<nodes.length||dynamicNodes.length<500;
  const legendNode=nodes.find(o=>KNOWN_LAMPS.includes(nameOf(o))),labelNode=nodes.find(o=>/ModeKnb\.mark$/.test(nameOf(o)));
  const atlas=legendNode?.material.map||null,labelMap=labelNode?.material.map||null;
  const uvReader=o=>{
    const a=o.geometry.attributes.uv,map=o.material.map,v=new THREE.Vector2();
    if(map?.matrixAutoUpdate)map.updateMatrix();
    return (i,out)=>{v.fromBufferAttribute(a,i);if(map)v.applyMatrix3(map.matrix);out[0]=v.x;out[1]=v.y;return out;};
  };
  // 圖集若被重新排版，依貼圖座標判斷燈號就不可靠：先用已知燈號校驗。
  const calibrated=!!atlas&&!!legendNode.geometry.attributes.uv&&(()=>{const read=uvReader(legendNode),t=[0,0];for(let i=0;i<legendNode.geometry.attributes.uv.count;i++){read(i,t);if(!isLampUv(t[0],t[1]))return false;}return true;})();
  const allLampUv=o=>{
    if(!calibrated||!o.geometry.attributes.uv||!sameImage(o.material.map,atlas))return false;
    const read=uvReader(o),t=[0,0],n=o.geometry.attributes.uv.count;
    for(let i=0;i<n;i++){read(i,t);if(!isLampUv(t[0],t[1]))return false;}return true;
  };
  const lampMaterial=source=>{
    const id=source.map?.source?.uuid||source.uuid;
    let m=lampMaterials.get(id);
    if(!m){
      m=new THREE.MeshBasicMaterial({map:source.map,toneMapped:false,alphaTest:source.alphaTest||0,side:source.side,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-120});
      m.name="lamp";m.userData.fcu=!sameImage(source.map,atlas);lampMaterials.set(id,m);
    }
    return m;
  };
  const poolFor=(material,lamp)=>{
    const m=lamp?lampMaterial(material):material;
    let pool=pools.get(m);if(!pool){pool=new PartPool(m,lamp);pools.set(m,pool);if(lamp)lampPools.push(pool);}
    return pool;
  };
  const isBlack=m=>m.color&&m.color.r+m.color.g+m.color.b<.05;
  // 只有在未模擬的條件成立時才會出現的部件（ATC FAIL、EMER CANC 亮面等）：隱藏，也省下繪製。
  const hidden=[],hide=o=>{o.visible=false;hidden.push(o);};
  for(const o of dynamicNodes){
    const name=nameOf(o),material=o.material;
    if(/_lit(?:\.|$)/.test(name)){hide(o);continue;}
    if(Array.isArray(material)||material.transparent||DISPLAY.test(name)||material.isMeshBasicMaterial||/^hitbox:/.test(o.name))continue;
    const owner=ownerOf(name),fcu=FCU_PARTS.includes(name),lamp=fcu||KNOWN_LAMPS.includes(name)||(!isBlack(material)&&allLampUv(o));
    if(!owner&&!lamp&&!optimized)continue;
    const motion=!standsStill(name)&&motions.get(owner)||null;
    poolFor(material,lamp).add(name,o,motion);
  }
  for(const pool of pools.values()){
    pool.build(model);
    for(const part of pool.parts)part.motion?.members.push([pool,part]);
  }
  // 靜態合併 mesh 內的燈號三角形拆成獨立索引（共用頂點），平時不繪製，只在 ANN LT TEST 顯示。
  if(calibrated)for(const o of nodes){
    if(!isStatic(o)||Array.isArray(o.material)||!o.geometry.index||!o.geometry.attributes.uv||!sameImage(o.material.map,atlas)||isBlack(o.material))continue;
    const index=o.geometry.index,{lamp,rest}=splitLampTriangles(index.array,uvReader(o));
    if(!lamp.length)continue;
    const Type=index.array.constructor,geometry=new THREE.BufferGeometry();
    for(const key of ["position","uv"])geometry.setAttribute(key,o.geometry.attributes[key]);
    geometry.setIndex(new THREE.BufferAttribute(new Type(lamp),1));
    geometry.boundingSphere=o.geometry.boundingSphere;geometry.boundingBox=o.geometry.boundingBox;
    const mesh=new THREE.Mesh(geometry,lampMaterial(o.material));
    mesh.name="feedback:static-lamps";mesh.visible=false;mesh.raycast=()=>{};
    mesh.position.copy(o.position);mesh.quaternion.copy(o.quaternion);mesh.scale.copy(o.scale);
    o.geometry.setIndex(new THREE.BufferAttribute(new Type(rest),1));
    if(!rest.length)o.visible=false;
    o.parent.add(mesh);staticLamps.push(mesh);
  }

  for(const o of nodes){
    if(!isStatic(o))continue;
    if(annunciatorGroup(o)&&sameImage(o.material.map,atlas)&&calibrated){hide(o);continue;}
    if(!sameImage(o.material.map,labelMap)||!o.geometry.index||!o.geometry.attributes.uv)continue;
    const {lamp,rest}=splitLampTriangles(o.geometry.index.array,uvReader(o),isUnlitLabelUv);
    if(lamp.length)o.geometry.setIndex(new THREE.BufferAttribute(new o.geometry.index.array.constructor(rest),1));
  }

  // 面板背光、泛光、頂燈
  const materials=new Set();
  model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))materials.add(m);});
  for(const m of materials){
    if(!(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)||m.transparent)continue;
    if(/cpit_lamp/.test(m.name)){bulbs.add(m);continue;}
    if(/^(?:inop|hud)/i.test(m.name))continue; // HUD 未實作，夜間不讓它的佔位圖被照亮
    lightMaterial(m,uniforms,sameImage(m.map,labelMap)&&!/visor/.test(m.name));
  }

  // FCU 數字：一個 mesh、一次繪製；改數字只更新 352 bytes 的 UV
  const texture=digitTexture();
  if(texture){
    const geometry=new THREE.BufferGeometry(),index=new Uint16Array(72); // the last square, drawn first, is the glass
    for(let i=0;i<12;i++){const v=(11-i)*4;index.set([v,v+2,v+1,v+1,v+2,v+3],i*6);}
    geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array([...digitPositions(),...FCU_GLASS]),3));
    const clear=(GLYPHS.indexOf("_")+.5)/GLYPHS.length,uv=new THREE.BufferAttribute(new Float32Array(96).fill(clear,88),2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("uv",uv);geometry.setIndex(new THREE.BufferAttribute(index,1));
    digits=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-120}));
    digits.material.name="figures";digits.material.userData.fcu=true;
    digits.name="feedback:fcu-digits";digits.visible=false;digits.raycast=()=>{};digits.userData={uv,text:""};
    model.add(digits);
  }

  const activate=m=>{if(!m.running){m.running=true;active.push(m);}};
  const clock=()=>performance.now();
  function pulse(m){m.hold=PRESS_HOLD;m.pressedAt=clock();activate(m);}
  let vibrated=-HAPTIC_GAP;
  function vibrate(pattern){
    if(!haptics||clock()-vibrated<HAPTIC_GAP)return;
    if(!pattern||typeof navigator==="undefined"||typeof navigator.vibrate!=="function")return;
    vibrated=clock();
    try{navigator.vibrate(pattern);}catch{/* 部分瀏覽器會拒絕，忽略 */}
  }
  function press(id,dir=1){
    if(disposed)return false;
    const m=motions.get(id);if(!m)return false;
    if(m.spec.nudge){m.offset=(dir<0?-1:1)*m.spec.nudge*NUDGE_DEG;pulse(m);}
    else if(m.held){m.held=false;m.pressedAt=clock();activate(m);} // it is down already and only has to come up
    else if(m.spec.kind==="button"||m.spec.kind==="encoder")pulse(m);
    else m.pressedAt=clock();
    vibrate(hapticFor(id));
    return true;
  }
  /** 手指按住時凹下並停住；放開或取消時彈回。 */
  function hold(id,on){
    const m=motions.get(id);if(disposed||m?.spec.kind!=="button"||!!m.held===on)return;
    m.held=on;activate(m);
  }
  const known={speed:null,heading:null,altitude:null,buttons:new Map()};
  function applyLevels(state){
    lampLevels(state,options,levels);
    setUniform("uCkPanel",levels.panel*1.15);setUniform("uCkOverhead",levels.overhead*1.15);
    setUniform("uCkFlood",levels.flood*2.2);setUniform("uCkPedestal",levels.pedestalFlood*2.2);setUniform("uCkDome",levels.dome*1.5);
    for(const m of bulbs)m.emissive?.setRGB(levels.dome,levels.dome*.95,levels.dome*.85);
    for(const m of lampMaterials.values())m.color.setScalar(m.userData.fcu?1:levels.annunciator);
  }
  function sync(state,initial=false){
    if(disposed||!state)return false;
    for(const m of motions.values()){
      const control=controlById(m.id),field=control.target;
      if(field){
        if(known[field]!==null&&known[field]!==state[field]&&!initial){m.target+=encoderTurn(field,known[field],state[field]);activate(m);}
        known[field]=state[field];
      }else if(m.spec.angle&&!m.spec.nudge){
        const target=m.spec.angle(state);
        if(target!==m.target){m.target=target;if(initial)m.angle=target;activate(m);}
      }else if(control.active){
        // HTML 控制面板操作沒有經過 press()：狀態變了也讓實體按鍵動一下。
        // 由系統造成的變化（斷電、APU 停車、啟動完成）除外：沒有人按它，不應自己動。
        const value=control.active(state),before=known.buttons.get(m.id),bySystem=!value&&control.releasedBySystem?.(state);
        if(!initial&&before!==undefined&&before!==value&&clock()-m.pressedAt>400&&!bySystem)pulse(m);
        known.buttons.set(m.id,value);
      }
    }
    let changed=false;
    for(const pool of lampPools){
      let any=false;
      for(const p of pool.parts){const on=lampOn(p.name,state);if(on!==p.visible){p.visible=on;pool.write(p);any=true;}}
      if(any){pool.refreshVisibility();changed=true;}
    }
    const test=lampTest(state);
    if(test!==lastTest){lastTest=test;for(const m of staticLamps)m.visible=test;changed=true;}
    if(digits){
      const text=fcuDigits(state);
      if(text!==digits.userData.text){
        digits.userData.text=text;digits.visible=text.trim()!=="";changed=true;
        if(writeDigitUvs(digits.userData.uv.array,text))digits.userData.uv.needsUpdate=true;
      }
    }
    const before=levels.panel+"|"+levels.overhead+"|"+levels.flood+"|"+levels.pedestalFlood+"|"+levels.dome+"|"+levels.annunciator;
    applyLevels(state);
    if(before!==levels.panel+"|"+levels.overhead+"|"+levels.flood+"|"+levels.pedestalFlood+"|"+levels.dome+"|"+levels.annunciator)changed=true;
    if(changed)dirty=true;
    return changed||active.length>0;
  }
  function update(dt){
    if(disposed)return false;
    let needs=dirty;dirty=false;
    // 分頁切回時 dt 可能很大；夾住即可，趨近函式本身不受幀率影響。
    const step=Math.min(Math.max(dt||0,0),.1);
    for(let i=active.length-1;i>=0;i--){
      const m=active[i],tau=m.spec.nudge?NUDGE_TAU:TURN_TAU[m.spec.kind]||.04;
      m.hold=Math.max(0,m.hold-step);
      const down=m.held||m.hold>0?1:0;m.depth=approach(m.depth,down,step,PRESS_TAU,.004);
      const goal=m.target+(m.hold>0?m.offset:0);
      const angle=approach(m.angle,goal,step,tau,.05);
      m.angle=angle;
      if(m.angle!==m.normalAngle)rotationInto(m.matrix,m.axis,m.angle);
      for(const member of m.members)member[0].write(member[1]);
      m.normalAngle=m.angle;
      needs=true;
      if(m.hold===0&&m.depth===down&&m.angle===goal){m.running=false;active[i]=active[active.length-1];active.pop();}
    }
    return needs;
  }
  const state0=getState?.();
  if(state0){sync(state0,true);}
  // 初始角度直接到位，不播動畫
  for(const m of active){rotationInto(m.matrix,m.axis,m.angle);for(const [pool,part] of m.members)pool.write(part);m.normalAngle=m.angle;m.running=false;}
  active.length=0;dirty=true;
  const relight=()=>{const s=getState?.();if(s)applyLevels(s);dirty=true;};
  return {
    press,hold,sync:state=>sync(state),update,
    /** 選取控制器時的一次短震動。 */
    selected(){vibrate(HAPTIC_SELECT);},
    setNight(value){if(options.isNight===!!value)return;options.isNight=!!value;relight();},
    /** UI 滑桿覆寫（0–1）；傳 null 則回到駕駛艙旋鈕（state.lights）的位置。沒有電源時仍不會亮。 */
    setLighting({panel,flood}={}){
      const clean=v=>v===null?null:Number.isFinite(v)?Math.min(1,Math.max(0,v)):undefined;
      const p=clean(panel),f=clean(flood);if(p!==undefined)options.panel=p;if(f!==undefined)options.flood=f;relight();
    },
    /** 目前的燈光亮度（0–1）；唯讀，重複使用同一物件。 */
    getLevels:()=>levels,
    setHaptics(value){haptics=!!value;},
    get info(){return {pools:pools.size,parts:[...pools.values()].reduce((n,p)=>n+p.parts.length,0),staticLampMeshes:staticLamps.length,atlasCalibrated:calibrated,
      controls:motions.size,fallbackAxes:Object.keys(CONTROL_MOTION).filter(id=>CONTROL_MOTION[id].kind!=="button"&&axisFor(id,meta)?.fallback!==false),windows:DIGIT_WINDOWS.length};},
    dispose(){
      if(disposed)return;disposed=true;active.length=0;
      for(const pool of pools.values())pool.dispose();
      for(const o of hidden)o.visible=true;
      for(const m of staticLamps){m.parent?.remove(m);m.geometry.dispose();}
      for(const m of lampMaterials.values())m.dispose();
      if(digits){digits.parent?.remove(digits);digits.geometry.dispose();digits.material.map.dispose();digits.material.dispose();}
    }
  };
}
