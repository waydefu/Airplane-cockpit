// The mark: the aircraft symbol of the attitude indicator, as in the icon of the site. Everything is drawn from the time, so each frame can be repeated.
const AMBER="#ffb23a",HOT="#fff1d6",INK="#f3f0ea";const clamp=x=>Math.max(0,Math.min(1,x)),ease=u=>1-(1-clamp(u))**3,io=u=>{u=clamp(u);return u*u*(3-2*u);};
function body(c,s,dot,part){ // a front view: fuselage, wings with an engine each, fin
  const w=clamp(part/.62),e=clamp((part-.3)/.3),f=clamp((part-.45)/.55);if(dot)c.fillRect(-24*s,-24*s,48*s,48*s);if(!part)return;
  for(const k of [1,-1]){const box=(x0,x1,y0,y1)=>c.fillRect(Math.min(k*x0,k*x1)*s,y0*s,(x1-x0)*s,(y1-y0)*s);box(39,39+185*w,-11,11);if(e)box(74,106,10.5,11+33*e);}
  if(f)c.fillRect(-7*s,(-39-56*f)*s,14*s,56*f*s);}
function mark(c,x,y,s,{dot=1,wings=1,glow=1,unlit=0}={}){
  c.save();c.translate(x,y);if(unlit){c.globalAlpha=unlit;c.fillStyle="#25272c";body(c,s,1,1);c.globalAlpha=1;}
  const layer=(col,blur,a)=>{c.save();c.globalAlpha=a*(wings?1:dot);c.shadowColor=col;c.shadowBlur=blur;c.fillStyle=col;body(c,s,dot,wings);c.restore();};
  c.globalCompositeOperation="lighter";if(glow>0){layer(AMBER,150*s,.35*glow);layer(AMBER,60*s,.45*glow);}c.globalCompositeOperation="source-over";if(dot||wings)layer(AMBER,14*s*glow,1);if(glow>.02)layer(HOT,0,clamp(glow-.25)*.9);c.restore();}
function words(c,t,x,y,px,{font="700",family="Noto Sans TC",track=.3,color=INK,a=1}={}){if(a<=0)return;c.save();c.globalAlpha*=a;c.font=`${font} ${px}px "${family}"`;c.letterSpacing=track*px+"px";c.textAlign="center";c.textBaseline="alphabetic";c.fillStyle=color;c.fillText(t,x+track*px/2,y);c.restore();}
const flick=(t,on)=>on.some(([a,b])=>t>=a&&t<b);
const NAME={zh:"冷艙",en:"COLD & DARK",sub:"A320 網頁駕駛艙"};
// the beginning: the switch is pressed and nothing comes on
function dead(c,W,H,t){const s=W/1280;c.fillStyle="#000";c.fillRect(0,0,W,H);const lit=flick(t,[[.80,.86],[.92,.96],[1.62,1.66]])?.85:0;mark(c,W/2,H*.49,1.0*s,{dot:lit,wings:0,glow:lit*.6,unlit:io(t/.6)*(1-io((t-2.2)/.3))});}
// the end: the dot lights, the wings run out, the horizon passes, the name appears
function alive(c,W,H,t){const s=W/1280;c.fillStyle="#000";c.fillRect(0,0,W,H);const push=1+.022*clamp(t/5);c.save();c.translate(W/2,H/2);c.scale(push,push);c.translate(-W/2,-H/2);
  const up=io((t-.95)/.55),y=H*(.49-.13*up),d=t<.04?0:flick(t,[[.10,.16]])?.25:1,w=io((t-.42)/.62),flash=t<.42?.75:Math.max(.42,1.7*Math.exp(-(t-.42)/.45));
  if(t>.42){const u=ease((t-.42)/.5),a=(1-clamp((t-.55)/.75))*.9,g=c.createLinearGradient(W/2-W*.6*u,0,W/2+W*.6*u,0);g.addColorStop(0,"rgba(255,178,58,0)");g.addColorStop(.5,`rgba(255,225,170,${a})`);g.addColorStop(1,"rgba(255,178,58,0)");c.fillStyle=g;c.fillRect(0,y-1.2*s,W,2.4*s);
    const r=c.createRadialGradient(W/2,y,0,W/2,y,W*.5);r.addColorStop(0,`rgba(255,170,60,${.26*Math.exp(-(t-.42)/.5)})`);r.addColorStop(1,"rgba(255,170,60,0)");c.fillStyle=r;c.fillRect(0,0,W,H);}
  if(d)mark(c,W/2,y,1.0*s,{dot:d,wings:w,glow:flash});
  const n=[...NAME.zh],px=104*s,gap=px*(1.34+.10*(1-ease((t-1.15)/1.4)));n.forEach((ch,i)=>{const off=(i-(n.length-1)/2)*gap,a=io((t-1.15-Math.abs(i-(n.length-1)/2)*.09)/.42);words(c,ch,W/2+off,H*.615,px,{track:0,a});});
  words(c,NAME.en,W/2,H*.695,25*s,{family:"B612",track:.62,color:AMBER,a:io((t-1.65)/.5)});words(c,NAME.sub,W/2,H*.775,23*s,{font:"400",track:.3,color:"#a9a59c",a:io((t-2.0)/.5)});
  c.restore();}
