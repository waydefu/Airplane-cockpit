// SPDX-License-Identifier: GPL-2.0-only
// Writes the files that src/land-pack-logic.mjs reads.
import path from "node:path";
import {pathToFileURL} from "node:url";
import {VERSION,HEAD,CELLS,ROW} from "../../src/land-pack-logic.mjs";
import {createModel,codeHeights,codeKinds,codeWater} from "../../src/land-code-logic.mjs";

/** Turns the answers into bytes; the counterpart of Reader in src/land-code-logic.mjs. */
export class Writer{
  constructor(){this.out=[];this.low=0;this.range=0xffffffff;this.held=0;this.waiting=1;}
  shift(){
    if(this.low<0xff000000||this.low>0xffffffff){
      const carry=this.low>0xffffffff?1:0;let byte=this.held;
      do{this.out.push(byte+carry&255);byte=255;}while(--this.waiting);
      this.held=Math.floor(this.low/0x1000000)&255;
    }
    this.waiting++;this.low=(this.low%0x1000000)*256;
  }
  ask(chances,i,yes){
    const bound=(this.range>>>12)*chances.of(i);
    if(yes)this.range=bound;else{this.low+=bound;this.range=this.range-bound>>>0;}
    while(this.range<0x1000000){this.range=this.range<<8>>>0;this.shift();}
    chances.learn(i,yes);return yes?1:0;
  }
  end(){for(let i=0;i<5;i++)this.shift();return Buffer.from(this.out);}
}

/** tiles: [{key, low, high, codes: Int32Array ROW², kinds: CELLS², water: CELLS² (0–15)}], picture: a KTX2 file. */
export function writePack(region,tiles,picture){
  const coder=new Writer(),model=createModel();
  for(const t of tiles){codeHeights(coder,model,t.codes,ROW);codeKinds(coder,model,t.kinds,CELLS);codeWater(coder,model,t.water,t.kinds,CELLS);}
  const list=Buffer.from(JSON.stringify({region,tiles:tiles.map(t=>[t.key,t.low,t.high])})),ground=coder.end(),head=Buffer.alloc(HEAD);
  head.write("LAND",0,"latin1");[VERSION,tiles.length,list.length,ground.length,picture.length].forEach((v,i)=>head.writeUInt32LE(v,4+4*i));
  return {bytes:Buffer.concat([head,list,ground,picture]),ground:ground.length,picture:picture.length};
}

/** Encodes square sRGB pictures (RGBA bytes) as the layers of one ETC1S texture with mipmaps, in KTX2. */
export async function createPictureEncoder(tools){
  const load=async file=>(await import(pathToFileURL(path.join(tools,"node_modules/ktx2-encoder/dist",file)).href));
  const basis=await (await load("basis/basis_encoder.js")).default();basis.initializeBasis();
  return (pictures,size,quality)=>{
    const e=new basis.BasisEncoder(),RAW=0,ARRAY=1;
    try{
      e.setStatusOutput?.(false);e.setCreateKTX2File(true);(e.setKTX2AndBasisSRGBTransferFunc||e.setKTX2SRGBTransferFunc).call(e,true);
      e.setTexType(ARRAY);e.setUASTC(false);e.setPerceptual(true);e.setMipGen(true);e.setSRGBOptions?.(true);
      e.setQualityLevel(quality);(e.setETC1SCompressionLevel||e.setCompressionLevel).call(e,3);
      pictures.forEach((p,i)=>{if(e.setSliceSourceImage(i,p,size,size,RAW)===false)throw Error("picture refused");});
      const out=new Uint8Array(pictures.length*size*size*2+65536),length=e.encode(out);
      if(!length)throw Error("picture could not be encoded");
      return Buffer.from(out.subarray(0,length));
    }finally{e.delete();}
  };
}
