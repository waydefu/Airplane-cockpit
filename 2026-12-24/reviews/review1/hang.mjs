import fs from "node:fs";
const R=process.env.A320_WORK+"/step4/",which=process.argv[2];
globalThis.document={baseURI:"http://x/",addEventListener(){},removeEventListener(){}};
globalThis.fetch=async u=>new Response(String(u).startsWith("file:")?fs.readFileSync(new URL(u)):new Uint8Array(10));
let workers=0;const index=JSON.parse(fs.readFileSync(R+"public/scenery/taiwan/index.json")),bySize=new Map(index.packs.map(p=>[p.bytes,p]));
globalThis.Worker=class{constructor(){this.dead=++workers===1;setTimeout(()=>this.onmessage?.({data:{}}),1);}terminate(){}
  postMessage({id,bytes}){if(!bytes||this.dead)return;const result=bySize.get(bytes.length).tiles.map(([key])=>({key,bytes:1}));setTimeout(()=>this.onmessage({data:{id,result}}),1);}};
URL.createObjectURL=()=>"blob:x";URL.revokeObjectURL=()=>{};
const S=await import(which),wait=ms=>new Promise(r=>setTimeout(r,ms)),o={format:S.FORMATS[0],base:"file://"+R+"public/scenery/taiwan/"};
const a=await S.openLand(o);a.want(a.catalogue.roots);await wait(300);console.log(which,"first ground, worker stopped answering: unpacked",a.status.unpacked,"busy",a.status.busy,"problem",a.status.problem);a.retry();a.close();
const b=await S.openLand(o);b.want(b.catalogue.roots);await wait(500);console.log(" next ground after a rebuild: unpacked",b.status.unpacked,"busy",b.status.busy,"problem",b.status.problem,"workers",workers);process.exit();
