// SPDX-License-Identifier: GPL-2.0-only
// Decodes KTX2 pictures and gives them to the GPU one per frame, so that pictures arriving late never cause a jerk.
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
// The transcoder comes from the same pinned three.js version as everything else in the import map.
const TRANSCODER=import.meta.resolve("three/addons/libs/basis/");
const SILENT_S=30; // a decoder that has not finished any picture for this long never will
// A hidden page gets no animation frames, but its downloads go on.
const nextFrame=()=>new Promise(resolve=>{
  const done=()=>{cancelAnimationFrame(frame);clearTimeout(timer);resolve();};
  const frame=requestAnimationFrame(done),timer=setTimeout(done,250);
});

export function createTextures({renderer,workers}){
  const loader=new KTX2Loader().setTranscoderPath(TRANSCODER).setWorkerLimit(workers).detectSupport(renderer);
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
      change?.();renderer.initTexture(texture);
    });
  }
  return {
    loader,parse,upload,
    /** Puts a picture with more detail into textures that are already in use (several may share one picture). */
    async sharpen(textures,bytes){
      const fresh=await parse(bytes);
      for(const texture of textures)await upload(texture,()=>{
        // The size of a texture on the GPU is fixed, so it is made anew. Nothing is drawn between the two steps.
        texture.dispose();
        texture.mipmaps=fresh.mipmaps;texture.format=fresh.format;texture.image=fresh.image;texture.needsUpdate=true;
      });
    },
    dispose(){disposed=true;clearInterval(timer);loader.dispose();}
  };
}
