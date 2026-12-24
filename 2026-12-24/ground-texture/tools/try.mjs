import fs from "node:fs";import sharp from "sharp";import {encodeToKTX2} from "./node_modules/ktx2-encoder/dist/node/index.js";
const [,,q,crop]=process.argv,S=process.env.A320_WORK+"/bake/",K=[1,.95,.81];
const {data,info}=await sharp(S+"cache/png/ground-color.png",{limitInputPixels:false}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const s2l=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;},l2s=v=>Math.round(255*Math.min(1,v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055));
const T=K.map(k=>Uint8Array.from({length:256},(_,i)=>l2s(s2l(i)/k)));let clip=0;
for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++){const v=T[c][data[i+c]];if(v===255&&data[i+c]<250)clip++;data[i+c]=v;}
const f=await encodeToKTX2(new Uint8Array(1),{enableDebug:false,isUASTC:false,generateMipmap:true,isPerceptual:true,isSetKTX2SRGBTransferFunc:true,qualityLevel:+q,compressionLevel:3,needSupercompression:false,imageDecoder:async()=>({data:new Uint8Array(data),width:info.width,height:info.height})});
fs.writeFileSync(S+`n${q}.ktx2`,f);console.log(q,f.length,"clipped",clip);
