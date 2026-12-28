import json
P="materials-logic.mjs";M="materials.mjs"
line="reflectedLight.indirectDiffuse=sfAlbedo*(1.-vSfA.w)*sfE;"
pars=[P,"varying vec4 vSfA,vSfB,vSfC;varying vec3 vSfN,vSfP;\nuniform vec3 uSfSky,","uniform sampler2D uSfGi;\nvarying vec4 vSfA,vSfB,vSfC;varying vec3 vSfN,vSfP;\nuniform vec3 uSfSky,"]
def uni(png,flip):return [M,"uSfToe:{value:0}};","uSfToe:{value:0},uSfGi:{value:(()=>{const t=new THREE.TextureLoader().load('/gi-test/"+png+"',()=>{pending=true;});t.flipY="+flip+";t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t;})()}};"]
curve="#define GI(r,s) ((uSfSky*(s)+uSfGround*(2.33*(1.-(s))))*(1.95*sqrt(r)))\n"
ref=curve+"{vec2 g=texture2D(uSfGi,gl_FragCoord.xy/vec2(1920.,818.)).rg;float r=g.x*g.x*.4;sfE=(uSfSky*g.y+uSfGround*(1.-g.y))*(KKK*r)+uSfGlow*(vSfB.w*sfAo);}\n"
plate='''{float gDay=smoothstep(.6,2.,uSfSky.g);vec3 g0=normalize(vSfN);vec2 at=vec2(-1.);float hh=0.,h=vSfP.x*.363-vSfP.y*.932;
if(dot(g0,vec3(.363,-.932,0.))>.95&&h>-.93&&h<-.87&&vSfP.x>-.22&&vSfP.x<.96&&abs(vSfP.z)<.32){at=vec2((vSfP.x+.22)/.002,(vSfP.z+.32)/.002);hh=h+.935;}
h=vSfP.x<.04?vSfP.x*.16+vSfP.y*.987:vSfP.y;
if(g0.y>.95&&h>-.16&&h<-.12&&vSfP.x>-.49&&vSfP.x<.35&&abs(vSfP.z)<.27){at=vec2((vSfP.x+.49)/.002,(vSfP.z+.27)/.002+325.);hh=h+.16;}
vec3 g=at.x>=0.?texture2D(uSfGi,at/600.).rgb:vec3(0.);if(at.x>=0.&&abs(g.b*.064-hh)<.0025){float r=g.x*g.x*.4;sfE=mix(sfE,GI(r,g.y)+uSfGlow*(vSfB.w*sfAo),gDay);}%s}
'''
rest="else{float r=sfOpen*min(max(dot(sfN,sfB),0.)/sfFacing,1.5)+.006*sfAo*sfAo;sfE=mix(sfE,GI(r,smoothstep(-.35,.45,sfB.y))+uSfGlow*(vSfB.w*sfAo),gDay);}"
KV={"ref-ov":"23.5","ref-pe":"6.3","ref-co":"12.7"}
for n,g,png,fl in(("ref-ov",ref,"ref-ov.png","true"),("ref-pe",ref,"ref-pe.png","true"),("ref-co",ref,"ref-co.png","true"),("m1",curve+plate%"","atlas.png","false"),("m2",curve+plate%rest,"atlas.webp","false")):
    json.dump([pars,uni(png,fl),[P,line,g.replace('KKK',KV.get(n,'1.'))+line]],open(f"gi/{n}.json","w"))
