// SPDX-License-Identifier: GPL-2.0-only
// The cabin windows from outside: behind each pane the shader looks a little way into a lit cabin. No further triangle or picture. Colours: 示意.
import {CABIN} from "./cabin-windows-logic.mjs";

const f=x=>x.toFixed(4),{wall,floor,ceiling,bins,seats,window:pane}=CABIN;
/** Needs uToShip of cockpit-glass.mjs. */
const PARS=/*glsl*/`
/** What is seen from p on the pane in the direction d, both in the frame of the aircraft; 1 is a white surface close to the ceiling lights. */
vec3 insideCabin(vec3 p,vec3 d,float pixel){
  float s=p.z<0.?-1.:1.;p.z*=s;d.z*=s;p.z=min(p.z,${f(wall)});d.z=min(d.z,-.02);
  vec3 bin=vec3(.80,.78,.74),c;float t=(-${f(wall)}-p.z)/d.z;vec3 q=p+d*t;
  // The wall on the other side, with its own dark windows.
  vec2 w=vec2(abs(fract(q.x/.54)-.5)*.54,abs(q.y-${f(pane.y)}));
  float hole=1.-smoothstep(-.02,.03,length(max(w-vec2(.06,${f(pane.half-.06)}),0.))-.06);
  c=vec3(.66,.62,.56)*(.62+.38*smoothstep(-.4,1.1,q.y))*(1.-.86*hole);
  float k;
  if(d.y>1e-4){
    // Lockers on this side, seen from below, with the lights of the passenger units; then the lit ceiling; then the lockers opposite.
    k=(${f(bins.low)}-p.y)/d.y;vec3 a=p+d*k;
    if(k>0.&&k<t&&abs(a.z)>${f(bins.inner)}){t=k;float lamp=smoothstep(.10,.03,length(vec2(abs(fract(a.x/${f(seats.pitch)})-.5)*${f(seats.pitch)},abs(a.z)-1.12)));c=vec3(.50,.47,.42)+lamp*vec3(1.2,1.05,.8);}
    else{
      k=(${f(ceiling)}-p.y)/d.y;a=p+d*k;float l=(-${f(bins.inner)}-p.z)/d.z;
      if(k<t&&k<l){t=k;c=vec3(1.05,1.,.92)+.75*smoothstep(.16,.02,abs(abs(a.z)-${f(bins.inner-.1)}));}
      else if(p.y+d.y*l>${f(bins.low)}&&l<t){t=l;c=bin*(.78+.35*smoothstep(${f(bins.low)},${f(ceiling)},p.y+d.y*l));c*=1.-.45*smoothstep(.02,.0,abs(fract((p.x+d.x*l)/1.08)-.5)*1.08);}
    }
  }else{k=(${f(floor)}-p.y)/min(d.y,-1e-4);if(k<t){t=k;c=vec3(.12,.12,.13);}}
  // The backs of the seats stand across: the ray meets the next few of them. From the side one sees how thick they are.
  float way=d.x<0.?-1.:1.,row=way>0.?ceil(p.x/${f(seats.pitch)}):floor(p.x/${f(seats.pitch)});
  for(int i=-1;i<3;i++){
    float x=(row+way*float(i))*${f(seats.pitch)};vec2 e=(vec2(-way,way)*${f(seats.thick/2)}+x-p.x)/(abs(d.x)<1e-3?way*1e-3:d.x);
    float from=max(e.x,.03),to=min(e.y,t);if(from>=to)continue;
    vec3 a=p+d*from;float side=abs(a.z)-${f(seats.aisle)},place=abs(fract(side/.49)-.5);
    float top=${f(seats.top)}-.16*smoothstep(.30,.5,place);
    if(side>0.&&side<1.47&&a.y<top){t=from;c=mix(vec3(.022,.034,.060),vec3(.22,.20,.18),smoothstep(${f(seats.top-.21)},${f(seats.top-.19)},a.y))*(.55+.6*smoothstep(.1,.7,a.y));break;}
  }
  // Too small to tell shapes apart it is a warm light.
  return mix(c,vec3(.74,.69,.61),smoothstep(.02,.09,pixel));
}
/** c: what the pane mirrors; blind: see blindByte(); outer: light that falls on it from outside. */
vec3 cabinWindow(vec3 c,vec3 at,vec3 v,float blind,vec3 outer,vec3 lamp){
  vec3 p=(uToShip*vec4(at,1.)).xyz,d=-(mat3(uToShip)*v);float pixel=length(fwidth(p)),down=clamp((blind*255.-128.)/127.,0.,1.);
  float edge=${f(pane.y+pane.half)}-down*${f(2*pane.half)},cover=down>.99?1.:down<.01?0.:smoothstep(-.004-pixel*.5,.004+pixel*.5,p.y-edge);
  // A closed blind is a pale sheet that lets hardly any light through.
  vec3 sheet=vec3(.50,.48,.44)*outer+lamp*.035,cabin=insideCabin(p,d,pixel)*(lamp+.10*outer);
  // Close to its edge the pane is shaded by the deep frame around it.
  return c+mix(cabin,sheet,cover)*.82;
}`;
/** For createOutsideMaterial(): panes with this lamp number; before: what else is special there. */
export const withCabinWindows=(before,lamp)=>({...before,pars:before.pars+PARS,
  colour:`if(vLamp==${lamp})c=cabinWindow(c-lamps[${lamp-1}]*base.rgb,vWorld,v,vSurface.z,lit,lamps[${lamp-1}]);\n${before.colour}`});
