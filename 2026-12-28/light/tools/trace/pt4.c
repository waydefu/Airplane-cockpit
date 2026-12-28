// pt cam W H spp bounces ex ey ez tx ty tz fov out.f32   或   pt map W H spp bounces ox oy oz ux uy uz vx vy vz lift out.f32
// 每點 8 個數：直接天、直接地、含反彈天、含反彈地、頂燈直接、遮蔽、命中深度、法線y
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <omp.h>
typedef float F;typedef struct{F lo[3],hi[3];int a,n;}N;
static F*T;static int nt,*ID,nn;static N*B;static F*C;
#define V(i,k) T[(size_t)(i)*12+(k)]
static void bnd(int a,int n,F*lo,F*hi){for(int k=0;k<3;k++){lo[k]=1e9;hi[k]=-1e9;}for(int i=a;i<a+n;i++)for(int v=0;v<3;v++)for(int k=0;k<3;k++){F x=V(ID[i],v*3+k);if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x;}}
static F ar(F*l,F*h){F x=h[0]-l[0],y=h[1]-l[1],z=h[2]-l[2];return x<0?0:x*y+y*z+z*x;}
static void build(int me,int a,int n){bnd(a,n,B[me].lo,B[me].hi);B[me].a=a;B[me].n=n;if(n<=4)return;
 F cl[3]={1e9,1e9,1e9},ch[3]={-1e9,-1e9,-1e9};for(int i=a;i<a+n;i++)for(int k=0;k<3;k++){F c=C[ID[i]*3+k];if(c<cl[k])cl[k]=c;if(c>ch[k])ch[k]=c;}
 F best=1e30;int ax=-1,bs=0;enum{K=16};
 for(int k=0;k<3;k++){F w=ch[k]-cl[k];if(w<1e-7)continue;F lo[K][3],hi[K][3];int c[K]={0};for(int b=0;b<K;b++)for(int q=0;q<3;q++){lo[b][q]=1e9;hi[b][q]=-1e9;}
  for(int i=a;i<a+n;i++){int t=ID[i],b=(C[t*3+k]-cl[k])/w*K;if(b>=K)b=K-1;c[b]++;for(int v=0;v<3;v++)for(int q=0;q<3;q++){F x=V(t,v*3+q);if(x<lo[b][q])lo[b][q]=x;if(x>hi[b][q])hi[b][q]=x;}}
  F ra[K];int rc[K];F l[3]={1e9,1e9,1e9},h[3]={-1e9,-1e9,-1e9};int s=0;for(int b=K-1;b>0;b--){s+=c[b];for(int q=0;q<3;q++){l[q]=fminf(l[q],lo[b][q]);h[q]=fmaxf(h[q],hi[b][q]);}ra[b]=ar(l,h);rc[b]=s;}
  for(int q=0;q<3;q++){l[q]=1e9;h[q]=-1e9;}s=0;for(int b=0;b<K-1;b++){s+=c[b];for(int q=0;q<3;q++){l[q]=fminf(l[q],lo[b][q]);h[q]=fmaxf(h[q],hi[b][q]);}if(!s||!rc[b+1])continue;F e=ar(l,h)*s+ra[b+1]*rc[b+1];if(e<best){best=e;ax=k;bs=b+1;}}}
 if(ax<0)return;int i=a,j=a+n-1;F w=ch[ax]-cl[ax];while(i<=j){int b=(C[ID[i]*3+ax]-cl[ax])/w*K;if(b>=K)b=K-1;if(b<bs)i++;else{int t=ID[i];ID[i]=ID[j];ID[j--]=t;}}
 int m=i-a;if(!m||m==n)return;int l=nn;nn+=2;B[me].a=l;B[me].n=0;build(l,a,m);build(l+1,a+m,n-m);}
