// SPDX-License-Identifier: GPL-2.0-only
// Decodes KTX2 pictures, alone or inside a GLB model, and gives them to the GPU one per frame, so that pictures arriving
// late never cause a jerk. One decoder serves cockpit, scenery and everything outside. Pixels stay on the GPU only, see
// gpu-only.mjs, and picture-levels.mjs says when the large mipmaps are wanted.
import {LinearMipmapLinearFilter,LoadingManager} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {decoderAddress} from "./library-hosts.mjs";
import {unpackGlb} from "./ktx2-logic.mjs";
import {dropUploaded} from "./gpu-only.mjs";
import {createPictureLevels} from "./picture-levels.mjs";
import {easedLevel,largeSide,levelsBetween} from "./picture-levels-logic.mjs";
// The transcoder comes from the source that worked when code.mjs fetched it.
const TRANSCODER=new LoadingManager().setURLModifier(decoderAddress);
const SILENT_S=30; // a decoder that has not finished any picture for this long never will
// A hidden page gets no animation frames, but its downloads go on.
const nextFrame=()=>new Promise(resolve=>{
  const done=()=>{cancelAnimationFrame(frame);clearTimeout(timer);resolve();};
  const frame=requestAnimationFrame(done),timer=setTimeout(done,250);
});

const NO_LIMIT=-1000; // what WebGL starts with for the finest mipmap that may be read

/** onChange(): a picture in use looks different, so draw. onFail, onDone: see picture-levels.mjs. */
export function createTextures({renderer,workers,onChange=()=>{},onFail,onDone}){
  const loader=new KTX2Loader(TRANSCODER).setWorkerLimit(workers).detectSupport(renderer);
  let turn=Promise.resolve(),disposed=false;
  // A decoder that dies does not report it, so the loading screen would wait for ever. The seconds are counted one by one,
  // because a page put to sleep must not find its time used up when it wakes. The model loader calls parse() as well.
  const open=new Set(),decode=loader.parse.bind(loader);let seconds=0,timer=0;
  function settle(entry){open.delete(entry);seconds=0;if(!open.size){clearInterval(timer);timer=0;}}
  function watch(){if(++seconds<SILENT_S)return;const error=new Error("圖片解碼程式沒有回應");for(const entry of [...open]){settle(entry);entry.reject(error);}}
  loader.parse=(buffer,resolve,reject)=>{
    const entry={reject};open.add(entry);if(!disposed)timer||=setInterval(watch,1000);
    const once=run=>value=>{if(open.has(entry)){settle(entry);run(value);}};
    decode(buffer,once(resolve),once(reject));
  };
  const parse=bytes=>new Promise((resolve,reject)=>loader.parse(bytes.slice().buffer,resolve,reject)); // the worker takes its copy away
  /** Uploads that wait here come one per frame. change() may prepare the texture in the same step. */
  function upload(texture,change){
    return turn=turn.catch(()=>{}).then(nextFrame).then(()=>{
      if(disposed)throw new DOMException("disposed","AbortError");
      change?.();if(texture){renderer.initTexture(texture);dropUploaded([texture]);}
    });
  }
  /**
   * Gives textures in use (several may share one picture) the mipmaps of `picture`. The size of a texture on the GPU is
   * fixed, so it is made anew; nothing is drawn between the steps. More mipmaps come into view gradually.
   * seen(): false if nobody sees them now. Then the screen stays as it is: a page at rest draws nothing.
   */
  async function replace(textures,picture,seen=()=>true){
    const levels=levelsBetween(largeSide(textures[0]),largeSide(picture)),made=[];
    await upload(null,()=>{
      for(const texture of textures)texture.dispose(); // all before the first upload: they may share one object on the GPU
      for(const texture of textures){
        texture.mipmaps=picture.mipmaps;texture.format=picture.format;texture.image=picture.image;texture.needsUpdate=true;
        renderer.initTexture(texture);
        if(levels>0&&texture.minFilter===LinearMipmapLinearFilter)made.push([texture,renderer.properties.get(texture).__webglTexture]);
      }
      limit(made,levels);dropUploaded(textures);
    });
    if(seen())onChange();
    if(made.length)void ease(made,levels);
  }
  /** Sets the finest mipmap that is read, for those textures that have not been replaced since. */
  function limit(made,level){
    const gl=renderer.getContext();
    for(const [texture,own] of made)if(renderer.properties.get(texture).__webglTexture===own){
      renderer.state.bindTexture(gl.TEXTURE_2D,own);gl.texParameterf(gl.TEXTURE_2D,gl.TEXTURE_MIN_LOD,level);
    }
  }
  async function ease(made,levels){
    const from=performance.now();
    for(let level;level!==null;){
      await nextFrame();if(disposed)return;
      level=easedLevel(levels,performance.now()-from);limit(made,level??NO_LIMIT);onChange();
    }
  }
  const levels=createPictureLevels({parse,replace,onFail,onDone});
  return {
    parse,upload,levels,
    /** Resolves when the decoder has arrived. Rejects if it cannot be had. */
    ready:()=>loader.init(),
    /** Reads a complete GLB file, packed by scripts/glb.mjs or not: {gltf, missing}. missing: null, or an error, since the loader leaves out pictures it cannot decode. */
    async model(buffer,folder=""){
      const gltf=await new GLTFLoader().setKTX2Loader(loader).setMeshoptDecoder(MeshoptDecoder).parseAsync((await unpackGlb(new Uint8Array(buffer))).buffer,folder);
      const lost=(await gltf.parser.getDependencies("texture")).filter(t=>!t).length;
      return {gltf,missing:lost?new Error(lost+" 張圖片無法解碼"):null};
    },
    /** Puts a picture with more detail into textures that are already in use (several may share one picture). */
    async sharpen(textures,bytes){if(textures.length)await replace(textures,await parse(bytes));},
    dispose(){disposed=true;clearInterval(timer);levels.dispose();loader.dispose();}
  };
}
