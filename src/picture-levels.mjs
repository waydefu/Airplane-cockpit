// SPDX-License-Identifier: GPL-2.0-only
// Lets go of the large mipmaps of the place that was left, flight deck or outside, and brings them back from the browser
// store when the user returns. The rules are in picture-levels-logic.mjs.
import {downloads,openFile,PRIORITY} from "./download.mjs";
import {cutTo,glbPictures} from "./ktx2-logic.mjs";
import {KEEP_MS,SMALL_SIDE,createPlaces,largeSide} from "./picture-levels-logic.mjs";

/** The pictures of a model file, as entries for add(): used lists the textures in use, some of which may share a picture. */
export function picturesOf({parser},used){
  const index=new Map(),entries=new Map();
  for(const [texture,at] of parser.associations)
    if(texture.isTexture&&at?.textures!==undefined)index.set(texture.source,parser.json.textures[at.textures].extensions?.KHR_texture_basisu?.source);
  for(const texture of new Set(used)){
    const image=index.get(texture.source);if(image===undefined)continue;
    if(!entries.has(image))entries.set(image,{textures:[],image});
    entries.get(image).textures.push(texture);
  }
  return [...entries.values()];
}

/**
 * parse(bytes) and replace(textures, picture, seen): see textures.mjs. onFail(place, error, retry): the pictures of the place
 * where the user is stay small; onDone(place): none is missing there any more, or the user has left for so long that
 * they may be small.
 */
export function createPictureLevels({parse,replace,onFail=()=>{},onDone=()=>{}}){
  const entries=[],places=createPlaces();let timer=0,working=false,disposed=false;
  const failed=new Set(),givenUp=new Set(); // places that miss pictures; files that cannot be had until somebody tries again
  const now=()=>performance.now(),wrong=e=>places.isIdle(e.place,now())!==e.small,open=e=>wrong(e)&&!givenUp.has(e.file.url);
  function look(){clearTimeout(timer);if(!disposed)timer=setTimeout(again,KEEP_MS+100);}
  function again(){givenUp.clear();return work();}
  function settle(){for(const place of failed)if(!entries.some(e=>e.place===place&&e.small&&wrong(e))){failed.delete(place);onDone(place);}}

  /** One picture in the size that is wanted now. */
  async function change(entry,data,inside){
    const {from,length}=inside?inside[entry.image]:{from:0,length:data.length},bytes=data.subarray(from,from+length),small=!entry.small;
    const picture=await parse(small?cutTo(bytes,SMALL_SIDE):bytes);
    if(disposed||!entries.includes(entry)||places.isIdle(entry.place,now())!==small)return; // the user was quicker
    await replace(entry.textures,picture,()=>entry.place===places.here);entry.small=small;
  }
  /** Goes on until every picture has the size its place needs. The files come from the browser store, checked as always. */
  async function work(){
    if(working||disposed)return;
    working=true;
    try{
      while(!disposed){
        settle();
        const next=entries.find(e=>open(e)&&e.place===places.here)||entries.find(open);
        if(!next)break;
        await fit(next);
      }
    }finally{working=false;}
  }
  /** All pictures of one file. What cannot be had must not keep the pictures of other files from their size. */
  async function fit(next){
    const returning=next.small,file=openFile(next.file.url,next.file);
    try{
      // Without a store the large mipmaps would have to be downloaded again, so they stay.
      if(!returning&&downloads.store.problem){givenUp.add(next.file.url);return;}
      const data=await file.whole({priority:returning?PRIORITY.asked:PRIORITY.rest}),inside=next.image===undefined?null:glbPictures(data);
      const waiting=entries.filter(e=>e.file.url===next.file.url);
      // Two at a time: one is decoded while the other is on its way to the GPU.
      await Promise.all([0,1].map(async()=>{for(let e;e=waiting.shift();)if(!disposed&&wrong(e))await change(e,data,inside);}));
    }catch(error){
      if(disposed)return;
      givenUp.add(next.file.url);
      if(returning){failed.add(next.place);onFail(next.place,error,again);}
      else console.warn("[picture-levels] "+error.message); // nothing is missing, it only takes more memory
    }finally{file.release();}
  }
  return {
    /**
     * place: "inside" or "outside". file: {url, bytes, sha256, what} as openFile() takes it. pictures: [{textures, image?}],
     * complete and in use from now on; image: its index within a model file, see picturesOf().
     */
    add(place,file,pictures){
      for(const {textures,image} of pictures)
        if(largeSide(textures[0])>SMALL_SIDE)entries.push({place,file:{...file,url:new URL(file.url).href},textures,image,small:false});
      if(place!==places.here){places.isIdle(place,now());look();}
    },
    /** Call before these textures are disposed of. */
    remove(textures){for(let i=entries.length;i--;)if(entries[i].textures.some(t=>textures.includes(t)))entries.splice(i,1);settle();},
    /** Call when the camera changes over to this place, at the latest with its first picture. */
    go(place){if(places.go(place,now())){look();void again();}},
    get info(){return entries.map(({place,small,textures})=>({place,small,name:textures[0].name,side:largeSide(textures[0])}));},
    dispose(){disposed=true;clearTimeout(timer);entries.length=0;failed.clear();}
  };
}
