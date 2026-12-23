// SPDX-License-Identifier: GPL-2.0-only
// Which pieces of ground to draw, to fetch and to let go. Pure rules: nothing is downloaded or drawn here.
//
// The ground is a tree of square tiles. All have the same number of heights and pixels, only their size differs: level 0
// is 40.96 km wide, every further level half of that. A tile is called "level/column/row"; columns count eastwards and
// rows southwards from the north-west corner of the grid of the region (src/region-logic.mjs has the metres).
//
// A tile gives way to its four quarters only when all of them are ready. Until then it stays, coarser but without a hole.
// It need not stay behind them: on the way back the quarters are drawn until the coarse tile has come again. Only the
// largest tiles are always kept.

/** How far away a tile is split, in widths of the tile. */
export const SPLIT=Object.freeze({saving:1.25,normal:1.5,ultra:2});
/** Beyond this many metres the haze takes over. */
export const FAR=120000;
/** A split tile is only joined again when the eye is this much farther away, so that nothing flickers at the limit. */
const HOLD=1.08;
/** Tiles for which there is always room beside those needed: the coarse ones that stand in, and those that fade. */
const SLACK=8;

export const tileKey=(level,column,row)=>level+"/"+column+"/"+row;
export const parseKey=key=>key.split("/").map(Number);
export function childKeys(key){
  const [l,c,r]=parseKey(key);
  return [tileKey(l+1,2*c,2*r),tileKey(l+1,2*c+1,2*r),tileKey(l+1,2*c,2*r+1),tileKey(l+1,2*c+1,2*r+1)];
}
export function parentKey(key){const [l,c,r]=parseKey(key);return l?tileKey(l-1,c>>1,r>>1):null;}
/** Region metres of a tile: x from west to west+size, y from north down to north-size. */
export function tileSquare(grid,key){
  const [l,c,r]=parseKey(key),size=grid.size/2**l;
  return {west:grid.west+c*size,north:grid.north-r*size,size};
}
/** The tile of a level that contains a point. */
export function tileAt(grid,level,x,y){
  const size=grid.size/2**level;return tileKey(level,Math.floor((x-grid.west)/size),Math.floor((grid.north-y)/size));
}

/**
 * The list of the tiles, from the index file of a region (written by scripts/build-land.mjs).
 * state(key): "land" for a tile with content, "sea" where there is only sea and nothing to draw, undefined where there is none.
 */
export function createCatalogue(index){
  const land=new Map(),sea=new Set(index.sea),grid=index.grid;
  index.packs.forEach((pack,number)=>pack.tiles.forEach(([key,low,high,fromAir])=>land.set(key,{pack:number,low,high,fromAir:!!fromAir})));
  const state=key=>land.has(key)?"land":sea.has(key)?"sea":undefined;
  const splits=new Set();
  for(const key of [...land.keys(),...sea])if(childKeys(key).every(state))splits.add(key);
  return {grid,land,sea,state,packs:index.packs,
    roots:[...land.keys()].filter(key=>key.startsWith("0/")),
    /**
     * True when a finer version of the whole tile exists and helps eyes at this height: what hills hide from everybody at
     * the airport may stay coarse until the aircraft is in the air.
     */
    canSplit:(key,height=Infinity)=>splits.has(key)&&!(height<index.grid.ground&&land.get(key).fromAir)};
}

/** Metres from the eye {x,y,height} to the nearest part of a tile, straight through the air. */
export function tileDistance(catalogue,key,eye){
  const {west,north,size}=tileSquare(catalogue.grid,key),tile=catalogue.land.get(key);
  const dx=Math.max(west-eye.x,0,eye.x-west-size),dy=Math.max(north-size-eye.y,0,eye.y-north);
  const dz=tile?Math.max(tile.low-eye.height,0,eye.height-tile.high):Math.max(0,eye.height);
  return Math.hypot(dx,dy,dz);
}

/** The tiles that suit this position if everything were there. `split`: those split last time. */
function ideal(catalogue,eye,{factor,far,split}){
  const leaves=[],parents=new Set(),line=[...catalogue.roots];
  while(line.length){
    const key=line.pop(),distance=tileDistance(catalogue,key,eye);
    if(distance>far||catalogue.state(key)==="sea")continue;
    const size=catalogue.grid.size/2**parseKey(key)[0];
    if(catalogue.canSplit(key,eye.height)&&distance<factor*size*(split?.has(key)?HOLD:1)){parents.add(key);line.push(...childKeys(key));}
    else leaves.push(key);
  }
  return {leaves,parents};
}

