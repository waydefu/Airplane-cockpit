// SPDX-License-Identifier: GPL-2.0-only
// Makes UASTC pictures smaller to download, and neither larger nor slower on the GPU. A UASTC picture is a row of 16-byte
// blocks of 4x4 texels, packed by Zstandard, which shortens what it has seen before. Our panels are large areas of nearly
// the same paint, so many blocks can be replaced by an earlier one that looks the same: best a whole run at the same
// distance, which costs a few bytes together. The encoder's own search (--uastc-rdo) only looks back 256 blocks.
// Deterministic, one thread, about a second per million texels.
const LITERAL=12.5,JUMP=3.6,AGAIN=1.4,NEXT=.02; // bytes after packing: new block, new distance, one of the last distances, next in a run
const RECENT=3,LOOK_BACK=600,CHOICES=12;

/**
 * blocks: the encoded picture. shown: what it decodes to, RGBA. wanted: the original, `channels` numbers per texel.
 * errorPerByte: how much more squared error, summed over a block, is worth one byte less. care: 1 for each texel that can be
 * seen, 0 for the space between the pieces of a sheet, where any colour will do. Returns the new blocks.
 */
export function repeatBlocks({blocks,shown,wanted,channels,width,height,errorPerByte=20,care=null}){
  const across=Math.ceil(width/4),down=Math.ceil(height/4),count=across*down,used=channels===4?4:3,size=16*used;
  const mask=new Uint16Array(count).fill(0xffff),ALL=0xffff;
  const A=new Uint8Array(count*size),W=new Uint8Array(count*size),meanA=new Float32Array(count*used),meanW=new Float32Array(count*used);
  for(let b=0;b<count;b++)for(let t=0;t<16;t++){
    const x=Math.min(width-1,b%across*4+(t&3)),y=Math.min(height-1,(b/across|0)*4+(t>>2)),p=y*width+x;
    if(care&&!care[p])mask[b]&=~(1<<t);
    for(let c=0;c<used;c++){
      const i=b*size+t*used+c;A[i]=shown[p*4+c];W[i]=wanted[p*channels+c];meanA[b*used+c]+=A[i]/16;meanW[b*used+c]+=W[i]/16;
    }
  }
  // A wrong average of a block shows as a tile, wrong grain does not: it counts three times. So does alpha, the shape of the lettering.
  const ALPHA=3;
  function seenError(at,from){ // of a block at the rim of a piece
    let sum=0,seen=0;const off=[0,0,0,0];
    for(let t=0;t<16;t++)if(mask[at]>>t&1){seen++;for(let c=0;c<used;c++){const d=W[at*size+t*used+c]-A[from*size+t*used+c];off[c]+=d;sum+=d*d*(c===3?ALPHA:1);}}
    for(let c=0;c<used;c++)sum+=(off[c]/seen)**2*2*seen*(c===3?ALPHA:1);
    return sum;
  }
  function error(at,from,most=Infinity){
    if(!mask[at])return 0;if(mask[at]!==ALL)return seenError(at,from);
    let sum=0;for(let c=0;c<used;c++)sum+=(meanW[at*used+c]-meanA[from*used+c])**2*32*(c===3?ALPHA:1);
    for(let i=at*size,j=from*size,end=i+size;i<end&&sum<=most;i+=used,j+=used){
      sum+=(W[i]-A[j])**2+(W[i+1]-A[j+1])**2+(W[i+2]-A[j+2])**2;if(used===4)sum+=(W[i+3]-A[j+3])**2*ALPHA;
    }
    return sum;
  }
  const own=new Float32Array(count),limit=new Float32Array(count),weight=new Float32Array(count),key=new Int32Array(count);
  for(let b=0;b<count;b++){
    const m=c=>meanW[b*used+c],luma=m(0)*.3+m(1)*.6+m(2)*.1;let spread=0;
    for(let i=0;i<size;i++)spread+=(W[b*size+i]-m(i%used))**2;
    spread=Math.sqrt(spread/size);own[b]=error(b,b);
    weight[b]=1+Math.max(0,1-spread/4); // on even paint an error is seen first
    let seen=0;for(let t=0;t<16;t++)seen+=mask[b]>>t&1;
    limit[b]=own[b]+Math.min(6,1.8+.12*spread)**2*seen*used;
    key[b]=luma/2|(m(0)-luma)/4+32<<7|(m(2)-luma)/4+32<<13|Math.min(7,Math.round(Math.log2(1+spread)))<<19|(used===4?m(3)>>3:0)<<22;
  }

  const from=new Int32Array(count),trial=new Int32Array(count),alike=new Map(); // from: which encoded block stands at each place
  let recent=[1,across,across+1];
  /** How far a run at this distance pays, compared with new blocks. */
  function run(distance,at,cost,best){
    if(distance<=0||distance>at)return;
    let gain=-errorPerByte*cost;
    for(let k=0;at+k<count;k++){
      const b=at+k,source=b-distance,block=source<at?from[source]:trial[source-at],e=error(b,block,limit[b]);
      if(e>limit[b])return;
      trial[k]=block;gain+=errorPerByte*(LITERAL-NEXT)-(e-own[b])*weight[b];
      if(gain>best.gain){best.gain=gain;best.length=k+1;best.distance=distance;}else if(gain<best.gain-errorPerByte*24)return;
    }
  }
  function search(at){
    const best={gain:0,length:0,distance:0},near=[];
    recent.forEach((d,i)=>run(d,at,i?AGAIN:AGAIN-.2,best));
    for(const d of [1,2,across-1,across,across+1,across*2])if(!recent.includes(d))run(d,at,JUMP,best);
    let most=limit[at];
    for(const step of [0,1,-1]){ // a little brighter or darker
      const list=alike.get(key[at]+step)||[];
      for(let i=list.length-1;i>=Math.max(0,list.length-LOOK_BACK);i--){
        const e=error(at,list[i],most);if(e>=most)continue;
        near.push([e,list[i]]);if(near.length>CHOICES){near.sort((a,b)=>a[0]-b[0]);near.length=CHOICES;most=near[CHOICES-1][0];}
      }
    }
    for(const [,block] of near)run(at-block,at,JUMP,best);
    return best;
  }
  for(let at=0;at<count;){
    let {length,distance,gain}=search(at);
    if(length&&length<8&&at+1<count){from[at]=at;if(search(at+1).gain>gain+errorPerByte)length=0;} // a better run begins one later
    if(!length&&at&&!mask[at]){from[at]=from[at-1];at++;continue;}
    if(!length){from[at]=at;const list=alike.get(key[at]);if(list)list.push(at);else alike.set(key[at],[at]);at++;continue;}
    for(let k=0;k<length;k++)from[at+k]=from[at+k-distance];
    recent=[distance,...recent.filter(d=>d!==distance)].slice(0,RECENT);at+=length;
  }
  const out=Buffer.alloc(count*16);
  for(let b=0;b<count;b++)out.set(blocks.subarray(from[b]*16,from[b]*16+16),b*16);
  return out;
}
