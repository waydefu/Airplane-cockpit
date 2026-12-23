// SPDX-License-Identifier: GPL-2.0-only
// A phone keeps pictures and shapes twice: once for the page and once for the GPU, in the same memory. What the GPU has
// taken is let go here. If the graphics context is lost, viewer.mjs has the cockpit built again from the browser store;
// a browser that stores nothing therefore keeps both copies.
import {StaticDrawUsage} from "three";
import {downloads} from "./download.mjs";
let released=false;
const mayGo=()=>!downloads.store.problem;

/** True once something exists on the GPU alone: after a lost context everything has to be made again. */
export const isReleased=()=>released;

function dropPixels(texture){
  if(!texture.isCompressedTexture||!mayGo())return;
  texture.mipmaps=texture.mipmaps.map(({width,height})=>({data:null,width,height})); // other textures may share the old list
  released=true;
}
function dropArray(){
  if(!mayGo())return;
  this.array=null;released=true;
}
/** The pixels of this compressed texture are let go when it is uploaded for the first time. */
export function pixelsOnGpu(texture){texture.onUpdate=dropPixels;}
/** The same at once, for textures that have all been uploaded: of those that share a picture only the first one hears of it. */
export function dropUploaded(textures){for(const texture of textures)dropPixels(texture);}
/**
 * The same for the shapes below `object`, apart from those that are rewritten while the page runs. Call it before their
 * first upload, and only when nobody reads vertices any more: ray casting does, picking on the GPU does not.
 */
export function shapesOnGpu(object){
  object.traverse(({geometry})=>{
    if(!geometry)return;
    if(!geometry.boundingSphere)geometry.computeBoundingSphere(); // three.js would want the vertices for it later
    for(const attribute of [geometry.index,...Object.values(geometry.attributes)]){
      const owner=attribute?.isInterleavedBufferAttribute?attribute.data:attribute;
      if(owner?.usage===StaticDrawUsage)owner.onUpload(dropArray);
    }
  });
}
/** Changes one number of a texture that is in use. Through needsUpdate, three.js would upload the whole picture again. */
export function setAnisotropy(renderer,texture,value){
  if(texture.anisotropy===value)return;
  texture.anisotropy=value;
  const made=renderer.properties.get(texture),extension=renderer.extensions.get("EXT_texture_filter_anisotropic");
  if(!extension||!made.__webglTexture||made.__version!==texture.version)return; // the upload that is still to come takes it along
  const gl=renderer.getContext(),target=texture.isCompressedArrayTexture?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D;
  renderer.state.bindTexture(target,made.__webglTexture);
  gl.texParameterf(target,extension.TEXTURE_MAX_ANISOTROPY_EXT,Math.max(1,value));
  made.__currentAnisotropy=value; // three.js looks here when it sets the parameters the next time
}
