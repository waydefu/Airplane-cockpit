// SPDX-License-Identifier: GPL-2.0-only
// Slow, good drawing of a cloud layer seen from one place. Out: floats per direction (T = what comes through, s = sunlight
// scattered to the eye, a = skylight scattered to the eye, d = distance km), sun and sky both of strength 1, no air, no colour.
// x = towards the sun. bake key=value ...
#include "atm.hpp"
#include <map>
#include <string>
using std::vector; typedef float f;
std::map<std::string,std::string> A; double num(const char*k,double d){return A.count(k)?atof(A[k].c_str()):d;}
f endk=0,L,z0,H,gam,basew,sigma,erode_,soft_,aper,lift=0,fray=70,foot=.45; double sunE; int NM=2048;
static inline f sat(f x){return x<0?0:x>1?1:x;}
struct Map{ vector<vector<f>> m; int n; void load(const char*p){n=NM;m.push_back(vector<f>(n*n));FILE*q=fopen(p,"rb");if(!q||fread(m[0].data(),4,n*n,q)!=(size_t)n*n){puts("map?");exit(1);}fclose(q);
    for(int k=n/2;k>=8;k/=2){auto&a=m.back();vector<f>b(k*k);for(int j=0;j<k;j++)for(int i=0;i<k;i++)b[j*k+i]=.25f*(a[2*j*2*k+2*i]+a[2*j*2*k+2*i+1]+a[(2*j+1)*2*k+2*i]+a[(2*j+1)*2*k+2*i+1]);m.push_back(b);} }
  inline f bil(int l,f x,f y)const{int k=n>>l;f s=k/L;x=x*s-.5f;y=y*s-.5f;f fx=floorf(x),fy=floorf(y);int i=(int)fx&(k-1),j=(int)fy&(k-1),i1=(i+1)&(k-1),j1=(j+1)&(k-1);fx=x-fx;fy=y-fy;const f*a=m[l].data();return (a[j*k+i]*(1-fx)+a[j*k+i1]*fx)*(1-fy)+(a[j1*k+i]*(1-fx)+a[j1*k+i1]*fx)*fy;}
  inline f at(f x,f y,f lod)const{lod=max(0.f,min(lod,(f)m.size()-1.01f));int l=(int)lod;f t=lod-l;return t<.02f?bil(l,x,y):bil(l,x,y)*(1-t)+bil(l+1,x,y)*t;}
} T2,B2;
struct Vol{ int n; f size; vector<vector<f>> m; void mips(){for(int k=n/2;k>=2;k/=2){auto&a=m.back();vector<f>b(k*k*k);int q=2*k;for(int z=0;z<k;z++)for(int y=0;y<k;y++)for(int x=0;x<k;x++){f s=0;for(int c=0;c<8;c++)s+=a[((2*z+(c>>2))*q+2*y+((c>>1)&1))*q+2*x+(c&1)];b[(z*k+y)*k+x]=s/8;}m.push_back(b);}}
  inline f tri(int l,f x,f y,f z)const{int k=n>>l;f s=k/size;x*=s;y*=s;z*=s;f fx=floorf(x),fy=floorf(y),fz=floorf(z);int i=(int)fx&(k-1),j=(int)fy&(k-1),h=(int)fz&(k-1),i1=(i+1)&(k-1),j1=((j+1)&(k-1))*k,h1=((h+1)&(k-1))*k*k;fx=x-fx;fy=y-fy;fz=z-fz;j*=k;h*=k*k;const f*a=m[l].data();
    f u=(a[h+j+i]*(1-fx)+a[h+j+i1]*fx)*(1-fy)+(a[h+j1+i]*(1-fx)+a[h+j1+i1]*fx)*fy,v=(a[h1+j+i]*(1-fx)+a[h1+j+i1]*fx)*(1-fy)+(a[h1+j1+i]*(1-fx)+a[h1+j1+i1]*fx)*fy;return u*(1-fz)+v*fz;}
  inline f at(f x,f y,f z,f lod)const{lod=max(0.f,min(lod,(f)m.size()-1.01f));int l=(int)(lod+.5f);return tri(l,x,y,z);}
} Det,Wx,Wy,Wz;
static uint32_t hsh(int x,int y,int z,int s){uint32_t h=x*374761393u+y*668265263u+z*2147483647u+s*1274126177u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2246822519u;return h^(h>>13);}
f perlin(f x,f y,f z,int p,int sd){f fx=floorf(x),fy=floorf(y),fz=floorf(z);int i=fx,j=fy,k=fz;x-=fx;y-=fy;z-=fz;auto fd=[](f t){return t*t*t*(t*(t*6-15)+10);};f u=fd(x),v=fd(y),w=fd(z);auto g=[&](int a,int b,int c){uint32_t h=hsh((i+a)%p,(j+b)%p,(k+c)%p,sd);f gx=(h&1023)/511.5f-1,gy=((h>>10)&1023)/511.5f-1,gz=((h>>20)&1023)/511.5f-1;return gx*(x-a)+gy*(y-b)+gz*(z-c);};
  f a=0;for(int q=0;q<8;q++){int X=q&1,Y=(q>>1)&1,Z=q>>2;a+=g(X,Y,Z)*(X?u:1-u)*(Y?v:1-v)*(Z?w:1-w);}return a;}