static int hit(const F*o,const F*d,F tm,F*t,int*id){F iv[3];for(int k=0;k<3;k++)iv[k]=1/(fabsf(d[k])<1e-9f?1e-9f:d[k]);int st[64],sp=0,f=0;st[sp++]=0;*t=tm;
 while(sp){N*q=&B[st[--sp]];F a=0,b=*t;for(int k=0;k<3;k++){F x=(q->lo[k]-o[k])*iv[k],y=(q->hi[k]-o[k])*iv[k];if(x>y){F z=x;x=y;y=z;}if(x>a)a=x;if(y<b)b=y;}if(a>b)continue;
  if(q->n){for(int i=q->a;i<q->a+q->n;i++){int g=ID[i];F*p=&V(g,0);F e[3],h[3],s[3];for(int k=0;k<3;k++){e[k]=p[3+k]-p[k];h[k]=p[6+k]-p[k];s[k]=o[k]-p[k];}
    F px=d[1]*h[2]-d[2]*h[1],py=d[2]*h[0]-d[0]*h[2],pz=d[0]*h[1]-d[1]*h[0],D=e[0]*px+e[1]*py+e[2]*pz;if(fabsf(D)<1e-14f)continue;F r=1/D,u=(s[0]*px+s[1]*py+s[2]*pz)*r;if(u<-1e-6f||u>1.000001f)continue;
    F qx=s[1]*e[2]-s[2]*e[1],qy=s[2]*e[0]-s[0]*e[2],qz=s[0]*e[1]-s[1]*e[0],v=(d[0]*qx+d[1]*qy+d[2]*qz)*r;if(v<-1e-6f||u+v>1.000001f)continue;F z=(h[0]*qx+h[1]*qy+h[2]*qz)*r;if(z>0&&z<*t){*t=z;*id=g;f=1;}}}
  else{int l=q->a;int near=d[0]*(B[l+1].lo[0]+B[l+1].hi[0]-B[l].lo[0]-B[l].hi[0])+d[1]*(B[l+1].lo[1]+B[l+1].hi[1]-B[l].lo[1]-B[l].hi[1])+d[2]*(B[l+1].lo[2]+B[l+1].hi[2]-B[l].lo[2]-B[l].hi[2])>0?l:l+1;st[sp++]=near==l?l+1:l;st[sp++]=near;}}
 return f;}
static void nrm(int g,F*n){F*p=&V(g,0);F e[3],h[3];for(int k=0;k<3;k++){e[k]=p[3+k]-p[k];h[k]=p[6+k]-p[k];}n[0]=e[1]*h[2]-e[2]*h[1];n[1]=e[2]*h[0]-e[0]*h[2];n[2]=e[0]*h[1]-e[1]*h[0];F l=1/sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]+1e-30f);for(int k=0;k<3;k++)n[k]*=l;}
static int win(const F*o,const F*d){F t=1e9,x;if(d[0]<0&&(x=(-1.3f-o[0])/d[0])<t)t=x;if(d[1]>0&&(x=(1.7f-o[1])/d[1])<t)t=x;if(d[2]!=0){x=((d[2]>0?1.5f:-1.5f)-o[2])/d[2];if(x<0)x=0;if(x<t)t=x;}return t<1e8f&&o[0]+d[0]*t<1.12f&&o[1]+d[1]*t>.1f;}
static F rnd(unsigned long long*s){*s=*s*6364136223846793005ULL+1442695040888963407ULL;unsigned x=((*s>>18)^*s)>>27;unsigned r=*s>>59;x=(x>>r)|(x<<((-r)&31));return (x>>8)*(1.f/16777216.f);}
static void cosdir(const F*n,F u,F v,F*d){F s=n[2]>=0?1:-1,a=-1/(s+n[2]),b=n[0]*n[1]*a,r=sqrtf(u),p=6.2831853f*v,x=r*cosf(p),y=r*sinf(p),z=sqrtf(fmaxf(0,1-u));d[0]=x*(1+s*n[0]*n[0]*a)+y*b+z*n[0];d[1]=x*s*b+y*(s+n[1]*n[1]*a)+z*n[1];d[2]=-x*s*n[0]-y*n[1]+z*n[2];}

static F WT[64][12];static int wn;static F WA;
static void tri3(const F*a,const F*b,const F*c,F side){F*w=WT[wn++];const F*q[3]={a,b,c};for(int i=0;i<3;i++){w[i*3]=q[i][0];w[i*3+1]=q[i][1];w[i*3+2]=q[i][2]*side;}F e[3],h[3];for(int k=0;k<3;k++){e[k]=w[3+k]-w[k];h[k]=w[6+k]-w[k];}F x=e[1]*h[2]-e[2]*h[1],y=e[2]*h[0]-e[0]*h[2],z=e[0]*h[1]-e[1]*h[0];w[9]=.5f*sqrtf(x*x+y*y+z*z);WA+=w[9];w[10]=WA;}
static void windows(void){static const F P[3][5][3]={{{-.97,.38,-.02},{-.42,.40,.97},{-.05,.89,.77},{-.49,.84,-.02}},{{-.24,.36,1},{.39,.32,1.38},{.36,.90,.93},{-.03,.90,.75}},{{.34,.32,1.36},{.95,.28,1.56},{1,.70,1.42},{.88,.91,1.18},{.36,.91,.93}}};int n[3]={4,4,5};
 for(int s=0;s<2;s++)for(int w=0;w<3;w++)for(int i=2;i<n[w];i++)tri3(P[w][0],P[w][i-1],P[w][i],s?-1:1);}
