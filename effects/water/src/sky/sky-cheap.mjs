// SPDX-License-Identifier: GPL-2.0-only
// The cheap way: four clouds, each from the side and from below, marched once at the start on this very GPU (0 bytes to download), each with its light from six sides.
// They stand as upright cards where the shared cloud map has its clouds, so the shadows on the ground still belong to them.
import {CLOUD,LIGHT} from "./clouds.glsl.mjs";
import {standInBlocks,bakeShape,bakeCirrus,keyLight,setLight,createBackdrop,createStars} from "./parts.mjs";
const COLS=4,ROWS=2,WIDE=2200,TALL=1500;
const BAKE=/*glsl*/`in vec2 vUv;${CLOUD}
uniform vec4 uCard;uniform float uHalf; // which cloud, thickness m, radius m, 0; which three sides of the light
float dens(vec3 p,float fineness){
  float up=p.y;if(up<-10.)return 0.;vec3 q=p+vec3(uCard.x*1733.,0.,uCard.x*977.);
  float r=length((p.xz+vec2(sin(up*.005+uCard.x),cos(up*.004+uCard.x*2.))*70.)*vec2(1.,1.15))/uCard.z,a=.34*(1.-r)+.26*(textureLod(uShape,vec3(q.x,uCard.x*310.,q.z)*.00034,0.).r-.55),tall=.45+.85*textureLod(uShape,vec3(q.z,uCard.x*170.,q.x)*.00026,1.).r;
  float f=body(a,up,uCard.y,tall)+billow(q,up,0.);if(fineness>.5&&f>-60.&&f<170.)f+=crumble(q,0.)*smoothstep(-5.,90.,up);
  return clamp(f*.013,0.,1.)*smoothstep(-5.,45.,up);
}
float seen(vec3 p,vec3 l){float tau=0.,at=0.,s=45.;for(int i=0;i<4;i++){tau+=dens(p+l*(at+s*.5),0.)*s*.045;at+=s;s*=2.;}return .40*exp(-tau*1.3)+.36*exp(-tau*.42)+.24*exp(-tau*.15);}
void main(){
  float low=uCard.w;vec3 ahead=vec3(0.,sin(low),-cos(low)),rise=vec3(0.,cos(low),sin(low));
  vec3 o=vec3((vUv.x-.5)*${WIDE}.,300.,0.)+rise*((vUv.y-.5)*${TALL}.)-ahead*1250.;float T=1.;vec3 c=vec3(0);const float ds=34.;float j=dither(gl_FragCoord.xy);
  for(int i=0;i<74;i++){vec3 p=o+ahead*((float(i)+j)*ds);float d=dens(p,1.);if(d<.004)continue;float part=1.-exp(-d*.045*ds);
    c+=T*part*(uHalf<.5?vec3(seen(p,vec3(1,0,0)),seen(p,vec3(-1,0,0)),seen(p,rise)):vec3(seen(p,-rise),.36+.70*T,seen(p,ahead)));T*=1.-part;if(T<.01)break;}
  vec2 rim=smoothstep(vec2(0),vec2(.04,.02),min(vUv,1.-vUv));float keep=rim.x*rim.y;color=vec4(c,1.-T)*keep;
}`;
const CARD_VS=/*glsl*/`in vec4 at;in vec2 which;out vec2 vUv;flat out vec4 vSideA,vSideB;flat out vec3 vSoft,vAir,vLeft,vBelow;flat out float vLow;${LIGHT}
void main(){
  float a=which.y-1.+uCloud.x,thick=max(uCloud.z-uCloud.y,200.);gl_Position=vec4(2,2,2,1);if(a<=.004)return;
  vec2 xz=at.xy+uCloudMove.xy;float m=clamp(a*3.4,0.,1.),size=(.32+.85*m)*at.w,h=min(thick,2600.)*(1.-(1.-m)*(1.-m))*1.15;
  float w=${WIDE}.*size*.95;float grow=clamp(h/900.,w*.00033,w*.0009);
  vec3 foot=vec3(xz.x,uCloud.y,xz.y),mid=foot+vec3(0,300.*grow,0),to=uEye.xyz-mid;float dist=length(to);to/=max(dist,1.);
  vec3 r=normalize(vec3(to.z,0.,-to.x)+vec3(1e-4,0,0)),u=cross(to,r);u=normalize(mix(vec3(0,1,0),u,.75));
  int f=gl_VertexID;vec2 c=vec2(f==1||f==2||f==4?1.:0.,f==2||f==4||f==5?1.:0.);
  vec3 p=mid+r*((c.x-.5)*w)+u*((c.y-.5)*${TALL}.*grow);gl_Position=uViewProjection*vec4(p,1.);
  float flip=which.x>=8.?1.:0.,k=mod(which.x,4.);vUv=(vec2(k,0.)+vec2(mix(c.x,1.-c.x,flip),c.y))/vec2(${COLS}.,${ROWS}.);vLow=smoothstep(.12,.50,abs(to.y));
  vec3 l=vec3(dot(uKeyDir,r),dot(uKeyDir,u),dot(uKeyDir,to));float s=flip>.5?-1.:1.,cs=-l.z;
  vec3 plus=max(l,0.),minus=max(-l,0.);plus*=plus;minus*=minus;float back=mix(1.,hg(cs,.72)*.18+.66,.8);
  vSideA=vec4(s>0.?plus.x:minus.x,s>0.?minus.x:plus.x,plus.y,smoothstep(.004,.06,a)*smoothstep(150.,700.,dist)*(1.-smoothstep(uKind.z+26000.,uKind.z+34000.,dist)));vSideB=vec4(minus.y,plus.z,minus.z*back,0.);
  vSoft=uAmbient.rgb;vBelow=around(0.,thick)+vec3(.62,.72,1.)*uFlash.w*(.1+.9*pow(max(dot(-to,uFlash.xyz),0.),6.));vLeft=airTo(mid);vAir=airColor(mid);
}`;
const CARD_FS=/*glsl*/`in vec2 vUv;flat in float vLow;flat in vec4 vSideA,vSideB;flat in vec3 vSoft,vAir,vLeft,vBelow;uniform sampler2D uA,uB;uniform vec4 uKey;
void main(){
  const vec2 row=vec2(0.,1./${ROWS}.);vec4 a=mix(texture(uA,vUv),texture(uA,vUv+row),vLow),b=mix(texture(uB,vUv),texture(uB,vUv+row),vLow);if(a.a<.004)discard;float w=1./a.a;
  float light=dot(a.rgb,vSideA.xyz)+dot(b.rgb,vSideB.xyz);
  vec3 c=uKey.rgb*(light*w*.88)+mix(vBelow,vSoft*.84,clamp(a.b*w*1.5-.30,0.,1.));
  color=vec4(toScreen(c*vLeft+vAir*(1.-vLeft)),1.)*(a.a*vSideA.w);
}`;
export default {
  id:"sky-cheap",title:"便宜的雲（卡片）與天空",note:"同一張雲圖、同一套光，雲是立著的圖片；示意",order:21,
  passes:["sky","blend"],inSmall:true,inMirror:true,wants:[],replaces:["sky"],
  credits:["亮星位置與亮度：Wikidata（CC0 1.0，公眾領域）"],
  levels:{normal:{card:192,spacing:8,range:26000,faint:1200},ultra:{card:320,spacing:6,range:34000,faint:2600}},
  async create(ctx,{card,spacing,range,faint,amount=1}){
    const gl=ctx.gl,U=ctx.UNIT,undo=standInBlocks(ctx),noise=await bakeShape(ctx,64),W=COLS*card,H=ROWS*Math.round(card/WIDE*TALL),bake=ctx.program({fs:BAKE,samplers:{uShape:U}}),pages=[0,1].map(()=>ctx.texture({width:W,height:H,wrap:"clamp",mips:true})),f=gl.createFramebuffer();
    for(let half=0;half<2;half++){
      for(let i=0;i<8;i++){
        gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,pages[half],0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.viewport(i%COLS*card,Math.floor(i/COLS)*H/ROWS,card,H/ROWS);bake.use();gl.uniform1f(bake.at.uDepth,0);
        gl.uniform4f(bake.at.uCard,i%COLS+1,[620,760,900,980][i%COLS],[880,820,900,800][i%COLS],i<COLS?.07:.66);gl.uniform1f(bake.at.uHalf,half);ctx.bind(U,noise,"TEXTURE_3D");ctx.fullscreen();gl.bindFramebuffer(gl.FRAMEBUFFER,null);await ctx.wait();
      }
      ctx.bind(U,pages[half]);gl.generateMipmap(gl.TEXTURE_2D);
    }
    ctx.drop(bake.program);ctx.drop(noise);
    // Where the shared map is highest within `spacing` texels stands a cloud.
    const S=512,read=new Uint8Array(S*S*4);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,ctx.shared.pictures.uCloudMap,0);
    const readable=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;if(readable)gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,read);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(f);
    const spots=[],r=Math.max(3,Math.round(spacing/Math.sqrt(amount))),at=(x,y)=>read[(((y+S)%S)*S+(x+S)%S)*4],hash=n=>{const x=Math.sin(n*12.9898)*43758.5453;return x-Math.floor(x);};
    if(readable)for(let y=0;y<S;y++)for(let x=0;x<S;x++){const v=at(x,y);if(v<30)continue;let best=true;for(let j=-r;j<=r&&best;j++)for(let i=-r;i<=r;i++){const o=at(x+i,y+j);if(o>v||o===v&&(j>0||j===0&&i>0)){best=false;break;}}if(best)spots.push([x/S*24000,y/S*24000,v/255]);}
    else for(let i=0;i<220;i++)spots.push([hash(i)*24000,hash(i+.5)*24000,.4+.6*hash(i+.7)]);
    const back=createBackdrop(ctx,{clouds:false}),stars=createStars(ctx,{faint,clouds:false}),ice=bakeCirrus(ctx),p=ctx.program({vs:CARD_VS,fs:CARD_FS,samplers:{uA:U,uB:U+1},attributes:{at:0,which:1}});
    undo();
    const most=6000,list=new Float32Array(most*6),place=ctx.buffer(list.byteLength,{usage:"DYNAMIC_DRAW"}),v=ctx.vao([{at:0,buffer:place,size:4,stride:24,divisor:1},{at:1,buffer:place,size:2,stride:24,offset:16,divisor:1}]);let n=0,next=0,light=null,eye=[0,0,0];
    return {
      update(world,{camera}){
        eye=camera.eye;light=keyLight(world);if(next-->0)return;next=20;
        const T=24000,near=[],ex=eye[0]-world.cloudX,ez=eye[2]-world.cloudZ,reach=range+6000;
        spots.forEach(([x,z,a],i)=>{if(a<=1-world.cover-.03)return;for(let q=Math.ceil((ex-reach-x)/T);q<=Math.floor((ex+reach-x)/T);q++)for(let s=Math.ceil((ez-reach-z)/T);s<=Math.floor((ez+reach-z)/T);s++){const X=x+q*T,Z=z+s*T,d=Math.hypot(X-ex,Z-ez);if(d<reach)near.push([d,X,Z,a,i]);}});
        near.sort((a,b)=>b[0]-a[0]);const from=Math.max(0,near.length-most);n=near.length-from;for(let i=0;i<n;i++){const [,X,Z,a,k]=near[i+from];list.set([X,Z,0,.8+.55*hash(k+.2),Math.floor(hash(k)*16),a],i*6);}
        if(n)ctx.update(place,list.subarray(0,n*6));
      },
      draw(pass,view,world){
        if(!light)return;if(pass==="sky"){back.draw(ice,light,world,null);if(view.name!=="mirror")stars.draw(world,null);return;}
        if(!n)return;p.use();setLight(gl,p,light);ctx.bind(U,pages[0]);ctx.bind(U+1,pages[1]);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(v);gl.drawArraysInstanced(gl.TRIANGLES,0,6,n);
      },
      get bytes(){return ctx.bytes;},dispose(){ctx.dispose();}
    };
  }
};
