import {serve} from "WORK/lanes/tmp-view/kit.mjs";import {spawn} from "node:child_process";
const [,,overlay]=process.argv,R="WORK/lanes/takeoff-c";
const s=await serve(R+"/",overlay==="-"?undefined:overlay),p=spawn("node",["tests/browser-depart.mjs"],{cwd:R,env:{...process.env,SMOKE_URL:s.url,SMOKE_LAYOUT:"phone"},stdio:"inherit"});
p.on("exit",c=>{s.close();process.exit(c);});
