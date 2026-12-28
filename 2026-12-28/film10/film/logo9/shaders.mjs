// The stage of the mark, drawn slowly and well: every picture is the mean of many, each with its own instant, place on the lens and place on the lamps.
export const NOISE=/*glsl*/`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return s;}`;
export const LIGHTS=/*glsl*/`
#define N 10
uniform vec3 lp[N],ld[N],lc[N];uniform vec4 lk[N];uniform mat4 lm[3];uniform highp sampler2D ls0,ls1,ls2; // lk: cosine inside, cosine outside, map of the shadow, radius
float shadow(int k,vec3 p){
  vec4 q=lm[k]*vec4(p,1.);vec3 s=q.xyz/q.w*.5+.5;if(q.w<=0.||any(lessThan(s.xy,vec2(0.)))||any(greaterThan(s.xy,vec2(1.))))return 1.;
  float far=k==0?texture2D(ls0,s.xy).r:k==1?texture2D(ls1,s.xy).r:texture2D(ls2,s.xy).r;return far+.05>length(q.w)?1.:0.;}
/** What lamp i sends to p, without the distance to the eye. */
vec3 lampAt(int i,vec3 p,out vec3 l,out float d){
  l=lp[i]-p;d=length(l);l/=d;vec3 c=lc[i]/(d*d+lk[i].w);
  if(lk[i].x>-1.5){float a=dot(-l,ld[i]);c*=smoothstep(lk[i].y,lk[i].x,a)+.012*smoothstep(-.1,.9,a);}
  if(max(c.r,max(c.g,c.b))<1e-5)return vec3(0.);
  int k=int(lk[i].z);if(k>=0)c*=shadow(k,p);return c;}`;
export const VERTEX=/*glsl*/`
attribute float kind;varying vec3 vP,vN,vL,vM;varying float vK;uniform mat3 turn;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vL=position;vM=normal;vN=normalize(turn*normal);vK=kind;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const SURFACE=/*glsl*/`
varying vec3 vP,vN,vL,vM;varying float vK;
uniform vec3 eye,glow,base;uniform float mode,mirror,calm,frost,melt,lit,time,own,front;uniform vec2 dims;uniform sampler2D field;uniform vec4 boxed; // mode: 0 aircraft, 1 bar of the mark, 2 letter, 3 small letter
${NOISE}${LIGHTS}
/** The dark hall around: a little cold light from above and two narrow lamps far behind, for the edges. */
vec3 hall(vec3 d,float r){
  vec3 c=vec3(.0045,.0062,.0095)*(smoothstep(-.3,1.,d.y)+.25);
  float s=mix(90.,6.,r);c+=vec3(.20,.30,.44)*pow(max(0.,dot(d,normalize(vec3(-.86,.34,-.38)))),s)*mix(1.,.12,r);
  c+=vec3(.12,.18,.28)*pow(max(0.,dot(d,normalize(vec3(.9,.42,-.15)))),s)*mix(1.,.12,r);
  c+=vec3(.05,.07,.10)*exp(-pow((d.y-.62)/mix(.06,.4,r),2.));return c;}
float ggx(float nh,float a){float q=nh*nh*(a*a-1.)+1.;return a*a/(3.14159*q*q);}
/** Ice ferns: ridges of a bent noise. x: height, y: how much ice there is. */
vec2 ice(vec2 p){
  vec2 b=p+.55*vec2(vn(p*1.7),vn(p*1.7+19.))+.18*vec2(vn(p*6.3),vn(p*6.3+7.));float s=0.,a=.5,k=1.;vec2 q=b*2.3;
  for(int i=0;i<5;i++){float r=1.-abs(2.*vn(q)-1.);r*=r;s+=a*r*k;k=clamp(r*1.6,0.,1.);q=mat2(1.6,1.2,-1.2,1.6)*q+3.;a*=.55;}
  vec2 z=floor(p*13.+b*3.),f=fract(p*13.+b*3.);float near=9.,next=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y)+h22(z+vec2(x,y))-f;float d=dot(o,o);if(d<near){next=near;near=d;}else next=min(next,d);}
  s+=.055*smoothstep(.0,.30,sqrt(next)-sqrt(near))-.03;return vec2(s,fbm(p*.9));}
