// rigid sphere, plane wave (Rayleigh): level at the two ears
const a=.0875,c=343,L=Math.log10;
function p(f,deg){const x=2*Math.PI*f*a/c,M=Math.ceil(x*1.5)+18,u=Math.cos(deg*Math.PI/180);
 const start=M+30,j=new Float64Array(start+2);j[start]=1e-30;for(let n=start;n>0;n--)j[n-1]=(2*n+1)/x*j[n]-j[n+1];
 const k=Math.sin(x)/x/j[0];for(let n=0;n<=start;n++)j[n]*=k;
 const y=[-Math.cos(x)/x,-Math.cos(x)/x/x-Math.sin(x)/x];for(let n=1;n<=M+1;n++)y[n+1]=(2*n+1)/x*y[n]-y[n-1];
 let re=0,im=0,P0=1,P1=u;
 for(let m=0;m<=M;m++){const P=m===0?1:m===1?u:(()=>{const v=((2*m-1)*u*P1-(m-1)*P0)/m;P0=P1;P1=v;return v;})();
  const dj=m*j[m]/x-j[m+1],dy=m*y[m]/x-y[m+1],D=dj*dj+dy*dy; // 1/(dj+i dy)
  let r=dj/D,s=-dy/D;const g=(2*m+1)*P;const q=m%4;[r,s]=q===0?[r,s]:q===1?[-s,r]:q===2?[-r,-s]:[s,-r];re+=g*r;im+=g*s;}
 return Math.hypot(re,im)/(x*x);}
for(const f of [250,500,1000,2000,3000,4000,6000,8000])console.log(f,"Hz near/far/ILD dB:",[15,30,45,60,90].map(z=>{const n=20*L(p(f,90-z)),q=20*L(p(f,90+z));return z+"deg "+n.toFixed(1)+"/"+q.toFixed(1)+"/"+(n-q).toFixed(1);}).join("  "));