f worley(f x,f y,f z,int p,int sd){f fx=floorf(x),fy=floorf(y),fz=floorf(z);int i=fx,j=fy,k=fz;f b=9;for(int c=-1;c<2;c++)for(int d=-1;d<2;d++)for(int e=-1;e<2;e++){uint32_t h=hsh((i+e+p)%p,(j+d+p)%p,(k+c+p)%p,sd);f X=i+e+(h&1023)/1024.f-x,Y=j+d+((h>>10)&1023)/1024.f-y,Z=k+c+((h>>20)&1023)/1024.f-z;b=min(b,X*X+Y*Y+Z*Z);}return sqrtf(b);}
void fbm(Vol&v,int n,f size,int p0,int oct,int sd,f wor,f gain=.55f){v.n=n;v.size=size;v.m.push_back(vector<f>(n*n*n));par(n,[&](int z){for(int y=0;y<n;y++)for(int x=0;x<n;x++){f a=1,s=0;int p=p0;for(int o=0;o<oct;o++){f k=p/(f)n;f q=perlin(x*k,y*k,z*k,p,sd+o)*(1-wor)*1.4f; if(wor>0)q+=wor*(.55f-worley(x*k,y*k,z*k,p,sd+50+o))*1.6f; s+=a*q;a*=gain;p*=2;}v.m[0][(z*n+y)*n+x]=s;}});
  double m=0,q=0;for(f x:v.m[0]){m+=x;q+=x*x;}m/=n*n*n;q=sqrt(q/(n*n*n)-m*m);for(f&x:v.m[0])x=(x-m)/q;v.mips();}
