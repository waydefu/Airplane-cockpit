const fs=require("fs"),sharp=require("sharp"),B=require("./bt.cjs");
(async()=>{const m=await B({wasmBinary:fs.readFileSync("node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm")});m.initializeBasis();
const [,,src,out]=process.argv,f=new m.KTX2File(new Uint8Array(fs.readFileSync(src)));f.startTranscoding();const w=f.getWidth(),h=f.getHeight(),o=new Uint8Array(f.getImageTranscodedSizeInBytes(0,0,0,13));f.transcodeImage(o,0,0,0,13,0,-1,-1);
const K=[1,.95,.81];if(process.argv[4]){const s2l=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;},l2s=v=>Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055));for(let i=0;i<o.length;i++)if(i%4<3)o[i]=l2s(s2l(o[i])*K[i%4]);}
await sharp(Buffer.from(o),{raw:{width:w,height:h,channels:4}}).png().toFile(out);console.log(w,h);})();
