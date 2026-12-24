import fs from "node:fs";import * as THREE from "three";
const {GLTFLoader}=await import(process.env.A320_WORK+"/bake/tools/node_modules/three/examples/jsm/loaders/GLTFLoader.js");
const {MeshoptDecoder}=await import(process.env.A320_WORK+"/bake/tools/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js");
globalThis.self=globalThis;
const A=process.env.A320_WORK+"/glass/public/assets/aircraft/",b=fs.readFileSync(A+"aircraft.glb"),meta=JSON.parse(fs.readFileSync(A+"aircraft.json"));
await MeshoptDecoder.ready;const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);l.register(p=>({name:"none",loadTexture:()=>Promise.resolve(new THREE.Texture())}));l.setKTX2Loader({load(u,ok){ok(new THREE.Texture());}});
const {unpackGlb}=await import(process.env.A320_WORK+"/glass/src/ktx2-logic.mjs");const g=await l.parseAsync((await unpackGlb(new Uint8Array(b))).buffer,"");g.scene.updateMatrixWorld(true);
const T=[];const p=new THREE.Vector3();
g.scene.traverse(m=>{if(!m.isMesh)return;const name=m.parent.name&&m.parent!==g.scene?m.parent.name:m.name,key=m.material.name,ix=m.geometry.index,ps=m.geometry.attributes.position;
 const R=meta.ranges[key]||[];for(let t=0;t<ix.count/3;t++){const c=[0,1,2].map(k=>p.fromBufferAttribute(ps,ix.getX(t*3+k)).applyMatrix4(m.matrixWorld).clone());if(Math.min(...c.map(q=>q.x))>3||Math.max(...c.map(q=>q.z))>.3)continue;const r=R.find(r=>t>=r.start&&t<r.start+r.count);T.push({c,key,o:r?.object||name,t});}});
console.log(T.length,"triangles near the nose");
const W=1120,H=630,cam=new THREE.PerspectiveCamera(34,W/H,.05,100);cam.position.set(-5.2,.9,-3.2);cam.lookAt(-.2,.85,-.2);cam.updateMatrixWorld();
const ray=new THREE.Ray(),hit=new THREE.Vector3(),v=new THREE.Vector3();
// only front faces, as drawn
function shoot(x,y){v.set(x/W*2-1,1-y/H*2,.5).unproject(cam);ray.origin.copy(cam.position);ray.direction.copy(v).sub(cam.position).normalize();let best=null;
 for(const t of T){const h=ray.intersectTriangle(t.c[0],t.c[1],t.c[2],true,hit);if(h){const d=h.distanceTo(ray.origin);if(!best||d<best.d)best={d,t,at:h.toArray().map(q=>+q.toFixed(4))};}}return best;}
for(const [y,x0,x1] of [[366,274,279],[363,276,281],[375,267,273],[380,263,270]]){let last="",row=[];for(let x=x0;x<=x1;x+=.05){const b=shoot(x,y+.5);const n=b?b.t.key+"/"+b.t.o+"#"+b.t.t:"none";if(n!==last){row.push(x.toFixed(2)+" "+n+" "+(b?b.at+" d"+b.d.toFixed(3):""));last=n;}}console.log(y,row.join("\n   "));}
for(const n of [17727,17728,17661,17662,17660,17663]){const t=T.find(t=>t.key==="skin-1"&&t.t===n);if(!t)continue;const nn=new THREE.Vector3().crossVectors(t.c[1].clone().sub(t.c[0]),t.c[2].clone().sub(t.c[0]));console.log("T",n,t.o,"face n",nn.normalize().toArray().map(q=>q.toFixed(2)).join(),"edges mm",[0,1,2].map(i=>(t.c[i].distanceTo(t.c[(i+1)%3])*1000).toFixed(1)).join());}
