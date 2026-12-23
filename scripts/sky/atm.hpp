// SPDX-License-Identifier: GPL-2.0-only
// Round atmosphere in 16 colours of light: molecules, haze, ozone; single scattering exact, higher orders as in Hillaire 2020
// (published method, own code). Lengths in km. White = sunlight of a high sun.
#pragma once
#include <cmath>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <vector>
#include <thread>
#include <atomic>
#include <functional>
#include <algorithm>
using std::min; using std::max;
constexpr int W=16; constexpr double PI=3.14159265358979; constexpr double RE=6371, RT=RE+90;
struct S{ float v[W]; };
inline S sp(float a){S s;for(int i=0;i<W;i++)s.v[i]=a;return s;}
struct V{ double x,y,z; };                     // x = towards the sun, z = up
inline V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} inline V operator*(V a,double k){return{a.x*k,a.y*k,a.z*k};} inline double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} inline double len(V a){return sqrt(dot(a,a));}
inline void par(int n,std::function<void(int)> f){ int T=3; if(getenv("THREADS"))T=atoi(getenv("THREADS")); std::atomic<int> k{0}; std::vector<std::thread> t; for(int i=0;i<T;i++)t.emplace_back([&]{int j;while((j=k++)<n)f(j);}); for(auto&x:t)x.join(); }
struct Atm{
  float ray[W],moz[W],mie[W],sun[W],M[3][W]; double haze=.18, hazeH=1.4, g=.76, under=1, deck=0;   // under = share of sunlight below the cloud deck
  static double bell(double x,double m,double a,double b){double t=(x-m)/(x<m?a:b);return exp(-.5*t*t);}
  std::vector<S> T,MS; static constexpr int TH=96,TM=256,MH=24,MM=64;
  void init(){
    double sm=0; for(int i=0;i<W;i++){double n=400+i*20,l=n/1000; ray[i]=.00864*pow(l,-(3.916+.074*l+.05/l))/8; moz[i]=.3*2.687e19*1e-21*(4.8*bell(n,602,42,45)+1.2*bell(n,575,12,10))/15; mie[i]=haze*pow(l/.55,-1.3)/hazeH;
      sun[i]=1/(pow(l,5)*(exp(14387.77/(l*5778))-1)); sm=max(sm,(double)sun[i]);
      double X=1.056*bell(n,599.8,37.9,31)+.362*bell(n,442,16,26.7)-.065*bell(n,501.1,20.4,26.2),Y=.821*bell(n,568.8,46.9,40.5)+.286*bell(n,530.9,16.3,31.1),Z=1.217*bell(n,437,11.8,36)+.681*bell(n,459,26,13.8);
      M[0][i]=3.2406*X-1.5372*Y-.4986*Z; M[1][i]=-.9689*X+1.8758*Y+.0415*Z; M[2][i]=.0557*X-.2040*Y+1.0570*Z; }
    double w[3]={0,0,0}; for(int i=0;i<W;i++){ double t=sun[i]*exp(-1.15*(ray[i]*8+moz[i]*15+.1*pow((400+i*20)/550.,-1.3))); for(int c=0;c<3;c++)w[c]+=M[c][i]*t; } for(int c=0;c<3;c++)for(int i=0;i<W;i++)M[c][i]*=sun[i]/w[c];   // radiance per unit sun -> rgb, white balanced
    T.resize(TH*TM); par(TH,[&](int a){for(int b=0;b<TM;b++){double r=RE+hOf(a),mu=muOf(b); T[a*TM+b]=through(r,mu);}});
    MS.resize(MH*MM); par(MH,[&](int a){for(int b=0;b<MM;b++)MS[a*MM+b]=multi(90*pow(a/(MH-1.),2)+.01,-1+2*(b+.5)/MM);});
  }
  void rgb(const S&s,float*o)const{for(int c=0;c<3;c++){double q=0;for(int i=0;i<W;i++)q+=M[c][i]*s.v[i];o[c]=q;}}
  static double hOf(double a){double t=a/(TH-1);return 90*t*t+.001;}  static double muOf(double b){double t=2*b/(TM-1)-1;return t*fabs(t);}        // fine near level
  void dens(double h,double&a,double&m,double&o)const{a=exp(-h/8);m=exp(-h/hazeH);o=max(0.,1-fabs(h-25)/15);}
  static double top(double r,double mu){return -r*mu+sqrt(max(0.,r*r*(mu*mu-1)+RT*RT));}
  static double gnd(double r,double mu){double d=r*r*(mu*mu-1)+RE*RE; if(mu>=0||d<0)return -1; return -r*mu-sqrt(d);}
  S through(double r,double mu)const{ if(gnd(r,mu)>0)return sp(0); double L=top(r,mu),A=0,B=0,O=0;int n=200;for(int i=0;i<n;i++){double t0=pow(i/(double)n,2),t1=pow((i+1.)/n,2),t=(t0+t1)/2*L,dt=(t1-t0)*L,h=sqrt(r*r+t*t+2*r*t*mu)-RE,a,m,o;dens(max(h,0.),a,m,o);A+=a*dt;B+=m*dt;O+=o*dt;} S s;for(int i=0;i<W;i++)s.v[i]=exp(-(ray[i]*A+mie[i]*B+moz[i]*O));return s;}
  S trans(double r,double mu)const{ double h=max(0.,min(90.,r-RE)),a=sqrt(h/90)*(TH-1),b=((mu<0?-sqrt(-mu):sqrt(mu))+1)/2*(TM-1); int i=min((int)a,TH-2),j=max(0,min((int)b,TM-2)); double x=a-i,y=b-j; S s;for(int k=0;k<W;k++)s.v[k]=(T[i*TM+j].v[k]*(1-y)+T[i*TM+j+1].v[k]*y)*(1-x)+(T[(i+1)*TM+j].v[k]*(1-y)+T[(i+1)*TM+j+1].v[k]*y)*x;
    return s;}
  S ms(double r,double mu)const{ double a=sqrt(max(0.,min(1.,(r-RE)/90)))*(MH-1),b=(mu+1)/2*MM-.5; b=max(0.,min(MM-1.001,b)); int i=min((int)a,MH-2),j=(int)b; double x=a-i,y=b-j; S s;for(int k=0;k<W;k++)s.v[k]=(MS[i*MM+j].v[k]*(1-y)+MS[i*MM+j+1].v[k]*y)*(1-x)+(MS[(i+1)*MM+j].v[k]*(1-y)+MS[(i+1)*MM+j+1].v[k]*y)*x;return s;}
  static double pr(double c){return 3/(16*PI)*(1+c*c);} double pm(double c)const{return hg(c,g);} static double hg(double c,double g){return (1-g*g)/(4*PI*pow(1+g*g-2*g*c,1.5));}
  S multi(double h,double mus)const{ V p{0,0,RE+h},s{sqrt(max(0.,1-mus*mus)),0,mus}; S L=sp(0),F=sp(0); int n=64; for(int q=0;q<n;q++){double z=1-2*(q+.5)/n,ph=q*2.39996323;V d{sqrt(1-z*z)*cos(ph),sqrt(1-z*z)*sin(ph),z}; double r=RE+h,g0=gnd(r,z),E=g0>0?g0:top(r,z); S t=sp(1); int m=24; for(int i=0;i<m;i++){double a0=pow(i/(double)m,2)*E,a1=pow((i+1.)/m,2)*E,dt=a1-a0;V x=p+d*((a0+a1)/2);double R=len(x),a,b,o;dens(R-RE,a,b,o);S Ts=trans(R,dot(x,s)/R);
        for(int k=0;k<W;k++){double sc=ray[k]*a+.95*mie[k]*b,ex=ray[k]*a+mie[k]*b+moz[k]*o,st=exp(-ex*dt),in=t.v[k]*(1-st)/max(ex,1e-9);L.v[k]+=sc*Ts.v[k]*in/(4*PI)/n;F.v[k]+=sc*in/n;t.v[k]*=st;}}
      if(g0>0){V x=p+d*g0;double c=dot(x,s)/RE;if(c>0){S Ts=trans(RE,c);for(int k=0;k<W;k++)L.v[k]+=t.v[k]*Ts.v[k]*c*.15/PI/n;}} }
    for(int k=0;k<W;k++)L.v[k]/=(1-min(.95f,F.v[k])); return L; }
  // light collected along d from height h (km) over length `len` (or to the end of the air); Tr = what comes through
  S view(double h,V d,V s,double lim,S*Tr=nullptr,double shade=1)const{ V p{0,0,RE+h};double r=RE+h,mu=d.z,g0=gnd(r,mu),E=g0>0?g0:top(r,mu); if(lim>0)E=min(E,lim); S L=sp(0),t=sp(1);double c=dot(d,s),R1=pr(c),M1=pm(c);int n=90;
    for(int i=0;i<n;i++){double a0=pow(i/(double)n,2)*E,a1=pow((i+1.)/n,2)*E,dt=a1-a0;V x=p+d*((a0+a1)/2);double R=len(x),a,b,o;dens(max(0.,R-RE),a,b,o);S Ts=trans(R,dot(x,s)/R),m=ms(R,dot(x,s)/R);double sh=(R-RE<deck)?shade:1;
      for(int k=0;k<W;k++){double sr=ray[k]*a,sm=.95*mie[k]*b,ex=sr+mie[k]*b+moz[k]*o,st=exp(-ex*dt),in=t.v[k]*(1-st)/max(ex,1e-9);L.v[k]+=(Ts.v[k]*sh*(sr*R1+sm*M1)+m.v[k]*(.4+.6*sh)*(sr+sm))*in;t.v[k]*=st;}}
    if(Tr)*Tr=t; return L; }
};
