// SPDX-License-Identifier: GPL-2.0-only
// The cabin behind its windows as seen from outside: which blinds are down, and the few shapes that can be made out. No three.js.

/**
 * A cross-section of the cabin in metres of the aircraft (+y up, z from the middle to the wall), typical of a single-aisle cabin of 3.7 m (示意):
 * wall: where the side wall is; ceiling; bins: lower edge and inner edge of the overhead lockers; seats: pitch along x, how high the
 * backs reach, how thick they are, and where they begin beside the aisle; window: its middle and half its height.
 */
export const CABIN=Object.freeze({wall:1.80,floor:-.48,ceiling:1.66,
  bins:Object.freeze({low:1.06,inner:.66}),seats:Object.freeze({pitch:.79,top:.70,thick:.11,aisle:.27}),window:Object.freeze({y:.515,half:.168})});

/** Shares of the windows whose blind is down, half or a quarter down; the rest is open. Most are open for boarding and take-off (示意). */
const BLINDS=[[.10,1],[.18,.5],[.27,.28]];
const chance=n=>{const x=Math.sin(n*127.1+.7)*43758.5453;return x-Math.floor(x);};
/** How far the blind of a window is down, 0 to 1. x: its middle, in metres; left: on which side. The same every time. */
export function blindOf(x,left){
  const luck=chance(Math.round(x*2.5)+(left?0:500));
  return BLINDS.find(([below])=>luck<below)?.[1]||0;
}
/** Bytes for the fourth number of `surface`: 128 is an open window, 255 one whose blind is down. */
export const blindByte=down=>128+Math.round(127*down);

const APART=.12; // metres between two windows at least
/**
 * Writes the blinds into the vertices of the glass. xyz(i): place of vertex i in metres; isWindow(i): whether it belongs to a cabin window; write(i, byte).
 * Returns the middle of each window, the left side first: [x, left].
 */
export function writeBlinds(count,xyz,isWindow,write){
  const windows=[];
  for(const left of [true,false]){
    const own=[];for(let i=0;i<count;i++)if(isWindow(i)){const [x,,z]=xyz(i);if(z>0===left)own.push([x,i]);}
    own.sort((a,b)=>a[0]-b[0]);
    for(let from=0;from<own.length;){
      let to=from+1;while(to<own.length&&own[to][0]-own[to-1][0]<APART)to++;
      const x=(own[from][0]+own[to-1][0])/2,byte=blindByte(blindOf(x,left));windows.push([x,left]);
      for(;from<to;from++)write(own[from][1],byte);
    }
  }
  return windows;
}
