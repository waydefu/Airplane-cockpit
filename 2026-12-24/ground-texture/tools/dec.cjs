const fs=require("fs"),sharp=require("sharp"),B=require("./bt.cjs");
(async()=>{const m=await B({wasmBinary:fs.readFileSync("node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm")});m.initializeBasis();
const [,,src,out]=process.argv,f=new m.KTX2File(new Uint8Array(fs.readFileSync(src)));f.startTranscoding();const w=f.getWidth(),h=f.getHeight(),o=new Uint8Array(f.getImageTranscodedSizeInBytes(0,0,0,13));f.transcodeImage(o,0,0,0,13,0,-1,-1);
await sharp(Buffer.from(o),{raw:{width:w,height:h,channels:4}}).png().toFile(out);console.log(w,h);})();