static F nee(const F*O,const F*m,F u,F a,F b,F*y){int i=0;u*=WA;while(i<wn-1&&WT[i][10]<u)i++;F*w=WT[i],r=sqrtf(a),b0=1-r,b1=r*(1-b),b2=r*b,d[3],l=0;for(int k=0;k<3;k++){d[k]=w[k]*b0+w[3+k]*b1+w[6+k]*b2-O[k];l+=d[k]*d[k];}F R=sqrtf(l);for(int k=0;k<3;k++)d[k]/=R;F c=d[0]*m[0]+d[1]*m[1]+d[2]*m[2];if(c<=0)return 0;
 F e[3],h[3];for(int k=0;k<3;k++){e[k]=w[3+k]-w[k];h[k]=w[6+k]-w[k];}F nx=e[1]*h[2]-e[2]*h[1],ny=e[2]*h[0]-e[0]*h[2],nz=e[0]*h[1]-e[1]*h[0],q=fabsf(nx*d[0]+ny*d[1]+nz*d[2])/(2*w[9]);F t;int g;if(!win(O,d)||hit(O,d,1e9,&t,&g))return 0;F v=(d[1]+.02f)/.08f;v=v<0?0:v>1?1:v;*y=v*v*(3-2*v);return WA*c*q/(3.14159265f*l);}
static const F DOME[3]={.45f,1.15f,0};
static F lum(int g){return .2126f*V(g,9)+.7152f*V(g,10)+.0722f*V(g,11);}
static void gather(const F*p,const F*n,int N_,int bn,unsigned long long*s,double*o){double a[6]={0};F j0=rnd(s),j1=rnd(s),j2=rnd(s);
 for(int i=0;i<N_;i++){F O[3],d[3],m[3]={n[0],n[1],n[2]},w=1,y=0;for(int k=0;k<3;k++)O[k]=p[k]+n[k]*4e-4f;
  F u=(i+j0)/N_,v=fmodf(i*.7548776662f+j1,1),z=fmodf(i*.5698402910f+j2,1);F e=nee(O,m,u,v,z,&y);a[0]+=e*y;a[1]+=e*(1-y);a[2]+=e*y;a[3]+=e*(1-y);
  if(bn&&i%4==0)for(int b=1;b<=bn;b++){cosdir(m,rnd(s),rnd(s),d);F t;int g=-1;if(!hit(O,d,1e9,&t,&g)){if(b==1)a[5]+=4;break;}if(b==1){F k=t/.3f;if(k>1)k=1;a[5]+=4*k*(2-k);}
   w*=lum(g);for(int k=0;k<3;k++)O[k]+=d[k]*t;nrm(g,m);if(m[0]*d[0]+m[1]*d[1]+m[2]*d[2]>0)for(int k=0;k<3;k++)m[k]=-m[k];for(int k=0;k<3;k++)O[k]+=m[k]*4e-4f;e=nee(O,m,rnd(s),rnd(s),rnd(s),&y);if(e>.6f)e=.6f;a[2]+=4*w*e*y;a[3]+=4*w*e*(1-y);}}
 for(int k=0;k<6;k++)o[k]+=a[k]/N_;}
