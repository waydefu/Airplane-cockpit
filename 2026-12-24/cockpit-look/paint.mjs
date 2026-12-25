// paint time, old and new taking turns in one page, software canvas
import {createRequire} from "node:module";
const {chromium}=createRequire("/opt/node-tools/node_modules/")("playwright");
const b=await chromium.launch(),p=await b.newPage();p.on("pageerror",e=>console.log(e.message));await p.goto("http://127.0.0.1:8125/index.html");
console.log(await p.evaluate(async rounds=>{
  const load=async v=>{const i=n=>import(`/${v}/${n}`),[d,s,t,k,pen]=await Promise.all(["src/displays-logic.mjs","src/screens-logic.mjs","src/tablet-logic.mjs","tests/aircraft-kit.mjs","src/sim.mjs"].map(i));
    const st=k.withBothEngines();k.align(st);if(!st.irAligned&&0)throw 0;st.scene={timeText:"06:30",localText:"14:30"};pen.operateTablet(st,{wake:true});
    const jobs={};
    for(const kind of d.KINDS){const m=d.displayModel(kind,st),z=d.DISPLAY_SIZE[kind];jobs[kind]=[z,z,c=>d.paintDisplay(c,m,z)];}
    for(const row of s.SCREENS.filter(r=>/ISIS|clock|bat/i.test(r.id)))jobs[row.id]=[512,512,c=>{c.setTransform(1,0,0,1,0,0);s.paintScreen(c,row,st,{x:0,y:0,w:row.size[0],h:row.size[1]});}];
    for(const page of t.PAGES){pen.operateTablet(st,{page:page.id,title:""});const v=t.tabletView(st);jobs["tablet "+page.id]=[1024,768,c=>t.paintTabletView(c,v,1024)];}
    return jobs;};
  const V={old:await load("old"),new:await load("new")},out=[];const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
  for(const name of Object.keys(V.new)){
    const c={};for(const v of ["old","new"]){const [w,h]=V[v][name],e=Object.assign(document.createElement("canvas"),{width:w,height:h});c[v]=e.getContext("2d",{alpha:false,willReadFrequently:true});}
    const T={old:[],new:[]},N=8;
    for(let r=0;r<rounds;r++)for(const v of r%2?["old","new"]:["new","old"]){const t0=performance.now();for(let i=0;i<N;i++){V[v][name][2](c[v]);c[v].getImageData(0,0,1,1);}T[v].push((performance.now()-t0)/N);}
    const o=med(T.old),n=med(T.new);out.push(name.padEnd(18)+o.toFixed(3)+" -> "+n.toFixed(3)+"  "+(n/o*100).toFixed(0)+" %");
  }
  return out.join("\n");
},120));await b.close();
