// SPDX-License-Identifier: GPL-2.0-only
// Which pictures need their large mipmaps: those of the place where the camera is, and for a while those of the place it
// has left. Pure rules, tested in Node.

/** So long the large mipmaps of the place that was left are kept: whoever only takes a look outside waits for nothing. */
export const KEEP_MS=60000;
/** Longest side of what is always there. On a phone this is about one texel per pixel at arm's length. */
export const SMALL_SIDE=1024;
/** So long a picture takes from its small to its full sharpness. */
export const EASE_MS=300;

export const largeSide=texture=>Math.max(texture.image?.width||0,texture.image?.height||0);
/** Number of mipmaps by which `now` is finer than `before`; negative if it is coarser. */
export const levelsBetween=(before,now)=>before>0&&now>0?Math.round(Math.log2(now/before)):0;
/** The finest mipmap that may be read `ms` after a picture got `levels` more of them; null when it is over. */
export const easedLevel=(levels,ms)=>ms>=EASE_MS?null:levels*(1-Math.max(0,ms)/EASE_MS);

/** Where the camera is, and since when it is not elsewhere. */
export function createPlaces(first="inside"){
  const left=new Map();let here=first;
  return {
    get here(){return here;},
    /** False if nothing changes. */
    go(place,now){if(place===here)return false;left.set(here,now);left.delete(place);here=place;return true;},
    /** May the large mipmaps of this place go? A place never seen counts as left when it is first asked about. */
    isIdle(place,now){
      if(place===here)return false;
      if(!left.has(place))left.set(place,now);
      return now-left.get(place)>=KEEP_MS;
    }
  };
}
