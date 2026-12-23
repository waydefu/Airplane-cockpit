// SPDX-License-Identifier: GPL-2.0-only
// The packing of heights, land classes and water: a third smaller than a zip file of the same numbers.
//
// Every number is told in a few yes/no questions. Each question has a chance that is learnt on the way from the places
// next to it, and the answers go through a binary arithmetic coder. One function describes the questions; it runs with the
// reader below in the page and with the writer of scripts/land/pack.mjs in the builder, so both always agree.

const HALF=1<<15;
/** Chances of a yes, in two speeds of learning whose mean is used. */
export class Chances{
  constructor(count){this.slow=new Uint16Array(count).fill(HALF);this.fast=new Uint16Array(count).fill(HALF);}
  /** 1…4095, of 4096. */
  of(i){const p=this.slow[i]+this.fast[i]>>>5;return p<1?1:p>4095?4095:p;}
  learn(i,yes){
    if(yes){this.slow[i]+=65535-this.slow[i]>>7;this.fast[i]+=65535-this.fast[i]>>4;}
    else{this.slow[i]-=this.slow[i]>>7;this.fast[i]-=this.fast[i]>>4;}
  }
}
/** Answers the questions from the bytes of a file. Bytes that end too early read as 0; `past` tells how many. */
export class Reader{
  constructor(bytes){this.bytes=bytes;this.at=1;this.range=0xffffffff;this.code=0;for(let i=0;i<4;i++)this.code=(this.code<<8|this.next())>>>0;}
  next(){return this.at<this.bytes.length?this.bytes[this.at++]:(this.at++,0);}
  get past(){return Math.max(0,this.at-this.bytes.length);}
  ask(chances,i){
    const bound=(this.range>>>12)*chances.of(i),yes=this.code<bound?1:0;
    if(yes)this.range=bound;else{this.code=this.code-bound>>>0;this.range=this.range-bound>>>0;}
    while(this.range<0x1000000){this.range=this.range<<8>>>0;this.code=(this.code<<8|this.next())>>>0;}
    chances.learn(i,yes);return yes;
  }
}

const BUSY=12,EACH=64,PLAIN=14;
/** What was learnt so far; one for each file. */
export const createModel=()=>({step:new Chances(BUSY*EACH),kind:new Chances(400*3+100*9),water:new Chances(90*16)});

function wholeNumber(coder,chances,base,value){
  let n=0;while(n<PLAIN){if(!coder.ask(chances,base+n,value>n))return n;n++;}
  const rest=value-PLAIN+1;let bits=0;
  while(coder.ask(chances,base+PLAIN+bits,rest>>bits+1>0)){if(++bits>15)throw new Error("地形檔案損壞");}
  let result=1;for(let b=bits-1;b>=0;b--)result=result<<1|coder.ask(chances,base+PLAIN+16+b,rest>>b&1);
  return result-1+PLAIN;
}
/** codes: row × row whole numbers. The reader fills them, the writer reads them; the same holds for the two below. */
export function codeHeights(coder,{step},codes,row){
  const errors=new Int32Array(row);let before=0; // of the row above, overwritten from the west
  for(let k=0;k<codes.length;k++){
    const x=k%row,top=k<row,w=x?codes[k-1]:top?0:codes[k-row],n=top?w:codes[k-row],c=x&&!top?codes[k-row-1]:w;
    const e=!top&&x<row-1?codes[k-row+1]:n,ww=x>1?codes[k-2]:w,nn=k>=2*row?codes[k-2*row]:n;
    if(!x)before=0;
    // Along a slope the neighbour on the same height tells more than the other one.
    const flat=Math.abs(w-ww)+Math.abs(n-c)+Math.abs(n-e),steep=Math.abs(w-c)+Math.abs(n-nn),d=steep-flat;
    let guess=(w+n)/2+(e-c)/4;
    if(d>80)guess=w;else if(d<-80)guess=n;else if(d>32)guess=(guess+w)/2;else if(d<-32)guess=(guess+n)/2;else if(d>8)guess=(3*guess+w)/4;else if(d<-8)guess=(3*guess+n)/4;
    guess=Math.floor(guess+.5);
    const above=top?0:errors[x],busy=Math.abs(w-c)+Math.abs(n-c)+Math.abs(n-e)+Math.abs(before)+Math.abs(above);
    let group=0;while(group<BUSY-1&&busy>=LIMITS[group])group++;
    const base=group*EACH,miss=codes[k]-guess;let error=wholeNumber(coder,step,base,Math.abs(miss));
    if(error&&coder.ask(step,base+50+(Math.sign(before)+1)*3+Math.sign(above)+1,miss<0))error=-error;
    codes[k]=guess+error;errors[x]=before=error;
  }
}
const LIMITS=[1,2,3,5,8,13,21,34,55,89,144];
/** kinds: size × size numbers of classes 0–8. */
export function codeKinds(coder,{kind},kinds,size){
  for(let k=0;k<kinds.length;k++){
    const x=k%size,top=k<size,w=x?kinds[k-1]:9,n=top?9:kinds[k-size],e=!top&&x<size-1?kinds[k-size+1]:9,c=x&&!top?kinds[k-size-1]:9,v=kinds[k];
    const base=((w*10+n)*4+(e===n?2:0)+(c===w?1:0))*3;let found=9;
    if(x&&coder.ask(kind,base,v===w))found=w;
    else if(!top&&n!==w&&coder.ask(kind,base+1,v===n))found=n;
    else{found=0;while(found<8&&!coder.ask(kind,1200+(w*10+n)*9+found,v===found))found++;}
    kinds[k]=found;
  }
}
/** water: size × size shares 0–15; mostly 0 on land and 15 in the sea, with something in between along the shore. */
export function codeWater(coder,{water:chances},water,kinds,size){
  const wet=k=>kinds[k]<2;
  for(let k=0;k<water.length;k++){
    const x=k%size,here=wet(k),other=(x?wet(k-1)!==here:0)+(x<size-1?wet(k+1)!==here:0)+(k>=size?wet(k-size)!==here:0)+(k+size<water.length?wet(k+size)!==here:0);
    const w=x?water[k-1]:0,n=k>=size?water[k-size]:0,base=(((here?5:0)+other)*9+Math.min(2,w/6|0)*3+Math.min(2,n/6|0))*16,far=here?15-water[k]:water[k];
    let value=0;while(value<15&&coder.ask(chances,base+value,far>value))value++;
    water[k]=here?15-value:value;
  }
}
