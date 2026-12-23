// SPDX-License-Identifier: GPL-2.0-only
// Fetches cockpit.opt.glb in the order in which it is useful: shape of the cockpit, small pictures, and once it is open
// the large ones. On a fast connection the file simply comes as a whole.
import {openFile,DownloadError,PRIORITY} from "./download.mjs";
import {soon,smallPicture} from "./small-pictures.mjs";
import {SMALL_LEVEL,glbJsonEnd,glbLayout,unpackGlb} from "./ktx2-logic.mjs";
const HEAD=256*1024; // holds the JSON part, and tells how fast the connection is
const LABELS_FIRST=["fd_glare","fd_buttons","fd_main","fd_other"]; // lettering is what blurs most visibly

/**
 * Resolves to {model, sharpen}. model: what build(buffer, checked) made of a complete GLB file. sharpen: null when all pictures are
 * there, else sharpen(textures, texturesOf) which brings the large ones; texturesOf(imageIndex) lists the textures to change.
 * It may be called again after a failure, and returns false if the cockpit has to be built again.
 *
 * Only the complete file can be compared with its audited checksum. Parts that are used before and turn out to be
 * unreadable are therefore thrown away and fetched once more; a difference found at the end replaces the file as well.
 */
export async function loadCockpitModel(url,meta,{signal,progress,build}){
  const file=openFile(url,{bytes:meta.bytes,sha256:meta.sha256,what:"座艙模型"}),open={priority:PRIORITY.open,signal};
  for(let again=false;;again=true){
    try{
      const {buffer,sharpen}=await fetchUsable(file,open,progress);
      return {model:await build(buffer,file.checked),sharpen};
    }catch(caught){
      if(signal.aborted)throw caught;
      let error=caught;
      if(!(error instanceof DownloadError)&&!file.checked){
        console.warn("[cockpit-model] "+error.message);
        await file.reset();if(!again)continue;
        error=new DownloadError("座艙模型的內容損壞（"+error.message+"）");
      }
      progress.fail("model",error);throw error;
    }
  }
}
/** A complete GLB file, with small pictures if the whole would take too long: {buffer, sharpen}. */
async function fetchUsable(file,open,progress){
  const {signal}=open;
  /** The whole file, unless the connection gets too slow for that meanwhile: then null. What has arrived is kept. */
  async function whole(forced=file.plain){ // a server without ranges leaves no choice
    progress.start("model",{total:file.bytes,received:()=>file.received()});
    const stop=new AbortController(),follow=()=>stop.abort(signal.reason);let slow=false;
    signal.addEventListener("abort",follow);
    const timer=setInterval(()=>{if(!forced&&!soon(file.left,2)){slow=true;stop.abort();}},1000);
    try{
      const data=await file.whole({...open,signal:stop.signal});file.release();progress.done("model");
      return {buffer:data.buffer,sharpen:null};
    }catch(error){if(slow&&!signal.aborted)return null;throw error;}
    finally{clearInterval(timer);signal.removeEventListener("abort",follow);}
  }
  const early=async()=>file.plain||soon(file.left)?whole():null;
  progress.start("model"); // how much is needed before opening is only known once the head has arrived
  await file.need(0,Math.min(HEAD,file.bytes),open);
  let all=await early();if(all)return all;
  await file.need(0,glbJsonEnd(file.data),open);
  const layout=glbLayout(file.data);
  if(!layout?.packed)return whole(true);
  const ranges=[[0,layout.geometryEnd],...layout.images.map(i=>[i.from,i.from+Math.min(i.length,SMALL_LEVEL)])];
  progress.start("model",{total:()=>ranges.reduce((sum,[a,b])=>sum+b-a,0),received:()=>ranges.reduce((sum,r)=>sum+file.received(...r),0)});
  const [,...pictures]=await Promise.all([file.need(0,layout.geometryEnd,open),
    ...layout.images.map((image,i)=>smallPicture(file,image.from,image.length,open,end=>{ranges[i+1][1]=image.from+end;}))]);
  all=await early();if(all)return all; // the connection turned out to be fast enough, or the store had it all
  progress.done("model");const copy=file.copy;
  const {buffer}=await unpackGlb(file.data,pictures.map(p=>p.bytes),layout);
  const rank=name=>{const at=LABELS_FIRST.findIndex(p=>name.startsWith(p));return at<0?LABELS_FIRST.length:at;};
  const late=layout.images.filter((_,i)=>!pictures[i].complete).sort((a,b)=>rank(a.name)-rank(b.name));
  const need=late.map(i=>[ranges[i.index+1][1],i.until]),total=need.reduce((sum,[a,b])=>sum+b-a,0);
  const received=()=>need.reduce((sum,r)=>sum+file.received(...r),0);
  return {buffer,async sharpen(textures,texturesOf){
    const sharp={priority:PRIORITY.sharp,signal};
    progress.start("sharp",{total,received});
    try{
      for(const image of late){
        if(image.done)continue;
        await file.need(image.from,image.until,sharp);
        await textures.sharpen(texturesOf(image.index),file.data.subarray(image.from,image.from+image.length));
        image.done=true;
      }
    }catch(error){
      if(signal.aborted||error instanceof DownloadError||file.checked)throw error;
      await file.whole(sharp);if(file.copy===copy)throw error; // damaged? The checksum tells, and brings a good copy
    }
    await file.whole(sharp);
    progress.done("sharp");
    if(file.copy!==copy)return false; // stays in memory for the new cockpit
    file.release();return true;
  }};
}
