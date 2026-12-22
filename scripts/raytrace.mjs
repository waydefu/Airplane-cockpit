// SPDX-License-Identifier: GPL-2.0-only
// Ray casting against triangles for the offline bakes.
const FAR=1e9;

// Binned-SAH bounding volume hierarchy over triangle corners (nine floats each).
// Node: six bounds; [child or first triangle, 0 or triangle count].
export function buildBvh(corners){
  const n=corners.length/9,order=new Uint32Array(n),mid=new Float32Array(n*3),low=new Float32Array(n*3),high=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    order[i]=i;
    for(let k=0;k<3;k++){
      const a=corners[i*9+k],b=corners[i*9+3+k],c=corners[i*9+6+k];
      low[i*3+k]=Math.min(a,b,c);high[i*3+k]=Math.max(a,b,c);mid[i*3+k]=(low[i*3+k]+high[i*3+k])/2;
    }
  }
  const bounds=new Float32Array(Math.max(1,2*n)*6),links=new Uint32Array(Math.max(1,2*n)*2),BINS=16;let used=1;
  const stack=[[0,0,n]];
  while(stack.length){
    const [node,from,to]=stack.pop(),b=[FAR,FAR,FAR,-FAR,-FAR,-FAR],c=[FAR,FAR,FAR,-FAR,-FAR,-FAR];
    for(let i=from;i<to;i++)for(let k=0,t=order[i]*3;k<3;k++){
      b[k]=Math.min(b[k],low[t+k]);b[k+3]=Math.max(b[k+3],high[t+k]);
      c[k]=Math.min(c[k],mid[t+k]);c[k+3]=Math.max(c[k+3],mid[t+k]);
    }
    for(let k=0;k<3;k++){bounds[node*6+k]=b[k]-1e-6;bounds[node*6+3+k]=b[k+3]+1e-6;}
    let best=(to-from)*1.2,axis=-1,cut=0;
    if(to-from>2)for(let k=0;k<3;k++){
      const size=c[k+3]-c[k];if(size<1e-7)continue;
      const count=new Uint32Array(BINS),box=Array.from({length:BINS},()=>[FAR,FAR,FAR,-FAR,-FAR,-FAR]);
      for(let i=from;i<to;i++){
        const t=order[i]*3,bin=Math.min(BINS-1,Math.floor((mid[t+k]-c[k])/size*BINS)),x=box[bin];count[bin]++;
        for(let d=0;d<3;d++){x[d]=Math.min(x[d],low[t+d]);x[d+3]=Math.max(x[d+3],high[t+d]);}
      }
      const area=x=>{const p=x[3]-x[0],q=x[4]-x[1],r=x[5]-x[2];return p<0?0:p*q+q*r+r*p;};
      const merge=(x,y)=>{for(let d=0;d<3;d++){x[d]=Math.min(x[d],y[d]);x[d+3]=Math.max(x[d+3],y[d+3]);}};
      const right=new Float64Array(BINS);let x=[FAR,FAR,FAR,-FAR,-FAR,-FAR],m=0;
      for(let i=BINS-1;i>0;i--){merge(x,box[i]);m+=count[i];right[i]=area(x)*m;}
      x=[FAR,FAR,FAR,-FAR,-FAR,-FAR];m=0;const whole=area(b)||1e-12;
      for(let i=1;i<BINS;i++){merge(x,box[i-1]);m+=count[i-1];const cost=1+(area(x)*m+right[i])/whole*1.2;if(m&&m<to-from&&cost<best){best=cost;axis=k;cut=c[k]+size*i/BINS;}}
    }
    if(axis<0&&to-from>8){axis=[0,1,2].reduce((a,k)=>c[k+3]-c[k]>c[a+3]-c[a]?k:a,0);cut=(c[axis]+c[axis+3])/2;}
    let m=from;
    if(axis>=0)for(let i=from;i<to;i++)if(mid[order[i]*3+axis]<cut){const t=order[i];order[i]=order[m];order[m++]=t;}
    if(axis<0||m===from||m===to){links[node*2]=from;links[node*2+1]=to-from;continue;}
    links[node*2]=used;links[node*2+1]=0;
    stack.push([used,from,m],[used+1,m,to]);used+=2;
  }
  // Corner, two edges, in leaf order.
  const tri=new Float32Array(new SharedArrayBuffer(n*36)),id=new Uint32Array(new SharedArrayBuffer(n*4));
  for(let i=0;i<n;i++){
    const t=order[i]*9;id[i]=order[i];
    for(let k=0;k<3;k++){tri[i*9+k]=corners[t+k];tri[i*9+3+k]=corners[t+3+k]-corners[t+k];tri[i*9+6+k]=corners[t+6+k]-corners[t+k];}
  }
  const share=(a,T)=>{const o=new T(new SharedArrayBuffer(a.byteLength));o.set(a);return o;};
  return {bounds:share(bounds.subarray(0,used*6),Float32Array),links:share(links.subarray(0,used*2),Uint32Array),tri,id};
}
const stackNodes=new Uint32Array(256),stackNear=new Float64Array(256);
// Nearest hit closer than limit. hit = {t, front, id}; returns whether hit changed.
export function trace({bounds,links,tri,id},ox,oy,oz,dx,dy,dz,limit,hit){
  const ix=1/(dx||1e-20),iy=1/(dy||1e-20),iz=1/(dz||1e-20);
  // Index of the slab plane met first on each axis.
  const xn=ix<0?3:0,xf=3-xn,yn=iy<0?4:1,yf=5-yn,zn=iz<0?5:2,zf=7-zn;
  let top=0,found=false,node=0;
  for(;;){
    const count=links[node*2+1];let next=-1;
    if(count){
      for(let i=links[node*2],e=i+count;i<e;i++){
        const o=i*9,ax=tri[o+3],ay=tri[o+4],az=tri[o+5],bx=tri[o+6],by=tri[o+7],bz=tri[o+8];
        const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx,det=ax*px+ay*py+az*pz;
        if(det>-1e-14&&det<1e-14)continue;
        const f=1/det,sx=ox-tri[o],sy=oy-tri[o+1],sz=oz-tri[o+2],u=(sx*px+sy*py+sz*pz)*f;
        if(u<-1e-6||u>1.000001)continue;
        const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,v=(dx*qx+dy*qy+dz*qz)*f;
        if(v<-1e-6||u+v>1.000001)continue;
        const t=(bx*qx+by*qy+bz*qz)*f;
        if(t>0&&(t<limit?!(found&&hit.front&&det<0&&t>limit-1e-6):det>0&&found&&!hit.front&&t<limit+1e-6)){limit=t;hit.t=t;hit.front=det>0; // of two coincident faces, take the visible one
         hit.id=id[i];hit.u=u;hit.v=v;found=true;}
      }
    }else{
      const a=links[node*2],o=a*6,q=o+6;
      let na=(bounds[o+xn]-ox)*ix,fa=(bounds[o+xf]-ox)*ix,nb=(bounds[q+xn]-ox)*ix,fb=(bounds[q+xf]-ox)*ix,k;
      if((k=(bounds[o+yn]-oy)*iy)>na)na=k;if((k=(bounds[o+yf]-oy)*iy)<fa)fa=k;if((k=(bounds[o+zn]-oz)*iz)>na)na=k;if((k=(bounds[o+zf]-oz)*iz)<fa)fa=k;
      if((k=(bounds[q+yn]-oy)*iy)>nb)nb=k;if((k=(bounds[q+yf]-oy)*iy)<fb)fb=k;if((k=(bounds[q+zn]-oz)*iz)>nb)nb=k;if((k=(bounds[q+zf]-oz)*iz)<fb)fb=k;
      if(na<0)na=0;if(nb<0)nb=0;
      if(na>fa||na>=limit)na=FAR;if(nb>fb||nb>=limit)nb=FAR;
      if(na<=nb){if(na<FAR){next=a;if(nb<FAR){stackNodes[top]=a+1;stackNear[top++]=nb;}}}
      else{next=a+1;if(na<FAR){stackNodes[top]=a;stackNear[top++]=na;}}
    }
    while(next<0&&top)if(stackNear[--top]<limit)next=stackNodes[top];
    if(next<0)return found;
    node=next;
  }
}
