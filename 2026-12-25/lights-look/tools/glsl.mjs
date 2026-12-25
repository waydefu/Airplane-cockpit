// compares the shader with luxAt()/shown(): draws one point per case into a float target
import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/node_modules/")("playwright");
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}),p=await b.newPage();await p.goto("http://127.0.0.1:8131/",{waitUntil:"domcontentloaded"});
console.log(await p.evaluate(async()=>{const T=await import("three"),m=await import(new URL("src/ship-light-logic.mjs",document.baseURI));
const r=new T.WebGLRenderer(),t=new T.WebGLRenderTarget(1,1,{type:T.FloatType});let worst=0,n=0;
const u={uBeamFrame:{value:new T.Matrix4()},uBeams:{value:new T.Vector4()},uBeacon:{value:0},p:{value:new T.Vector3()},nn:{value:new T.Vector3()}};
const mat=new T.ShaderMaterial({uniforms:u,vertexShader:"void main(){gl_Position=vec4(position,1.);}",fragmentShader:m.SHIP_LIGHT+"uniform vec3 p,nn;void main(){gl_FragColor=vec4(shipLight(p,nn),1.);}"}),s=new T.Scene();s.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));const c=new T.Camera(),o=new Float32Array(4);
for(const on of [[1,0,0,0],[0,0,1,0],[1,1,1,1]])for(const q of [[-20,-4,0],[-100,-4,5],[-30,-2,-4],[-12,-3,14],[2,-1.5,1],[40,-4,0]])for(const v of [[0,1,0],[1,0,0],[.6,0,.8],[0,-1,0],[0,0,0]]){
 u.uBeams.value.set(...on);u.p.value.set(...q);u.nn.value.set(...v);r.setRenderTarget(t);r.render(s,c);r.readRenderTargetPixels(t,0,0,1,1,o);
 const B=m.BOUNCE,d=B.at.map((x,i)=>x-q[i]),d2=Math.max(1.5,d[0]**2+d[1]**2+d[2]**2),nul=!v.some(Boolean),f=nul?1:Math.max(0,d[0]*v[0]+d[1]*v[1]+d[2]*v[2])/Math.sqrt(d2);
 const want=m.shown(m.luxAt(q,nul?null:v,on))+B.strength*f/d2*B.share.reduce((a,x,i)=>a+x*on[i],0);n++;worst=Math.max(worst,Math.abs(o[0]-want));if(Math.abs(o[0]-want)>.01)console.log(on,q,v,o[0],want);}
return {n,worst};}));await b.close();
