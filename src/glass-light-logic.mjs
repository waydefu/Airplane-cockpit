// SPDX-License-Identifier: GPL-2.0-only
// Light on and behind glass: shader text for the displays, the small windows, the tablets, the lamps and the lit figures.
// materials.mjs puts it into their materials. No three.js, no DOM.
const f=x=>{const s=String(Math.round(x*1e5)/1e5);return /\./.test(s)?s:s+".";};
/**
 * Everything the glass of a display does to its picture, for main displays, small windows and tablets alike. The picture is
 * turned down after dark (shown so; the brightness knobs are not built): nearly all colours by the same part, so that white on
 * the sky is as clear as by day, and only what is dark already keeps its light, so that red stays readable. Seen
 * from the side a liquid crystal loses light. The coating lets a weak image of the windows through and spreads a little
 * daylight, less near the upper edge, which the glareshield shades: so black is never empty by day. The bezel stands a
 * little above the glass and shades its edge, and its lower lip catches some light. aSfRim: distances to the four edges
 * of the glass in millimetres, see screenRim().
 */
export const SCREEN={dim:.3,knee:.15,side:.4,mirror:.016,veil:.003,shade:1.6,lip:.006};
export const SCREEN_VERTEX_PARS="\nattribute vec4 aSfRim;varying vec4 vSfRim;varying vec3 vSfN,vSfP;";
export const SCREEN_VERTEX_MAIN="\nvSfRim=aSfRim;vSfN=mat3(modelMatrix)*normal;vSfP=(modelMatrix*vec4(transformed,1.)).xyz;";
export const SCREEN_FRAGMENT_PARS="\nvarying vec4 vSfRim;varying vec3 vSfN,vSfP;uniform vec3 uSfSky,uSfGround,uSfRoom;uniform float uSfDim;uniform mediump samplerCube uSfCube;";
/** What of a linear luminance is left; dim: 0 by day, SCREEN.dim at night. The shaders below do the same. */
export const turnedDown=(y,dim)=>y*(1-dim*y/(y+SCREEN.knee));
/**
 * Highest linear light a reflection may add to a screen that is seen from the front: black stays black there, also on
 * the screens that lie flat below the windows. Seen from the side it may be more, as on every glass.
 */
export const SCREEN_LIMIT=.008,SCREEN_GRAZING=.03;
export const SCREEN_FRAGMENT_MAIN=`
{
vec3 n=normalize(vSfN),v=normalize(cameraPosition-vSfP);float c=dot(n,v);if(c<0.){n=-n;c=-c;}
vec4 r=textureLod(uSfCube,reflect(-v,n),.6);float k=1.-c;k*=k;
vec3 p=gl_FragColor.rgb;float y=dot(p,vec3(.2126,.7152,.0722));p*=(1.-uSfDim*y/(y+${f(SCREEN.knee)}))*(1.-${f(SCREEN.side)}*k);
vec3 add=((r.r*uSfSky+r.g*uSfGround)*.5+r.b*uSfRoom)*(${f(SCREEN.mirror)}+.25*k*k*(1.-c))+uSfSky*(${f(SCREEN.veil)}*(.4+1.2*vSfRim.y/(vSfRim.y+vSfRim.w)));
vec2 e=min(vSfRim.xy,vSfRim.zw);float s=smoothstep(-.4,${f(SCREEN.shade)},min(e.x,e.y));
float g=sin(vSfP.z*61.+sin(vSfP.y*43.)*2.)*sin(vSfP.y*57.+sin(vSfP.z*37.)*2.3);g=smoothstep(.55,.95,g*.5+.5)*(.75+.25*sin((vSfP.z*.8+vSfP.y)*420.));
add*=1.6+2.2*g;add*=1./(1.+add/((1.+1.5*g)*2.*${f(SCREEN_LIMIT)}+${f(SCREEN_GRAZING)}*k));
gl_FragColor.rgb=(p+add)*(.35+.65*s)+uSfRoom*(${f(SCREEN.lip)}*max(0.,1.-abs(vSfRim.w-.35)*2.));
}`;
/**
 * Lamps and lit figures: their colours in the source pictures are purer than any real filter gives, so a part of the
 * grey of the same brightness is mixed in. SF_AMBER: the windows of the flight control unit have one colour.
 */
export const LAMP_PARS="\nuniform float uSfDim;uniform vec3 uSfSky,uSfRoom;";
export const LAMP_FRAGMENT=`
{
vec3 add=vec3(0.);float l=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
#ifdef SF_AMBER
gl_FragColor.rgb=vec3(1.64,.9,.15)*l;add=uSfSky*.0045+uSfRoom*.012; // the window has a pane in front, which is never empty by day
#else
gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(l),.22);
#endif
gl_FragColor.rgb=gl_FragColor.rgb*(1.-uSfDim*l/(l+${f(SCREEN.knee)}))+add/(1.+add/${f(SCREEN_LIMIT)});
}`;
/**
 * Distances of every corner of a flat screen to its left, upper, right and lower edge in millimetres. The edges are where
 * the picture ends, so position and uv suffice; v runs downwards as in our canvases. Null if the mesh is not flat like that.
 */
export function screenRim(position,uv){
  const n=uv.length/2,at=i=>[0,1,2].map(k=>position[i*3+k]);
  let low=[Infinity,Infinity],high=[-Infinity,-Infinity];
  for(let i=0;i<n;i++)for(const k of [0,1]){low[k]=Math.min(low[k],uv[i*2+k]);high[k]=Math.max(high[k],uv[i*2+k]);}
  // Three corners that are not in line tell how far one step of u and of v reaches.
  const a=at(0),d=i=>[uv[i*2]-uv[0],uv[i*2+1]-uv[1]];let best=0,pair=null;
  for(let i=1;i<n;i++)for(let j=i+1;j<n;j++){const p=d(i),q=d(j),area=p[0]*q[1]-p[1]*q[0];if(Math.abs(area)>Math.abs(best)){best=area;pair=[i,j];}}
  if(!pair)return null;
  const [p,q]=pair.map(d),[b,c]=pair.map(i=>at(i).map((x,k)=>x-a[k]));
  const reach=(s,t)=>Math.hypot(...b.map((x,k)=>(x*s+c[k]*t)/best))*1000,wide=reach(q[1],-p[1]),tall=reach(-q[0],p[0]);
  const out=new Float32Array(n*4);
  for(let i=0;i<n;i++)out.set([(uv[i*2]-low[0])*wide,(uv[i*2+1]-low[1])*tall,(high[0]-uv[i*2])*wide,(high[1]-uv[i*2+1])*tall],i*4);
  return out;
}