f large(f x,f y){ auto g=[&](f X,f Y,int sd){return perlin(X+1000,Y+1000,.5f,4096,sd);}; return g(x/47000,y/47000,900)*1.5f+g(x/19000+7,y/19000,901)*.8f; }
struct Q{f x,y,z;};
// Underside: at another height in every place, and higher where the cloud gets thin, so that it is round and not cut off.
static inline f under(f t,f b){f e=1-sat(t*2.2f);return z0+basew*b+lift*e*e;}
inline f rho(f x,f y,f z,f lod,int q){                      // lod: log2 of the size in metres that can still be seen
  f far_=endk>0?-1.1f*sat((sqrtf(x*x+y*y)/1000-endk+endk*.3f*large(x*2,y*2))/(endk*.5f)):0;f t=T2.at(x,y,lod-3.64f)+aper*large(x,y)+far_; if(t<-.35f)return 0; f b=B2.at(x,y,lod-3.64f),zb=under(t,b),th=H*powf(max(t,0.f),gam);
  if(z<zb-130||z>zb+th+170)return 0;
  f u=(z-zb)/max(th,60.f); f wa=55*(.6f+.8f*sat(u)); f wx=0,wy=0,wz=0; if(q>0){wx=wa*Wx.at(x,y,z*1.3f,lod-4.5f);wy=wa*Wy.at(x,y,z*1.3f,lod-4.5f);wz=.5f*wa*Wz.at(x,y,z*1.3f,lod-4.5f);}
  if(q>1){ t=T2.at(x+wx,y+wy,lod-3.64f)+aper*large(x,y)+far_; th=H*powf(max(t,0.f),gam); }
  f v=min((z+.6f*wz-zb)/fray,(zb+th-z-wz)/110); v=min(v,1.4f)+min(t,0.f)*4;
  f n=Det.at(x+wx,y+wy,z*1.15f+wz,lod-2.f); v+=erode_*(n*.55f-.25f);
  if(v<=0)return 0; f d=sat(v/soft_); d=d*d*(3-2*d); return d*(foot+(1-foot)*sat((z-zb)/(.6f*H)));
}
int main(int c,char**v){
  for(int i=1;i<c;i++){std::string s=v[i];auto e=s.find('=');A[s.substr(0,e)]=s.substr(e+1);}
  L=num("L",25600);z0=num("z0",2300);H=num("H",500);gam=num("gamma",.8);basew=num("base",50);sigma=num("sigma",.03);erode_=num("erode",.4);soft_=num("soft",.3);endk=num("end",0);aper=num("aper",.35);lift=num("lift",0);fray=num("fray",70);foot=num("foot",.45);
  sunE=num("sun",38);double spread=num("spread",0);f eye=num("eye",5);int DW=num("w",2048),DH=num("h",512),SS=num("ss",1);std::string in=A["field"],out=A["out"];
  T2.load((in+".t").c_str());B2.load((in+".b").c_str());
  fbm(Det,128,420,4,4,1,.55f,.6f);fbm(Wx,64,900,3,4,20,0);fbm(Wy,64,900,3,4,30,0);fbm(Wz,64,900,3,4,40,0);
  // light on a coarse grid
  const int GX=1024,DX=512;f zl=z0-3*basew-60,zt=z0+3*basew+lift+H*1.25f+120;const int GZ=40;f dz=(zt-zl)/GZ,gx=L/GX;fprintf(stderr,"slab %.0f..%.0f dz %.1f\n",zl,zt,dz);
  vector<f> R((size_t)GX*GX*GZ),Ta((size_t)GX*GX*GZ);
  par(GX,[&](int j){for(int k=0;k<GZ;k++)for(int i=0;i<GX;i++){f X=(i+.5f)*gx,Y=(j+.5f)*gx;if(X>L/2)X-=L;if(Y>L/2)Y-=L;R[((size_t)k*GX+j)*GX+i]=sigma*rho(X,Y,zl+(k+.5f)*dz,4.7f,1);}});
  double cov=0;for(int j=0;j<GX*GX;j++){f s=0;for(int k=0;k<GZ;k++)s+=R[(size_t)k*GX*GX+j]*dz;cov+=s>.5;}fprintf(stderr,"cover (depth over .5) %.2f\n",cov/GX/GX);
  vector<double> els; vector<double> azs; if(spread>0){els={sunE-spread*.6,sunE,sunE+spread*.6};azs={-3,2,0};}else{els={sunE};azs={0};}
  vector<vector<f>> TA; struct Dir{f x,y,z;}; vector<Dir> sd;
  for(size_t q=0;q<els.size();q++){ double e=els[q]*PI/180,az=azs[q]*PI/180;Dir s{(f)(cos(e)*cos(az)),(f)(cos(e)*sin(az)),(f)sin(e)};sd.push_back(s);
    vector<f> t((size_t)GX*GX*GZ,0);bool up=s.z>0;int k0=up?GZ-1:0,dk=up?-1:1;f path=dz/fabsf(s.z),sx=s.x*path/gx,sy=s.y*path/gx;int n=max(1,(int)ceilf(max(fabsf(sx),fabsf(sy))));
    for(int kk=0;kk<GZ;kk++){int k=k0+dk*kk,kp=k-dk;bool first=kk==0;par(GX,[&](int j){auto smp=[&](const f*a,f X,f Y){f fx=floorf(X),fy=floorf(Y);int i=(int)fx&(GX-1),jj=(int)fy&(GX-1),i1=(i+1)&(GX-1),j1=(jj+1)&(GX-1);fx=X-fx;fy=Y-fy;return (a[jj*GX+i]*(1-fx)+a[jj*GX+i1]*fx)*(1-fy)+(a[j1*GX+i]*(1-fx)+a[j1*GX+i1]*fx)*fy;};
        const f*r0=&R[(size_t)k*GX*GX],*r1=first?nullptr:&R[(size_t)kp*GX*GX],*tp=first?nullptr:&t[(size_t)kp*GX*GX];
        for(int i=0;i<GX;i++){f s=0;for(int m=0;m<n;m++){f u=(m+.5f)/n;f a=smp(r0,i+sx*u,j+sy*u),b=r1?smp(r1,i+sx*u,j+sy*u):0;s+=(a*(1-u)+b*u);}s*=path/n;if(tp)s+=smp(tp,i+sx,j+sy);t[((size_t)k*GX+j)*GX+i]=s;}});}
    TA.push_back(t);}
  if(A.count("near")){ // small map for clouds close to the eye: top, base, light at the base and at a third of the height
    vector<uint8_t> o(512*512*4),v(64*64*64);par(512,[&](int j){for(int i=0;i<512;i++){f X=(i+.5f)*50,Y=(j+.5f)*50;if(X>L/2)X-=L;if(Y>L/2)Y-=L;f t=T2.at(X,Y,2.f)+aper*large(X,Y),b=B2.at(X,Y,2.f);uint8_t*p=&o[(j*512+i)*4];p[0]=255*sat((t+.5f)/2)+.5f;p[1]=255*sat((b+3)/6)+.5f;
      for(int q=0;q<2;q++){f z=under(t,b)+(q?.45f:.08f)*H;int g=max(0,min(GZ-1,(int)((z-zl)/dz)));f s=0;for(int c=0;c<4;c++)s+=expf(-.3f*TA[0][((size_t)g*GX+2*j+(c>>1))*GX+2*i+(c&1)]);p[2+q]=255*sat(s/4)+.5f;}}});
    for(size_t i=0;i<v.size();i++)v[i]=255*sat(.5f+Det.m[1][i]/6)+.5f;FILE*q=fopen(A["near"].c_str(),"wb");fwrite(o.data(),1,o.size(),q);fwrite(v.data(),1,v.size(),q);fclose(q);printf("near zl %.0f zt %.0f\n",zl,zt);return 0;}
  // many times scattered light: diffusion, columns solved exactly
  const int NZ=GZ/2;f dh=dz*2,dl=L/DX;auto pool=[&](auto fn){vector<f>o((size_t)DX*DX*NZ);par(DX,[&](int j){for(int k=0;k<NZ;k++)for(int i=0;i<DX;i++){f s=0;for(int q=0;q<8;q++)s+=fn(((size_t)(2*k+(q>>2))*GX+2*j+((q>>1)&1))*GX+2*i+(q&1));o[((size_t)k*DX+j)*DX+i]=s/8;}});return o;};
  vector<f> rd=pool([&](size_t i){return R[i];}),D(rd.size());for(size_t i=0;i<D.size();i++)D[i]=1/(3*(.15f*rd[i]+1/900.f));
  auto solve=[&](vector<f>&Qs,f Jt,f Jb){vector<f>p(rd.size(),max(Jt,.1f));f az=1/(dh*dh),ah=1/(dl*dl);
    for(int it=0;it<70;it++)for(int col=0;col<2;col++)par(DX,[&](int j){f a[NZ],b[NZ],cc[NZ],d[NZ];for(int i=(j+col)&1;i<DX;i+=2){int ip=(i+1)&(DX-1),im=(i-1)&(DX-1),jp=(j+1)&(DX-1),jm=(j-1)&(DX-1);
          for(int k=0;k<NZ;k++){size_t o=(size_t)k*DX*DX;f D0=D[o+j*DX+i];auto h=[&](size_t q){f D1=D[o+q];return 2*D0*D1/(D0+D1)*ah;};size_t q1=j*DX+ip,q2=j*DX+im,q3=jp*DX+i,q4=jm*DX+i;f h1=h(q1),h2=h(q2),h3=h(q3),h4=h(q4);f s=h1+h2+h3+h4;d[k]=Qs[o+j*DX+i]+h1*p[o+q1]+h2*p[o+q2]+h3*p[o+q3]+h4*p[o+q4];
            f up=0,dn=0; if(k<NZ-1){f D1=D[o+DX*DX+j*DX+i];up=2*D0*D1/(D0+D1)*az;}else{f g=1/(dh*(2+dh/(2*D0)))  ;s+=g;d[k]+=4*Jt*g;} if(k>0){f D1=D[o-DX*DX+j*DX+i];dn=2*D0*D1/(D0+D1)*az;}else{f g=1/(dh*(2+dh/(2*D0)));s+=g;d[k]+=4*Jb*g;}
            a[k]=-dn;cc[k]=-up;b[k]=s+up+dn+1e-6f;}
          for(int k=1;k<NZ;k++){f m=a[k]/b[k-1];b[k]-=m*cc[k-1];d[k]-=m*d[k-1];}f x=0;for(int k=NZ-1;k>=0;k--){x=(d[k]-(k<NZ-1?cc[k]*x:0))/b[k];size_t o=(size_t)k*DX*DX+j*DX+i;p[o]+=1.45f*(x-p[o]);if(p[o]<0)p[o]=0;}}});
    return p;};
  vector<f> Qs(rd.size(),0);double below=0;for(auto&t:TA){auto q=pool([&](size_t i){return .28f*R[i]*expf(-.28f*t[i]);});for(size_t i=0;i<Qs.size();i++)Qs[i]+=q[i]/TA.size();if(sunE>0)for(int i=0;i<GX*GX;i++)below+=expf(-.28f*t[i])/GX/GX;}
  f bounce=sunE>0?.13f*sinf(sunE*PI/180)*(.35f+.65f*below):0; fprintf(stderr,"sunlight that passes the layer (nearly straight) %.2f\n",below);
  auto Ps=solve(Qs,0,bounce);vector<f> Q0(rd.size(),0);auto Pa=solve(Q0,1,num("low",.12)+num("side",0));
  auto g3=[&](const vector<f>&a,int n,int nz,f dzz,f x,f y,f z){f s=n/L;x=x*s-.5f;y=y*s-.5f;z=(z-zl)/dzz-.5f;z=max(0.f,min(z,nz-1.001f));f fx=floorf(x),fy=floorf(y);int i=(int)fx&(n-1),j=(int)fy&(n-1),k=(int)z,i1=(i+1)&(n-1),j1=((j+1)&(n-1))*n;fx=x-fx;fy=y-fy;f fz=z-k;j*=n;const f*p=&a[(size_t)k*n*n],*q=p+n*n;return ((p[j+i]*(1-fx)+p[j+i1]*fx)*(1-fy)+(p[j1+i]*(1-fx)+p[j1+i1]*fx)*fy)*(1-fz)+((q[j+i]*(1-fx)+q[j+i1]*fx)*(1-fy)+(q[j1+i]*(1-fx)+q[j1+i1]*fx)*fy)*fz;};
  if(A.count("tile")){ // the layer from straight below and straight above, for flying near it: opacity, light below, light above, height of the top
    int n=1024,ss=2;vector<f> o((size_t)n*n*5);f px=L/n;
    auto ray=[&](double X,double Y,bool up,f*acc,uint32_t&seed){f T=1,Ls=0,W=0,Z=0;auto rnd=[&](){seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;return (seed&0xffffff)/16777216.f;};f ds=14,lod=log2f(px/ss);
      for(f q=rnd()*ds;q<zt-zl&&T>.006f;q+=ds){f z=up?zl+q:zt-q,d=rho(X,Y,z,lod,2);if(d<.002f)continue;f k=sigma*d,st=expf(-k*ds),js=0;
        for(size_t s=0;s<sd.size();s++){f tf=0;static const f a_[4]={9,28,62,115},w_[4]={18,24,44,64};for(int m=0;m<4;m++)tf+=w_[m]*sigma*rho(X+sd[s].x*a_[m],Y+sd[s].y*a_[m],z+sd[s].z*a_[m],max(lod,2.f+m*.6f),1);
          f zz=z+sd[s].z*150;f tc=(zz>zt||zz<zl)?0:g3(TA[s],GX,GZ,dz,X+sd[s].x*150,Y+sd[s].y*150,zz);js+=.35f*expf(-(tf+tc))+.65f*expf(-.28f*(tf+tc));}
        js/=sd.size()*4*PI;js+=g3(Ps,DX,NZ,dh,X,Y,z)/(4*PI);f w=T*(1-st);Ls+=w*js;W+=w;Z+=w*z;T*=st;}
      acc[0]+=T;acc[1]+=Ls*PI;acc[2]+=W;acc[3]+=Z;};
    par(n,[&](int j){uint32_t seed=j*7919+1;for(int i=0;i<n;i++){f b[4]={0,0,0,0},u[4]={0,0,0,0};for(int q=0;q<ss*ss;q++){double X=(i+(q%ss+.5)/ss)*px,Y=(j+(q/ss+.5)/ss)*px;if(X>L/2)X-=L;if(Y>L/2)Y-=L;ray(X,Y,true,b,seed);ray(X,Y,false,u,seed);}
      f*p=&o[((size_t)j*n+i)*5];p[0]=b[0]/(ss*ss);p[1]=b[1]/max(b[2],1e-4f);p[2]=u[1]/max(u[2],1e-4f);p[3]=u[2]>1e-3?u[3]/u[2]:zl;p[4]=b[2]>1e-3?b[3]/b[2]:zl;}});
    FILE*q=fopen(A["tile"].c_str(),"wb");fwrite(o.data(),4,o.size(),q);fclose(q);printf("tile zl %.0f zt %.0f\n",zl,zt);return 0;}
  // look around
  vector<f> O((size_t)DW*DH*4);double oc=num("onlyc",0),oh=num("onlyh",400);double R0=6371000;f fpk=num("fp",1.2)*2*PI/DW;double e0=num("e0",0),e1=num("e1",90); // e0..e1: heights shown
  par(DH,[&](int r){uint32_t sd0=r*7919+1;auto rnd=[&](){sd0^=sd0<<13;sd0^=sd0>>17;sd0^=sd0<<5;return (sd0&0xffffff)/16777216.f;};
    double vm=(r+.5)/DH;double elm=e0+(e1-e0)*(.35*vm+.65*vm*vm);int skip=elm>75?4:elm>60?2:1; // near the top the columns stand close together
    for(int i=0;i<DW;i+=skip){double acc[4]={0,0,0,0};if(fabs(((i+.5)/DW*2-1)*180-oc)>oh)continue;for(int q=0;q<SS;q++){double vv=(r+(SS>1?rnd():.5))/DH,uu=(i+(SS>1?rnd():.5))/DW;double el=(e0+(e1-e0)*(.35*vv+.65*vv*vv))*PI/180,az=(uu*2-1)*PI;
        double dx=cos(el)*cos(az),dy=cos(el)*sin(az),dzv=sin(el);if(fabs(dzv)<1e-4)dzv=1e-4;
        auto hit=[&](double h,bool far_)->double{ // distance to a shell at height h
          double r1=R0+eye,b=r1*dzv,cc=r1*r1-(R0+h)*(R0+h),dd=b*b-cc;if(dd<0)return -1;double s=sqrt(dd);double t1=-b-s,t2=-b+s;return far_?t2:(t1>0?t1:t2);};
        double ta,tb; if(eye<zl){ta=hit(zl,true);tb=hit(zt,true);}else if(eye<zt){ta=0;if(dzv<0&&hit(zl,false)>0)tb=hit(zl,false);else tb=hit(zt,true);}else{ta=hit(zt,false);if(dzv>=0||ta<0){acc[0]+=1;continue;}double t2=hit(zl,false);tb=t2>0?t2:hit(zt,true);}
        double t=ta;f T=1,Ls=0,La=0;double dw=0,dwT=0;f ct=0;vector<f> pc(sd.size()),p85(sd.size()),p6(sd.size());for(size_t s=0;s<sd.size();s++){f cth=dx*sd[s].x+dy*sd[s].y+dzv*sd[s].z;p85[s]=Atm::hg(cth,.85)*.75+Atm::hg(cth,-.2)*.25;p6[s]=Atm::hg(cth,.6);}
        bool jit=true;while(t<tb&&T>.006f&&t<260000){f fp=max(2.,t*fpk);f ds=max(9.f,fp*1.4f);if(eye>zl&&t<3000)ds=max(4.,min(9.,t*.02+4));if(jit){t+=ds*rnd();jit=false;} 
          double px=t*dx,py=t*dy,pz=eye+t*dzv;double hz=pz+(px*px+py*py)/(2*R0);f lod=log2f(fp);f d=rho(px,py,hz,lod,2);if(d>.002f){f k=sigma*d,st=expf(-k*ds);f js=0;
            for(size_t s=0;s<sd.size();s++){f tf=0;static const f a_[4]={9,28,62,115},w_[4]={18,24,44,64};for(int m=0;m<4;m++){tf+=w_[m]*sigma*rho(px+sd[s].x*a_[m],py+sd[s].y*a_[m],hz+sd[s].z*a_[m],max(lod,2.f+m*.6f),1);}
              f zz=hz+sd[s].z*150;f tc=(zz>zt||zz<zl)?0:g3(TA[s],GX,GZ,dz,px+sd[s].x*150,py+sd[s].y*150,zz);f ta_=tf+tc;f e1=expf(-ta_),e2=expf(-.28f*ta_);js+=e1*p85[s]+.75f*(e2-e1)*p6[s];}
            js/=sd.size();js+=g3(Ps,DX,NZ,dh,px,py,hz)/(4*PI);f ja=g3(Pa,DX,NZ,dh,px,py,hz)/(4*PI);f w=T*(1-st);Ls+=w*js;La+=w*ja;dw+=w*t;dwT+=w;T*=st;}
          t+=ds;}
        acc[0]+=T;acc[1]+=Ls*PI;acc[2]+=La*PI;acc[3]+=dwT>0?dw/dwT/1000:0;}
      for(int k=0;k<4;k++)O[((size_t)r*DW+i)*4+k]=acc[k]/SS;}
    if(skip>1)for(int i=0;i<DW;i++)if(i%skip){int a=i-i%skip,b=(a+skip)%DW;f t=(i%skip)/(f)skip;for(int k=0;k<4;k++)O[((size_t)r*DW+i)*4+k]=O[((size_t)r*DW+a)*4+k]*(1-t)+O[((size_t)r*DW+b)*4+k]*t;}});
  FILE*q=fopen(out.c_str(),"wb");fwrite(O.data(),4,O.size(),q);fclose(q);
}