/**
 * eye: {x,y,height} in region metres. ahead: later positions that should already be prepared, the nearest first.
 * ready(key): the tile could be drawn at once. held: keys of all tiles that take up memory. limit: how many may.
 * hold: tiles in the picture, which stay for now even if others replace them: they may still be fading.
 * Returns
 *   draw    tiles that together cover everything up to `far`, without overlap; a tile is "missing" when neither it nor
 *           finer tiles for all of it are ready
 *   split   to be handed in again next time
 *   want    tiles that are not ready and for which there is room, the most useful first: coarse before fine, near before
 *           far, now before later. What is needed now always has room: if need be the ground gets coarser
 *   files   the same, then what is needed later and has no room yet: its files can be fetched already
 *   packs   numbers of the files with those tiles, in the same order
 *   drop    tiles to let go so that all of `want` fits. Never one that is drawn, needed now or held, and one for later
 *           only when there is no room for it
 *   again   `hold` left no room for all of `want`: ask again as soon as the picture no longer needs those tiles
 */
export function chooseTiles(catalogue,{eye,ahead=[],ready,held=[],hold=[],factor=SPLIT.normal,far=FAR,limit=160,split=null}){
  const roots=catalogue.roots.filter(key=>tileDistance(catalogue,key,eye)<=far);
  let now;
  for(let f=factor;;f*=.94){now=ideal(catalogue,eye,{factor:f,far,split});if(new Set([...roots,...now.leaves]).size<=limit-SLACK||f<.2)break;}
  const {parents}=now,stand=new Set(); // tiles that stand in, or would, until all finer ones are there
  /** Ready tiles that cover this one, or null. finer: quarters may stand in for a coarse tile that is not there; below: they do. */
  const cover=(key,finer,below=false)=>{
    const known=catalogue.state(key);
    if(known==="sea"||tileDistance(catalogue,key,eye)>far)return []; // nobody looks for a quarter beyond the haze
    if(!known)return null;
    const down=parents.has(key),quarters=()=>{
      let all=[];
      for(const k of childKeys(key)){const part=cover(k,finer,below||!down);if(part)all?.push(...part);else if(down)all=null;else return null;} // with `down` go on: the others are wanted as well
      return all;
    };
    const fine=down?quarters():null;if(fine)return fine;
    if(!below)stand.add(key);
    if(ready(key))return [key];
    return !down&&finer?quarters():null;
  };
  let draw,missing,keep;
  for(const finer of [true,false]){
    draw=[];missing=[];stand.clear();
    for(const key of roots){const list=cover(key,finer);if(list)draw.push(...list);else missing.push(key);}
    keep=new Set([...roots,...now.leaves,...draw]);
    if(keep.size<=limit-SLACK/2)break; // else the fine tiles of a place left behind would leave no room for this one
  }
  const order=(keys,place)=>keys.map(key=>({key,level:parseKey(key)[0],distance:tileDistance(catalogue,key,place)}))
    .sort((a,b)=>a.level-b.level||a.distance-b.distance).map(t=>t.key);
  // Those that stand in get what room is left, also one that is there but still waits for its neighbours: given away, it
  // would be wanted again at once, and when the tiles come one by one the ground would never be complete.
  for(const key of order([...stand],eye)){if(keep.size>=limit-SLACK/2)break;keep.add(key);}
  const want=order([...keep].filter(key=>!ready(key)&&catalogue.state(key)==="land"),eye),later=[],seen=new Set(want);
  for(const place of ahead)for(const key of order(ideal(catalogue,place,{factor,far}).leaves,place)){
    if(keep.size<limit-SLACK)keep.add(key);
    if(seen.has(key)||ready(key))continue;
    seen.add(key);(keep.has(key)?want:later).push(key);
  }
  const files=[...want,...later],all=[...held],stay=new Set(hold);
  const spare=all.filter(key=>!keep.has(key)&&!stay.has(key))
    .map(key=>({key,distance:tileDistance(catalogue,key,eye)/tileSquare(catalogue.grid,key).size})).sort((a,b)=>b.distance-a.distance);
  const excess=Math.max(0,all.length+want.length-limit);
  return {draw,missing,split:parents,want,files,packs:[...new Set(files.map(key=>catalogue.land.get(key).pack))],
    drop:spare.slice(0,excess).map(t=>t.key),again:spare.length<excess};
}