void main(){
  if(mirror>.5&&vP.y<0.)discard;
  float gone=0.;if(mode<.5&&front<4.){float e=front-vP.z+1.6*(fbm(vP.xy*1.3+vP.z*.4)-.5)*2.;if(e<0.)discard;gone=exp(-e*3.2);} // it goes from the nose to the tail
  vec3 n=normalize(vN),v=normalize(eye-vP);if(dot(n,v)<0.&&mode<.5)n=-n;
  vec3 albedo=base,emit=vec3(0.);float rough=.4,metal=0.,trans=0.;
  if(mode<.5){ // aircraft: vK 0 paint, 1 glass, 2 bare metal, 3 window of the cabin, 4 window of the flight deck
    albedo=vec3(.62,.64,.66);rough=.32;
    if(vK>.5&&vK<1.5){albedo=vec3(.01);rough=.06;}else if(vK>2.5&&vK<3.5){albedo=vec3(.02);emit=vec3(1.,.72,.42)*glow.x;rough=.1;}else if(vK>3.5){albedo=vec3(.01);emit=vec3(1.,.62,.30)*glow.y;rough=.05;}
    emit+=vec3(1.,.42,.06)*gone*5.;
  }else if(mode<1.5){ // a bar: amber acrylic, lit from within
    // amber glass in a frame of dark metal, with a bright thread inside
    vec2 in2=vec2(min(vL.x,dims.x-vL.x),dims.y*.5-abs(vL.y));float rim=min(in2.x,in2.y),glass=abs(vM.z)>.75?smoothstep(.10,.135,rim):0.,deep=smoothstep(.10,.55,rim);
    albedo=mix(vec3(.26,.27,.29),vec3(.09,.045,.01),glass);metal=1.-glass;rough=mix(.28,.10,glass);
    emit=glow*lit*mix(.012,.30+.75*deep*deep+.10*vn(vL.xy*vec2(1.3,2.1)),glass);emit+=vec3(1.,.72,.36)*lit*glass*2.2*smoothstep(.45,1.,rim/(.5*min(dims.x,dims.y)));
  }else{
    bool front=vM.z>.75;vec2 q=abs(vM.z)>.6?vL.xy:abs(vM.x)>.6?vL.zy+3.7:vL.xz+9.1;
    float in3=front?texture2D(field,(vL.xy-boxed.xy)/boxed.zw).r:0.,glass=smoothstep(.66,.74,in3); // a frame of brushed metal around milk glass
    albedo=mix(vec3(.34,.36,.39),vec3(.42,.46,.50),glass);metal=1.-glass;rough=mix(.26+.12*vn(vec2(q.x*60.,q.y*1.5)),.10,glass);
    emit=glow*lit*mix(.018,.66+.46*smoothstep(.74,1.,in3)+.10*(vn(q*1.4)-.5),glass);
  }
  if(frost>0.&&mode>.5){ // ice that goes from the top down as the lamps warm it; the edge is wet
    vec2 q=(abs(vM.z)>.6?vL.xy:abs(vM.x)>.6?vL.zy+3.7:vL.xz+9.1)*own;float e=.012;vec2 c=ice(q);
    float line=melt-vL.y*own*.16-.55*c.y+.25*c.x,cover=frost*smoothstep(.02,.16,line);
    if(cover>.003){
      float dx=ice(q+vec2(e,0.)).x-c.x,dy=ice(q+vec2(0.,e)).x-c.x;vec3 t=abs(vM.z)>.6?vec3(1,0,0):abs(vM.x)>.6?vec3(0,0,1):vec3(1,0,0),b=abs(vM.y)>.6?vec3(0,0,1):vec3(0,1,0);
      n=normalize(n-(t*dx+b*dy)*2.6*cover);float thick=clamp(.25+c.x*1.5,0.,1.)*cover;
      albedo=mix(albedo,vec3(.72,.84,.97)*(.35+.9*c.x),thick);metal*=1.-thick;rough=mix(rough,.42,thick);emit*=1.-.62*thick;trans=thick*.35;
      vec2 cell=floor(q*46.);vec2 r=h22(cell);vec3 g=normalize(vec3(r-.5,.55));vec3 h=normalize(v+vec3(0.,.4,.0));emit+=vec3(.75,.9,1.)*pow(max(0.,dot(normalize(n+.7*(g.x*t+g.y*b)),h)),160.)*thick*.18*step(.82,h21(cell+3.));
    }else rough=mix(rough,.08,frost*smoothstep(-.10,.02,line));
  }
  vec3 f0=mix(vec3(.04),albedo,metal),sum=emit;float nv=max(.02,dot(n,v)),a=max(.03,rough*rough);
  for(int i=0;i<N;i++){
    if((i==2||i>7&&frost<.5)&&mode>.5&&mode<1.5)continue;vec3 l;float d;vec3 c=lampAt(i,vP+n*.02,l,d);if(c==vec3(0.))continue;float raw=dot(n,l),nl=max(0.,raw);
    vec3 h=normalize(l+v);float nh=max(0.,dot(n,h)),vh=max(0.,dot(v,h));vec3 f=f0+(1.-f0)*pow(1.-vh,5.);
    float g=.5/(nl*sqrt(nv*nv*(1.-a*a)+a*a)+nv*sqrt(nl*nl*(1.-a*a)+a*a)+1e-4);
    sum+=c*nl*(albedo*(1.-metal)*.3183+f*min(60.,ggx(nh,a)*g));sum+=c*trans*albedo*.3183*max(0.,-raw*.8+.2);
  }
  vec3 f=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);sum+=hall(reflect(-v,n),rough)*f*2.2+albedo*(1.-metal)*vec3(.004,.0055,.008);
  if(mirror>.5&&mode>1.5&&mode<2.5)sum*=mix(1.,.05,calm*smoothstep(.1,1.7,vP.y)); // the higher up, the more a wet floor scatters it: so the words in front stay easy to read
  gl_FragColor=vec4(sum,1.);
}`;
export const FLOOR=/*glsl*/`
varying vec3 vP,vN,vL,vM;varying float vK;uniform vec3 eye;uniform sampler2D image;uniform mat4 through;uniform float time;uniform vec4 dice;
${NOISE}${LIGHTS}
float ggx(float nh,float a){float q=nh*nh*(a*a-1.)+1.;return a*a/(3.14159*q*q);}
void main(){
  vec2 p=vP.xz;vec3 v=normalize(eye-vP);float far=length(eye-vP);
  float pool=smoothstep(.38,.58,fbm(p*.16+4.)+.12*vn(p*1.1)-.16*smoothstep(40.,62.,p.y)),grain=vn(p*38.)*.6+vn(p*90.)*.4,keep=exp(-far*.03);
  float e=.05;vec2 w=p*2.2+vec2(time*.25,time*.16);vec2 ripple=vec2(vn(w+vec2(e,0.))-vn(w-vec2(e,0.)),vn(w+vec2(0.,e))-vn(w-vec2(0.,e)))/(2.*e);
  vec3 n=normalize(vec3(ripple.x*.006*pool+(1.-pool)*(vn(p*17.)-.5)*.16*keep,1.,ripple.y*.006*pool+(1.-pool)*(vn(p*17.+9.)-.5)*.16*keep));
  float rough=mix(.40,.045,pool),a=rough*rough+.002;vec3 albedo=vec3(.028,.029,.031)*(.6+.8*grain)*mix(1.,.45,pool);
  // the picture from under the floor, scattered along the line of sight as wet asphalt does
  float r=rough*rough*1.9,t=6.28318*dice.x,q=r*sqrt(dice.y);vec4 s=through*vec4(vP,1.);vec2 uv=s.xy/s.w;
  uv+=vec2(cos(t)*q*.13+n.x*.35,sin(t)*q*.95+n.z*.55)*mix(1.,.35,clamp(far/70.,0.,1.));
  float fresnel=.03+.97*pow(1.-max(0.,v.y),5.);vec3 sum=min(texture2D(image,clamp(uv,.001,.999)).rgb,vec3(30.))*fresnel*mix(.30,.80,pool);
  float nv=max(.02,dot(n,v));
  for(int i=0;i<N;i++){vec3 l;float d;vec3 c=lampAt(i,vP+vec3(0.,.02,0.),l,d);if(c==vec3(0.))continue;float nl=max(0.,dot(n,l));vec3 h=normalize(l+v);float nh=max(0.,dot(n,h)),b=max(a,.02);
    float g=.5/(nl*sqrt(nv*nv*(1.-b*b)+b*b)+nv*sqrt(nl*nl*(1.-b*b)+b*b)+1e-4);sum+=c*nl*(albedo*.3183+(.03+.97*pow(1.-max(0.,dot(v,h)),5.))*min(14.,ggx(nh,b)*g));}
  gl_FragColor=vec4(sum,1.);
}`;
// light in the air: steps along the line of sight, with the shadows of the letters in it
export const AIR=/*glsl*/`
varying vec2 vUv;uniform highp sampler2D depth;uniform mat4 back;uniform vec3 eye;uniform float time,haze;uniform vec4 dice;uniform vec3 above; // above: what the hall gives to the mist
${NOISE}${LIGHTS}
float thick(vec3 p){vec3 q=p*vec3(.13,.24,.13)+vec3(time*.10,-time*.02,time*.05);float n=vn3(q)*.62+vn3(q*2.7+5.)*.28+vn3(q*6.1)*.10;
  return haze*(smoothstep(.25,.85,n)*1.5+.22)*(exp(-max(0.,p.y)*.20)+.10);}