int main(int c,char**v){FILE*f=fopen("tris.f32","rb");fseek(f,0,2);nt=ftell(f)/48;rewind(f);T=malloc((size_t)nt*48);if(fread(T,48,nt,f)!=(size_t)nt)return 1;fclose(f);
 ID=malloc(nt*4);B=malloc(sizeof(N)*nt*2);C=malloc(nt*12);for(int i=0;i<nt;i++){ID[i]=i;for(int k=0;k<3;k++)C[i*3+k]=(V(i,k)+V(i,3+k)+V(i,6+k))/3;}nn=1;build(0,0,nt);windows();
 int pts=v[1][0]=='p';F*Q=0;if(pts){int n=atoi(v[2])*atoi(v[3]);Q=malloc((size_t)n*24);f=fopen(v[6],"rb");if(fread(Q,24,n,f)!=(size_t)n)return 2;fclose(f);}int map=pts||v[1][0]=='m',W=atoi(v[2]),H=atoi(v[3]),sp=atoi(v[4]),bn=atoi(v[5]);F a[10]={0};for(int i=0;i<(pts?0:map?10:7);i++)a[i]=atof(v[6+i]);F*out=calloc((size_t)W*H*8,4);
 F fw[3],rt[3],up[3],un[3];if(!map){F l=0;for(int k=0;k<3;k++){fw[k]=a[3+k]-a[k];l+=fw[k]*fw[k];}l=1/sqrtf(l);for(int k=0;k<3;k++)fw[k]*=l;l=1/sqrtf(fw[0]*fw[0]+fw[2]*fw[2]);rt[0]=-fw[2]*l;rt[1]=0;rt[2]=fw[0]*l;up[0]=rt[1]*fw[2]-rt[2]*fw[1];up[1]=rt[2]*fw[0]-rt[0]*fw[2];up[2]=rt[0]*fw[1]-rt[1]*fw[0];}
 else{un[0]=a[4]*a[8]-a[5]*a[7];un[1]=a[5]*a[6]-a[3]*a[8];un[2]=a[3]*a[7]-a[4]*a[6];F l=1/sqrtf(un[0]*un[0]+un[1]*un[1]+un[2]*un[2]);for(int k=0;k<3;k++)un[k]*=l;}
 F tn=map?0:tanf(a[6]*.00872664626f);
 #pragma omp parallel for schedule(dynamic,2)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){unsigned long long s=((unsigned long long)y*W+x)*2654435761ULL+99;double o[6]={0};F*q=out+((size_t)y*W+x)*8;int S=map?4:2,ok=0;F dep=0,ny=0;
  for(int j=0;j<S;j++){F p[3],n[3];F jx=map?(j%2+rnd(&s))/2:(j+.5f)/S,jy=map?(j/2+rnd(&s))/2:((j*.5f)+.25f);
   if(pts){F*z=Q+((size_t)y*W+x)*6;if(z[3]==0&&z[4]==0)continue;for(int k=0;k<3;k++){p[k]=z[k]+z[3+k]*1.2e-3f;n[k]=z[3+k];}{F A=(jx-.5f)*.002f,B=(jy-.5f)*.002f;p[2]+=B;if(fabsf(n[1])>.7f){p[0]+=A;p[1]-=(A*n[0]+B*n[2])/n[1];}else{p[1]+=A;p[0]-=(A*n[1]+B*n[2])/n[0];}}}
   else if(map){for(int k=0;k<3;k++){p[k]=a[k]+a[3+k]*(x+jx)/W+a[6+k]*(y+jy)/H+un[k]*a[9];n[k]=un[k];}}
   else{F d[3],X=((x+jx)/W*2-1+.0395833f)*tn*W/H,Y=(1-(y+jy)/H*2)*tn,l=0;for(int k=0;k<3;k++){d[k]=fw[k]+rt[k]*X+up[k]*Y;l+=d[k]*d[k];}l=1/sqrtf(l);for(int k=0;k<3;k++)d[k]*=l;F t;int g;if(!hit(a,d,1e9,&t,&g))continue;for(int k=0;k<3;k++)p[k]=a[k]+d[k]*t;nrm(g,n);if(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]>0)for(int k=0;k<3;k++)n[k]=-n[k];dep=t;}
   ny=n[1];ok++;gather(p,n,sp/S,bn,&s,o);
   F L[3],r=0,t;int g;for(int k=0;k<3;k++){L[k]=DOME[k]-p[k];r+=L[k]*L[k];}F R=sqrtf(r);for(int k=0;k<3;k++)L[k]/=R;F ct=L[0]*n[0]+L[1]*n[1]+L[2]*n[2];F O[3];for(int k=0;k<3;k++)O[k]=p[k]+n[k]*4e-4f;if(ct>0&&!hit(O,L,R-.12f,&t,&g))o[4]+=ct/(.45+r);}
  if(ok)for(int k=0;k<6;k++)q[k]=o[k]/ok;q[6]=ok?dep:0;q[7]=ny;}
 f=fopen(v[pts?7:map?16:13],"wb");fwrite(out,32,(size_t)W*H,f);fclose(f);return 0;}
