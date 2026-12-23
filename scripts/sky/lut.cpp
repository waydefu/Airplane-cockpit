// SPDX-License-Identifier: GPL-2.0-only
// lut sunEl eye_km deck_km haze under OUT : four small colour tables, 64 (angle from the sun 0..180) x 64 (height, same steps as the dome)
// 0 clear sky, 1 light of the air in front of the cloud, 2 colour of sunlight on the cloud as seen from here, 3 colour of skylight on it
#include "atm.hpp"
int main(int c,char**v){ double el=atof(v[1]),eye=atof(v[2]),H=atof(v[3]);Atm A;A.haze=atof(v[4]);A.under=atof(v[5]);A.deck=H;A.init();const int N=64;std::vector<float>o(4*N*N*3+16,0);
  auto refr=[](double e){return e+(e<8?.48*exp(-max(e,-1.)/3.):0);};
  auto sdir=[&](double e){double q=refr(e)*PI/180;return V{cos(q),0,sin(q)};};
  // light at the cloud against the height of the sun seen from there
  const int K=17;double k0=el-6,dk=.75;std::vector<S> Sd(K),Sk(K),Su(K);
  par(K,[&](int k){double e=k0+k*dk;V s=sdir(e);S d=A.trans(RE+H,s.z),g=sp(0),up=sp(0);if(A.gnd(RE+H,s.z)>0)d=sp(0);
    for(int i=0;i<14;i++)for(int j=0;j<24;j++){double ze=(i+.5)/14,z=ze,az=(j+.5)/24*2*PI;V w{sqrt(1-z*z)*cos(az),sqrt(1-z*z)*sin(az),z};S l=A.view(H,w,s,-1);double dw=2*PI/14/24;for(int q=0;q<W;q++)up.v[q]+=l.v[q]*z*dw;}
    for(int i=0;i<14;i++)for(int j=0;j<16;j++){double e2=(-1.7+i*2.2)*PI/180,az=(j+.5)*2.5*PI/180;V w{cos(e2)*cos(az),cos(e2)*sin(az),sin(e2)};S l=A.view(H,w,s,-1);double dw=2*(2.2*PI/180)*(2.5*PI/180)*cos(e2);for(int q=0;q<W;q++)g.v[q]+=l.v[q]*dw;}
    Sd[k]=d;Sk[k]=up;Su[k]=g;});
  auto pick=[&](const std::vector<S>&t,double e){double x=max(0.,min(K-1.001,(e-k0)/dk));int i=x;x-=i;S s;for(int q=0;q<W;q++)s.v[q]=t[i].v[q]*(1-x)+t[i+1].v[q]*x;return s;};
  V s=sdir(el);double glow=c>7?atof(v[7]):.5;
  par(N,[&](int r){double vv=(r+.5)/N,e=90*(.35*vv+.65*vv*vv)*PI/180;for(int i=0;i<N;i++){double uu=(i+.5)/N,az=uu*uu*PI;V d{cos(e)*cos(az),cos(e)*sin(az),sin(e)};S t;S clear=A.view(eye,d,s,-1,&t,(1+A.under)/2);
      double r1=RE+eye,b=r1*d.z,cc=r1*r1-(RE+H)*(RE+H),dd=b*b-cc,D=dd<0?-b:-b+sqrt(dd);if(H<eye)D=dd<0?1e3:-b-sqrt(dd);if(D<0)D=300;S front=A.view(eye,d,s,D,&t,A.under);V p=V{0,0,r1}+d*D;double R=len(p);double el2=asin(min(1.,dot(p,V{cos(el*PI/180),0,sin(el*PI/180)})/R))*180/PI;
      S a=pick(Sd,el2),g=pick(Su,el2),k=pick(Sk,el2);for(int q=0;q<W;q++){a.v[q]=(a.v[q]+glow*g.v[q])*t.v[q]/PI;k.v[q]*=t.v[q]/PI;}
      A.rgb(clear,&o[(0*N*N+r*N+i)*3]);A.rgb(front,&o[(1*N*N+r*N+i)*3]);A.rgb(a,&o[(2*N*N+r*N+i)*3]);A.rgb(k,&o[(3*N*N+r*N+i)*3]);}});
  // disc of the sun seen from here, colour of light on the ground
  S t=A.trans(RE+max(eye,.01),s.z);float x[3];A.rgb(t,x);for(int k=0;k<3;k++)o[4*N*N*3+k]=x[k];S u=pick(Sk,el);A.rgb(u,x);for(int k=0;k<3;k++)o[4*N*N*3+4+k]=x[k];
  FILE*f=fopen(v[6],"wb");fwrite(o.data(),4,o.size(),f);fclose(f);printf("sun %.3f %.3f %.3f sky %.3f %.3f %.3f\n",o[4*N*N*3],o[4*N*N*3+1],o[4*N*N*3+2],o[4*N*N*3+4],o[4*N*N*3+5],o[4*N*N*3+6]); }
