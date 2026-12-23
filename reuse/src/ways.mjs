// SPDX-License-Identifier: GPL-2.0-only
// The ways of making one picture. All end in a plain texture of the same kind, so that their costs can be compared.
//   plain   as the game does now: flight deck, outside, window glass, everything in one 4-sample picture.
//   reuse   the flight deck comes from a kept picture; the outside is still drawn in the full 4-sample picture.
//   layers  as reuse, and the outside has a smaller picture of its own (3/4 of each side, 2 samples).
//   sharp   as layers, with the kept flight deck and the displays in the full resolution of the screen.
import * as THREE from "three";
import {LAYER} from "./cockpit.mjs";
import {createKeeper,capacity,STRIPS} from "./keeper.mjs";
import {axes} from "./pose.mjs";
export const TILE=32,GUTTER=4,OUTSIDE=.75;
const RAD=Math.PI/180,BLACK=0x000000;

export function createWays({renderer,cockpit,world,eye}){
  const gl=renderer.getContext(),state=renderer.state,properties=renderer.properties,most=gl.getParameter(gl.MAX_SAMPLES);
  const camera=new THREE.PerspectiveCamera(76,1,.015,12),far=new THREE.PerspectiveCamera(76,1,2,60000),strip=new THREE.PerspectiveCamera(76,1,.015,12);
  const clear=(colour,alpha,c=true,d=true)=>{renderer.setClearColor(colour,alpha);renderer.clear(c,d,false);};

  // ---- pictures to draw into
  /** samples 0: a texture. Otherwise drawn with samples and settled into the texture; samples and depth are thrown away. */
  function picture(width,height,samples,depth=true){
    // three.js encodes colours for the screen only when it believes that this is one; so do XR views, hence the flag.
    const mark=t=>{t.isXRRenderTarget=true;t.texture.colorSpace=THREE.SRGBColorSpace;t.texture.internalFormat="RGBA8";return t;},flat=mark(new THREE.WebGLRenderTarget(width,height,{depthBuffer:false,generateMipmaps:false}));
    renderer.initRenderTarget(flat);const flatFrame=properties.get(flat).__webglFramebuffer,frame=gl.createFramebuffer(),rooms=[];let target=mark(new THREE.WebGLRenderTarget(width,height,{depthBuffer:false})),n=Math.min(samples,most);
    const room=(format,at)=>{const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);if(n)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,format,width,height);else gl.renderbufferStorage(gl.RENDERBUFFER,format,width,height);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r);rooms.push(r);};
    state.bindFramebuffer(gl.FRAMEBUFFER,frame);
    if(n)room(gl.RGBA8,gl.COLOR_ATTACHMENT0);else gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,properties.get(flat.texture).__webglTexture,0);
    if(depth)room(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT);
    const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;state.bindFramebuffer(gl.FRAMEBUFFER,null);
    renderer.setRenderTargetFramebuffer(target,frame);
    const p={width,height,samples:n,flat,target,bytes:width*height*(4+(n?n*4:0)+(depth?Math.max(1,n)*4:0)),
      /** Draws the following into it. w, h: only this part. */
      use(w=width,h=height){target.viewport.set(0,0,w,h);target.scissor.set(0,0,w,h);target.scissorTest=w!==width||h!==height;renderer.setRenderTarget(target);gl.invalidateFramebuffer(gl.FRAMEBUFFER,depth?[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]:[gl.COLOR_ATTACHMENT0]);},
      settle(into=flat,w=width,h=height){
        state.bindFramebuffer(gl.FRAMEBUFFER,frame);if(depth)gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
        if(n){ // past the bookkeeping of three.js, and back to what it knows
          state.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,properties.get(into).__webglFramebuffer);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
        }
        renderer.setRenderTarget(null);
      },
      dispose(){gl.deleteFramebuffer(frame);for(const r of rooms)gl.deleteRenderbuffer(r);flat.dispose();target.dispose();}};
    if(!ok&&!gl.isContextLost()){p.dispose();throw new Error("繪圖記憶體不夠");}
    return p;
  }
  function plate(width,height,filter=THREE.LinearFilter){ // a texture that others draw into
    const t=new THREE.WebGLRenderTarget(width,height,{depthBuffer:false,generateMipmaps:false,minFilter:filter,magFilter:filter});t.isXRRenderTarget=true;t.texture.colorSpace=THREE.SRGBColorSpace;t.texture.internalFormat="RGBA8";renderer.initRenderTarget(t);t.bytes=width*height*4;return t;
  }
  const made=new Map(),used=new Set(); // by name: made anew when the size changes
  function room(name,key,make){used.add(name);const o=made.get(name);if(o?.key===key)return o.is;if(o){made.delete(name);[].concat(o.is).forEach(x=>x.dispose());}const is=make();made.set(name,{key,is});return is;}

  // ---- full-screen helpers
  const triangle=new THREE.BufferGeometry();triangle.setAttribute("position",new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  const flatScene=new THREE.Scene(),flatMesh=new THREE.Mesh(triangle);flatMesh.frustumCulled=false;flatScene.add(flatMesh);flatScene.matrixWorldAutoUpdate=false;const nobody=new THREE.Camera();
  const raw=(vertexShader,fragmentShader,uniforms,o={})=>new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:"precision highp float;precision highp int;"+vertexShader,fragmentShader:"precision highp float;precision highp int;precision highp sampler2D;out vec4 color;"+fragmentShader,uniforms,depthTest:false,depthWrite:false,...o});
  const full=material=>{flatMesh.material=material;renderer.render(flatScene,nobody);};
  const copy=raw("in vec3 position;uniform float uDepth;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,uDepth,1.);}","in vec2 vUv;uniform sampler2D uPicture;void main(){color=vec4(texture(uPicture,vUv).rgb,1.);}",{uPicture:{value:null},uDepth:{value:0}});
  const under=copy.clone();under.uniforms={uPicture:{value:null},uDepth:{value:.9999}};under.depthTest=true;under.depthFunc=THREE.LessEqualDepth;
  /** Least and most opaque pixel of each tile, two pixels around it included. */
  const survey=raw("in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}",`uniform sampler2D uPicture;uniform vec2 uInside;
void main(){vec2 at=floor(gl_FragCoord.xy)*${TILE}.+${GUTTER-2}.,most_=uInside+${GUTTER+2}.;float lo=1.,hi=0.;vec2 texel=1./vec2(textureSize(uPicture,0));
for(int y=0;y<${TILE/2+2};y++)for(int x=0;x<${TILE/2+2};x++){float a=textureLod(uPicture,min(at+vec2(x,y)*2.+1.,most_-1.)*texel,0.).a;lo=min(lo,a);hi=max(hi,a);}
color=vec4(lo>.999?1.:0.,hi>.001?1.:0.,0.,1.);}`,{uPicture:{value:null},uInside:{value:new THREE.Vector2()}});

  // ---- the kept picture on the screen: a grid of tiles on a flat plate that turns with the kept direction. That is the exact
  // picture of the plate, no approximation: every corner is projected, and between them the GPU interpolates with perspective.
  const PLATE_VS=`in vec3 position;uniform mat4 uTurn;uniform sampler2D uTiles;uniform vec2 uInside,uWhole,uFirst,uRoom,uTangent;uniform float uDepth;uniform int uWant;out vec2 vAt;
void main(){ivec2 tile=ivec2(position.xy);int corner=int(position.z);vec4 t=texelFetch(uTiles,tile,0);int kind=t.r>.5?0:t.g>.5?1:2;
vec2 at=min((vec2(tile)+vec2(corner&1,corner>>1))*${TILE}.,uInside);if(kind!=uWant||float(tile.x)*${TILE}.>=uInside.x||float(tile.y)*${TILE}.>=uInside.y){gl_Position=vec4(2.,2.,2.,1.);vAt=vec2(0.);return;}
vAt=at+${GUTTER}.;vec2 q=((at+uFirst)/uWhole*2.-1.)*uTangent;gl_Position=uTurn*vec4(q,-1.,0.);gl_Position.z=uDepth*gl_Position.w;}`;
  // Exact: one pixel is one pixel. Turned: five reads of a Catmull-Rom filter, which keeps print sharper than the plain four neighbours.
  const PLATE_FS=`in vec2 vAt;uniform sampler2D uPicture;uniform vec2 uRoom;
vec4 read(){
#if defined(EXACT)||defined(SOFT)
return texture(uPicture,vAt/uRoom);
#else
vec2 c=floor(vAt-.5)+.5,f=vAt-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=(c+w2/w)/uRoom,a=(c-1.)/uRoom,b=(c+2.)/uRoom;
vec4 s=texture(uPicture,m)*(w.x*w.y);float all=w.x*w.y;s+=texture(uPicture,vec2(m.x,a.y))*(w.x*w0.y);all+=w.x*w0.y;s+=texture(uPicture,vec2(a.x,m.y))*(w0.x*w.y);all+=w0.x*w.y;
s+=texture(uPicture,vec2(b.x,m.y))*(w3.x*w.y);all+=w3.x*w.y;s+=texture(uPicture,vec2(m.x,b.y))*(w.x*w3.y);all+=w.x*w3.y;return clamp(s/all,0.,1.);
#endif
}
void main(){vec4 c=read();
#ifdef OPAQUE
c.a=1.;
#else
c.rgb=min(c.rgb,vec3(c.a));
#endif
color=c;}`;
  const shared={uTurn:{value:new THREE.Matrix4()},uTiles:{value:null},uPicture:{value:null},uInside:{value:new THREE.Vector2()},uWhole:{value:new THREE.Vector2()},uFirst:{value:new THREE.Vector2()},uRoom:{value:new THREE.Vector2()},uTangent:{value:new THREE.Vector2()}};
  const plateMaterial=(want,depth,defines,o)=>raw(PLATE_VS,PLATE_FS,{...shared,uWant:{value:want},uDepth:{value:depth}},{defines,depthTest:true,...o});
  const overlay={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,transparent:true};
  const plates={exact:{solid:plateMaterial(0,-1,{EXACT:1,OPAQUE:1},{depthWrite:true}),rim:plateMaterial(1,-1,{EXACT:1},overlay)},turned:{solid:plateMaterial(0,-1,{OPAQUE:1},{depthWrite:true}),rim:plateMaterial(1,-1,{},overlay)},mask:plateMaterial(0,-1,{EXACT:1,OPAQUE:1},{depthWrite:true,colorWrite:false})};
  const grids=new Map();
  function grid(nx,ny){const k=nx+"x"+ny;let g=grids.get(k);if(g)return g;const p=[],ix=[];for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const o=p.length/3;for(let c=0;c<4;c++)p.push(x,y,c);ix.push(o,o+1,o+2,o+2,o+1,o+3);}g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(p),3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix),1));grids.set(k,g);return g;}
  const plateScene=new THREE.Scene(),plateMesh=new THREE.Mesh(triangle);plateMesh.frustumCulled=false;plateScene.add(plateMesh);plateScene.matrixWorldAutoUpdate=false;const turn=new THREE.Matrix4(),kept=new THREE.Matrix4();
  function basis(m,yaw,pitch){const a=axes(yaw,pitch);m.set(a.right[0],a.up[0],a.back[0],0,a.right[1],a.up[1],a.back[1],0,a.right[2],a.up[2],a.back[2],0,0,0,0,1);return m;}
  /** Which strip covers which pixels. Upright pictures are cut across, broad ones from side to side. */
  function stripOf(k,i){const across=k.upright,n=across?k.height:k.width,step=Math.ceil(n/k.strips/TILE)*TILE,from=Math.min(n,i*step),size=Math.max(0,Math.min(n,from+step)-from);return across?{x:0,y:from,w:k.width,h:size}:{x:from,y:0,w:size,h:k.height};}
  function showPlate(k,material,view){
    basis(kept,k.yaw,k.pitch);basis(turn,view.yaw,view.pitch).transpose().multiply(kept);shared.uTurn.value.copy(camera.projectionMatrix).multiply(turn);
    shared.uWhole.value.set(k.width,k.height);shared.uTangent.value.set(k.tx,k.ty);plateMesh.material=material;
    for(let i=0;i<k.strips;i++){const s=stripOf(k,i);if(!s.w||!s.h)continue;const p=k.plates[i];shared.uPicture.value=p.texture;shared.uTiles.value=p.tiles.texture;shared.uRoom.value.set(p.width,p.height);shared.uInside.value.set(s.w,s.h);shared.uFirst.value.set(s.x,s.y);material.uniformsNeedUpdate=true;
      plateMesh.geometry=grid(Math.ceil(p.width/TILE),Math.ceil(p.height/TILE));renderer.render(plateScene,nobody);}
  }

  // ---- parts of a picture
  let where={yaw:0,pitch:0},projected="";
  function aim(view,aspect){
    where=view;for(const c of [camera,far]){c.fov=2*Math.atan(view.ty)/RAD;c.aspect=view.tx/view.ty;c.position.fromArray(eye);basis(c.matrix,view.yaw,view.pitch);c.quaternion.setFromRotationMatrix(c.matrix);c.updateProjectionMatrix();c.updateMatrixWorld();}
  }
  const layers=(c,...list)=>{c.layers.mask=0;for(const l of list)c.layers.enable(l);};
  const range=(a,b)=>gl.depthRange(a,b);
  function deck(c,...list){layers(c,...list);renderer.render(cockpit.scene,c);}
  function outside(){world.look(far);renderer.render(world.scene,far);}
  /** Makes one strip of a kept picture. */
  function makeStrip(k,i,samples=4){
    const s=stripOf(k,i);if(!s.w||!s.h)return;const p=k.plates[i],w=s.w+2*GUTTER,h=s.h+2*GUTTER,work=k.work;
    strip.fov=2*Math.atan(k.ty)/RAD;strip.aspect=k.tx/k.ty;strip.position.fromArray(eye);basis(strip.matrix,k.yaw,k.pitch);strip.quaternion.setFromRotationMatrix(strip.matrix);
    strip.setViewOffset(k.width,k.height,s.x-GUTTER,k.height-(s.y+s.h)-GUTTER,w,h);strip.updateMatrixWorld();
    cockpit.asHoles(true);work.use(w,h);range(0,1);clear(BLACK,0);deck(strip,LAYER.OPAQUE,LAYER.SCREEN);deck(strip,LAYER.GLASS);cockpit.asHoles(false);work.settle(p,w,h);
    survey.uniforms.uPicture.value=p.texture;survey.uniforms.uInside.value.set(s.w,s.h);renderer.setRenderTarget(p.tiles);full(survey);renderer.setRenderTarget(null);
  }
  const keepers=new Map();
  /** Brings the kept picture up to date for this view and tells what to show. */
  function keep(name,view,width,height,{dirty=false,now=false}={}){
    let K=keepers.get(name);if(!K){K={keeper:createKeeper(),turn:0};keepers.set(name,K);}
    if(dirty)K.keeper.dirty(now);
    const plan=K.keeper.frame(view,width,height),[W,H]=capacity(width,height),upright=W<H,key=[W,H].join("x");
    const pw=(upright?W:Math.ceil(W/STRIPS/TILE)*TILE)+2*GUTTER,ph=(upright?Math.ceil(H/STRIPS/TILE)*TILE:H)+2*GUTTER;
    const work=room("work",key,()=>picture(pw,ph,4)),sets=room("plates",key,()=>Array.from({length:2*STRIPS},()=>{const p=plate(pw,ph);p.tiles=plate(Math.ceil(pw/TILE),Math.ceil(ph/TILE),THREE.NearestFilter);const d=p.dispose.bind(p);p.dispose=()=>{p.tiles.dispose();d();};return p;}));
    for(const {picture:k,strip:i} of plan.draw){if(!k.plates){k.upright=upright;K.a||=sets.slice(0,STRIPS);K.b||=sets.slice(STRIPS);k.plates=K.shown===K.a?K.b:K.a;k.work=work;}makeStrip(k,i);}
    if(plan.swap)K.shown=K.keeper.front.plates;
    K.exact=plan.aligned;K.strips=plan.draw.length;return K;
  }
  function forget(name){const K=keepers.get(name);keepers.delete(name);return K;}

  const api={
    near:.1, // share of the depth range that the flight deck gets, as in the game
    camera,far,keepers,made,copy,picture,stripOf,
    /** Everything kept is thrown away; the next picture starts from nothing. */
    fresh(){for(const k of [...keepers.keys()])forget(k);},
    /** way: see above. view: {yaw, pitch, tx, ty}. Returns the texture target that holds the finished picture. */
    draw(way,view,width,height,change={}){
      aim(view);used.clear();cockpit.scene.updateMatrixWorld();if(way==="plain"){
        const p=room("main4",width+"x"+height,()=>picture(width,height,4));p.use();clear(BLACK,1);
        range(0,api.near);deck(camera,LAYER.OPAQUE,LAYER.SCREEN);range(api.near,1);outside();range(0,api.near);deck(camera,LAYER.GLASS);range(0,1);p.settle();return p.flat;
      }
      const K=keep(way==="sharp"?"sharp":"same",view,width,height,change),k=K.keeper.front,plateKind=K.exact?plates.exact:plates.turned;
      if(way==="reuse"){
        const p=room("main4",width+"x"+height,()=>picture(width,height,4));p.use();clear(BLACK,1);
        range(0,1);showPlate(k,plateKind.solid,view);range(.1,.2);deck(camera,LAYER.SCREEN,LAYER.BACK);range(.2,1);outside();range(0,1);showPlate(k,plateKind.rim,view);p.settle();return p.flat;
      }
      const ow=change.outside?.[0]||Math.round(width*OUTSIDE),oh=change.outside?.[1]||Math.round(height*OUTSIDE),o=room("outside",ow+"x"+oh,()=>picture(ow,oh,2)),m=room("main0",width+"x"+height,()=>picture(width,height,0));
      o.use();clear(BLACK,1);range(0,1);showPlate(k,plates.mask,view);range(.2,1);outside();range(0,1);o.settle();
      m.use();clear(BLACK,1);showPlate(k,plateKind.solid,view);range(.1,.2);deck(camera,LAYER.SCREEN,LAYER.BACK);range(0,1);under.uniforms.uPicture.value=o.flat.texture;full(under);showPlate(k,plateKind.rim,view);m.settle();return m.flat;
    },
    /** For comparison only: the plain filter of four neighbours while the head turns. */
    soft(on){for(const m of Object.values(plates.turned)){if(on)m.defines.SOFT=1;else delete m.defines.SOFT;m.needsUpdate=true;}},
    /** A finished picture on the canvas. */
    show(target,width,height){renderer.setRenderTarget(null);renderer.setViewport(0,0,width,height);copy.uniforms.uPicture.value=target.texture;full(copy);},
    /** Waits until the GPU has finished: reads one pixel. */
    wait(target,out=new Uint8Array(4)){state.bindFramebuffer(gl.FRAMEBUFFER,properties.get(target).__webglFramebuffer);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out);state.bindFramebuffer(gl.FRAMEBUFFER,null);return out;},
    read(target,x,y,w,h){const d=new Uint8Array(w*h*4);state.bindFramebuffer(gl.FRAMEBUFFER,properties.get(target).__webglFramebuffer);gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,d);state.bindFramebuffer(gl.FRAMEBUFFER,null);return d;},
    /** Bytes of the pictures that the last way needed. */
    get bytes(){let n=0;for(const [name,{is}] of made)if(used.has(name))for(const x of [].concat(is))n+=(x.bytes||0)+(x.tiles?.bytes||0);return n;},
    drop(){api.fresh();for(const {is} of made.values())[].concat(is).forEach(x=>x.dispose());made.clear();}
  };
  return api;
}