void main(){
  float z=texture2D(depth,vUv).r;vec4 q=back*vec4(vUv*2.-1.,z*2.-1.,1.);vec3 to=q.xyz/q.w-eye;float far=min(length(to),130.);vec3 d=to/length(to);
  const int M=18;float r=fract(h21(gl_FragCoord.xy)+dice.z),at=0.,left=1.;vec3 sum=vec3(0.);
  for(int i=0;i<M;i++){ // shorter steps near the eye
    float u0=float(i)/float(M),u1=float(i+1)/float(M);u0=u0*u0;u1=u1*u1;float s=(u1-u0)*far;vec3 p=eye+d*(u0+(u1-u0)*r)*far;if(p.y<0.)break;
    float k=thick(p);vec3 got=above;
    for(int j=0;j<8;j++){vec3 l;float dist;vec3 c=lampAt(j,p,l,dist);float m=dot(l,d),g=j<2||j==3?.72:.30;got+=c*(1.-g*g)/pow(max(.02,1.+g*g-2.*g*m),1.5)*.0796;}
    float ext=k*.9;sum+=left*got*k*s;left*=exp(-ext*s);}
  gl_FragColor=vec4(sum,left);
}`;
export const FULL=/*glsl*/`varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export const FAR=/*glsl*/`varying vec3 vP;uniform vec3 lamp;void main(){gl_FragColor=vec4(length(vP-lamp),0.,0.,1.);}`;
// everything the lens does: the glow, the stars of the lamps with the formula of the site (src/lamp-stars.mjs), the film
export const LENS=/*glsl*/`
varying vec2 vUv;uniform sampler2D sum,b0,b1,b2,b3,b4,words;uniform float gain,time,fade,say,glare;uniform vec2 size;uniform vec4 star[8];uniform vec3 tone[8];
${NOISE}
float ray(vec2 at,vec2 way,float reach,float core){float along=abs(dot(at,way))/reach,off=abs(dot(at,vec2(-way.y,way.x)));if(along>=1.)return 0.;float left=1.-along,wide=(.55+core*.16*left)*size.x/960.;return exp(-off*off/(wide*wide))*left*left*left;}
vec3 starAt(vec2 at,vec4 s,vec3 c){ // s: place, size, strength
  float k=s.z*size.x/960.,r=length(at),core=k,halo=k*17.,reach=k*24.;if(s.w<=0.)return vec3(0.);float h=r/halo;
  float white=exp(-r*r/(core*core)*1.6)*1.5,soft=h<1.?(.50*exp(-h*h*26.)+.17*exp(-h*4.2))*(1.-h)*(1.-h):0.;
  float rays=ray(at,vec2(.940,.342),reach,core)+.85*ray(at,vec2(.342,.940),reach*.86,core)+ray(at,vec2(-.342,.940),reach,core)+.85*ray(at,vec2(-.940,.342),reach*.86,core)+.5*(ray(at,vec2(.731,.682),reach*.55,core)+ray(at,vec2(-.682,.731),reach*.6,core)+ray(at,vec2(-.052,.9986),reach*.5,core));
  float a=1.-abs(at.x)/(reach*2.6),line=a>0.?.6*a*a*a*exp(-at.y*at.y/pow(max(1.,core*.16),2.)):0.;float m=max(c.r,max(c.g,c.b));
  return (c*(soft+rays*.85)+mix(c,vec3(m),.75)*white+mix(c,m*vec3(.62,.8,1.),.7)*line)*s.w;}
vec3 film(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 c=vUv-.5;float edge=dot(c,c);vec3 x;for(int i=0;i<3;i++){float k=1.+(float(i)-1.)*.0022*edge*4.;x[i]=texture2D(sum,.5+c*k)[i];}
  vec3 g=texture2D(b0,vUv).rgb*.30+texture2D(b1,vUv).rgb*.26+texture2D(b2,vUv).rgb*.20+texture2D(b3,vUv).rgb*.14+texture2D(b4,vUv).rgb*.10;x=mix(x,g,glare);
  for(int i=0;i<8;i++)x+=starAt((vUv-star[i].xy)*size,star[i],tone[i]);
  x*=gain*(1.-1.05*edge);x=film(x);x=pow(x,vec3(1./2.2));
  float n=h21(gl_FragCoord.xy+fract(time*7.31)*917.)-.5;x+=n*.022*(1.-.6*dot(x,vec3(.333)));
  vec4 w=texture2D(words,vUv);x=mix(x,w.rgb,w.a*say);
  gl_FragColor=vec4(x*fade,1.);
}`;
export const DOWN=/*glsl*/`varying vec2 vUv;uniform sampler2D image;uniform vec2 one;uniform float first;
void main(){vec3 s=vec3(0.);float w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){float k=exp(-float(x*x+y*y)*.32);vec3 c=texture2D(image,vUv+vec2(x,y)*one).rgb;if(first>.5)c/=1.+max(c.r,max(c.g,c.b))*.02;s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`;
export const UP=/*glsl*/`varying vec2 vUv;uniform sampler2D image;uniform vec2 one;uniform vec2 way;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)*.09);s+=texture2D(image,vUv+way*one*float(i)).rgb*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`;
export const JOIN=/*glsl*/`varying vec2 vUv;uniform sampler2D image,air;uniform float share;void main(){vec4 a=texture2D(air,vUv);vec3 c=texture2D(image,vUv).rgb*a.a+a.rgb;gl_FragColor=vec4(min(c,vec3(400.))*share,share);}`;