// the last card: three numbers, one after the other, then the address is written
function last(c,W,H,t){const s=W/1280;c.fillStyle="#000";c.fillRect(0,0,W,H);mark(c,W/2,H*.18,.34*s,{glow:.3});
  (EN?[["72","switches and knobs that work"],["2","engines to start"],["1","link, and you are there"]]:[["72","個開關與旋鈕能操作"],["2","具引擎能啟動"],["1","個網址就到"]]).forEach(([n,l],i)=>{const a=io((t-.15-i*.55)/.16),x=W/2+(i-1)*318*s,z=1+.12*(1-ease((t-.15-i*.55)/.35));if(a<=0)return;c.save();c.translate(x,H*.40);c.scale(z,z);words(c,n,0,0,92*s,{family:"B612",track:.02,a});c.restore();words(c,l,x,H*.475,(EN?20:23)*s,{font:"400",track:EN?.02:.12,color:"#c9c5bc",a});});
  const url="waydefu.github.io/Airplane-cockpit",k=Math.floor(clamp((t-1.95)/1.25)*url.length),a=io((t-1.75)/.2);if(a>0){c.save();c.globalAlpha=a;const w=760*s,h=66*s,x=W/2-w/2,y=H*.60;const go=t>3.45;c.fillStyle=go&&t<3.62?"#3a2f1c":"#17191d";c.strokeStyle=go?AMBER:"#4a4d55";c.lineWidth=2*s;c.beginPath();c.roundRect(x,y,w,h,h/2);c.fill();c.stroke();
    c.font=`400 ${29*s}px "B612"`;c.textBaseline="middle";c.textAlign="left";c.fillStyle=INK;const full=c.measureText(url).width,x0=W/2-full/2;c.fillText(url.slice(0,k),x0,y+h/2+1*s);if(t<3.45&&(t*2.4%1<.6||k<url.length))c.fillRect(x0+c.measureText(url.slice(0,k)).width+3*s,y+16*s,2.5*s,h-32*s);c.restore();}
  words(c,EN?"Free. Nothing to install. Phone or computer.":"免費．不用安裝．手機和電腦都能開",W/2,H*.785,24*s,{font:"400",track:EN?.04:.16,color:"#d8d4cb",a:io((t-3.5)/.35)});if(EN)words(c,"Website in Traditional Chinese",W/2,H*.835,19*s,{font:"400",track:.04,color:"#a9a59c",a:io((t-3.5)/.35)});}
function credits(c,W,H){const s=W/1280;c.fillStyle="#000";c.fillRect(0,0,W,H);(EN?["Take-off and climb are flown by a demonstration; you cannot fly them yourself yet","Not an Airbus product. Not certified flight training equipment.","Pictures rendered in advance with our own 3D engine. Fictional radio script, synthetic voices."]:["起飛與爬升由示範程式操作，還不能自己駕駛","非 Airbus 官方產品．非經認證的飛行訓練設備","畫面以本站 3D 引擎預先算圖．通話為虛構腳本、電腦合成語音"]).forEach((l,i)=>words(c,l,W/2,H*(.36+i*.065),(EN?23:26)*s,{font:"400",track:EN?.01:.06,color:"#c9c3b8"}));
  [(EN?"Music: Titan by":"Music: “Titan” by")+" Scott Buckley, CC BY 4.0, www.scottbuckley.com.au (mixed with sound effects)",EN?"Film and flight deck model: GPL-2.0, FlightGear A320-family contributors. Sources: see the website (Traditional Chinese).":"影片與駕駛艙模型：GPL-2.0，FlightGear A320-family 貢獻者．來源見網站"].forEach((l,i)=>words(c,l,W/2,H*(.62+i*.05),(EN?19:20)*s,{font:"400",track:EN?.01:.03,color:"#98938a"}));}
// three names to choose from
function board(c,W,H,rows){const s=W/1280;c.fillStyle="#0b0c0f";c.fillRect(0,0,W,H);rows.forEach((r,i)=>{const h=H/rows.length,y=i*h;c.save();c.beginPath();c.rect(0,y+5*s,W,h-10*s);c.clip();c.fillStyle="#000";c.fillRect(0,y+5*s,W,h-10*s);
  words(c,r.k,46*s,y+62*s,38*s,{family:"B612",track:0,color:AMBER});
  const cx=350*s;mark(c,cx,y+h*.29,.62*s,{glow:.42});words(c,r.zh,cx,y+h*.63,72*s,{track:.34});words(c,r.en,cx,y+h*.76,17*s,{family:"B612",track:.5,color:AMBER});words(c,"A320 網頁駕駛艙",cx,y+h*.88,17*s,{font:"400",track:.26,color:"#a9a59c"});
  c.fillStyle="#24262b";c.fillRect(690*s,y+h*.2,2*s,h*.6);c.textAlign="left";const L=(t,yy,px,col,f="400")=>{c.font=`${f} ${px*s}px "Noto Sans TC"`;c.letterSpacing="0px";c.textAlign="left";c.fillStyle=col;c.fillText(t,740*s,y+yy);};
  L(r.head,h*.27,27,INK,"700");r.lines.forEach((l,j)=>L(l,h*(.42+j*.145),22,"#c6c2b9"));c.restore();});}
