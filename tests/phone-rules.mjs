// SPDX-License-Identifier: GPL-2.0-only
// The rules for the interface of a phone (the list is at the top of public/phone.css), measured on the page as it is shown.
// Used by browser-touch.mjs (part "rules") and browser-depart.mjs (part "hand").
const OFTEN=57,GAP=8;
/** What may be lower or narrower than OFTEN, and why. [selector, width, height] */
const SMALLER=[
  ["#sidePanel",44,44],                        // all controls of a system are seen at once
  [".grip-keys",50,57],                        // four keys and the value in the corner beside the strip
  [".grip-close,#partClose,.wait-head",57,52], // in the corner of their box, away from everything else
  ["#subtitleStop,#netButton",48,48]           // seldom, and never while something is being steered
];
const LAYERS=["#sidePanel","#waitList","#departMore",".grip-bar","#partCard","#walkCard"];
const BOXES=[".topline .status",".dock","#coach","#departBar","#timeBox",".grip-bar",".grip-back","#partCard","#walkCard","#walkOffer","#tabletOffer","#sidePanel","#netStatus","#subtitle",".taxi-map",".taxi-pad","#toolsButton","#placeButton"];

/** Runs in the page: what is seen, what can be pressed and how large it is for a finger, the words, and how much of the middle is covered. */
function look({LAYERS,BOXES}){
  const deck=document.querySelector("#simulator"),W=innerWidth,H=innerHeight,isSide=W>H;
  const seen=e=>{for(let x=e;x&&x!==deck;x=x.parentElement){const c=getComputedStyle(x);if(c.display==="contents")continue;
    if(!x.getClientRects().length||c.visibility==="hidden"||+c.opacity===0||c.clipPath.includes("inset(50%"))return false;}return true;};
  /** The part of an element that is not scrolled out of its box. */
  const part=e=>{const r=e.getBoundingClientRect(),b={left:r.left,top:r.top,right:r.right,bottom:r.bottom};
    for(let p=e.parentElement;p&&p!==deck;p=p.parentElement)if(getComputedStyle(p).overflowY!=="visible"){const q=p.getBoundingClientRect();b.left=Math.max(b.left,q.left);b.top=Math.max(b.top,q.top);b.right=Math.min(b.right,q.right);b.bottom=Math.min(b.bottom,q.bottom);}
    return b;};
  const whole=e=>{const r=e.getBoundingClientRect(),b=part(e);return b.right-b.left>r.width-1&&b.bottom-b.top>r.height-1;};
  const all=[...deck.querySelectorAll("*")].filter(e=>e.id!=="world"&&!e.closest("svg,.guide-mark,#departPanel")&&seen(e));
  const keys=all.filter(e=>e.matches("button,a[href],summary,input[type=range],.taxi-pad,label.switch")&&whole(e)).map(e=>{
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,at=(x,y)=>{const hit=document.elementFromPoint(x,y);return !!hit&&(hit===e||e.contains(hit));};
    const reach=(dx,dy)=>{let n=0;while(n<500&&at(x+dx*(n+1),y+dy*(n+1)))n++;return n;}; // what a finger hits, not what is drawn
    return {name:(e.getAttribute("aria-label")||e.textContent||e.id).trim().replace(/\s+/g," ").slice(0,20),free:at(x,y),width:reach(1,0)+reach(-1,0)+1,height:reach(0,1)+reach(0,-1)+1,
      box:{left:r.left,top:r.top,right:r.right,bottom:r.bottom},rolls:(p=>!!p&&p.scrollHeight>p.clientHeight+1)(e.closest("#sidePanel")),smaller:SMALLER_SELECTORS.findIndex(s=>e.closest(s)),home:BOXES.findIndex(s=>e.closest(s)),
      main:e.matches(".solid,#coachGo")&&!e.closest(".is-here"),why:e.disabled?(e.title||e.getAttribute("aria-describedby")||""):null};});
  // The colours of the words against the lightest and darkest thing that can be behind them: the picture may be white.
  const colours=s=>[...s.matchAll(/rgba?\(([^)]+)\)/g)].map(m=>{const [r,g,b,a=1]=m[1].split(/[\s,/]+/).filter(Boolean).map(Number);return {r,g,b,a};});
  const light=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
  const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
  const over=(t,u)=>({r:t.r*t.a+u.r*(1-t.a),g:t.g*t.a+u.g*(1-t.a),b:t.b*t.a+u.b*(1-t.a),a:1});
  const words=[],walk=document.createTreeWalker(deck,NodeFilter.SHOW_TEXT),known=new Set(all);
  for(let t;t=walk.nextNode();){
    const said=t.textContent.trim(),e=t.parentElement;if(!said||!known.has(e)||e.closest("canvas,.is-off,:disabled"))continue;
    const b=part(e);if(b.right-b.left<4||b.bottom-b.top<4)continue;
    const layers=[];let solid=false;
    for(let p=e;p&&p!==deck&&!solid;p=p.parentElement){
      if(p.matches(".wait-rows"))continue; // its shades say that there is more to scroll to, they are not behind the words
      const c=getComputedStyle(p),picture=c.backgroundImage.includes("url(")?[]:colours(c.backgroundImage),[plain]=colours(c.backgroundColor);
      if(picture.length){layers.push(picture);solid||=picture.every(k=>k.a>.9);}if(plain?.a>0){layers.push([plain]);solid||=plain.a>.9;}
    }
    let under=[{r:255,g:255,b:255,a:1},{r:0,g:0,b:0,a:1}];
    for(const layer of [...layers].reverse())under=layer.flatMap(k=>under.map(u=>over(k,u))).slice(0,32);
    const style=getComputedStyle(e),[ink]=colours(style.color);if(!ink?.a)continue;
    words.push({said:said.slice(0,20),px:parseFloat(style.fontSize),contrast:Math.min(...under.map(u=>contrast(over(ink,u),u))),engraved:!!e.closest(".plate"),bare:!layers.length});
  }
  const one=s=>[...deck.querySelectorAll(s)].find(seen),boxes=BOXES.map(s=>[s,one(s)]).filter(([,e])=>e).map(([name,e])=>{const {x,y,width,height}=e.getBoundingClientRect();return {name,x,y,width,height};});
  // The middle: a third of the width on its side, two fifths of the height upright.
  const [left,right,top,bottom]=isSide?[W/3,W*2/3,H*.25,H*.7]:[0,W,H*.2,H*.6];let covered=0,points=0;
  for(let x=left+4;x<right;x+=8)for(let y=top+4;y<bottom;y+=8){points++;if(boxes.some(b=>x>b.x&&x<b.x+b.width&&y>b.y&&y<b.y+b.height))covered++;}
  return {keys,words,boxes,layers:LAYERS.filter(one),middle:covered/points};
}

/** What is wrong with the interface as it is shown now, as a list of sentences. middle: how much of the middle may be covered, 1 with a panel. */
export async function broken(page,{middle=.1}={}){
  // What is still gliding in is not where it belongs yet; on a slow machine that takes a while.
  await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==="running"&&Number.isFinite(a.effect.getComputedTiming().endTime)),null,{timeout:15000});
  const source=look.toString().replace("SMALLER_SELECTORS",JSON.stringify(SMALLER.map(([s])=>s)));
  const {keys,words,boxes,layers,middle:covered}=await page.evaluate(`(${source})(${JSON.stringify({LAYERS,BOXES})})`),found=[];
  if(!keys.length||!words.length)found.push("nothing is measured");
  for(const k of keys){
    let [,width,height]=SMALLER[k.smaller]||["",OFTEN,OFTEN];
    if(k.smaller===0&&page.viewportSize().height<=322)height=36; // below the bars of the browser, where all twelve controls would not fit otherwise
    if(!k.free)found.push(k.name+" is covered");else if(k.width<width-.5||k.height<height-.5)found.push(`${k.name} is small: ${k.width} × ${k.height}`);
    if(k.why==="")found.push(k.name+" cannot be pressed and does not say why");
  }
  // Between two different boxes a finger needs room. In one box what is drawn may touch, the sizes above count there; and what scrolls comes to its edge.
  for(const [i,a] of keys.entries())for(const b of keys.slice(i+1))if(a.home!==b.home&&a.free&&b.free&&!a.rolls&&!b.rolls){
    const x=Math.max(a.box.left,b.box.left)-Math.min(a.box.right,b.box.right),y=Math.max(a.box.top,b.box.top)-Math.min(a.box.bottom,b.box.bottom);
    if(Math.max(x,y)<GAP-.5)found.push(`${a.name} and ${b.name} are ${Math.round(Math.max(x,y))} px apart`);
  }
  const mains=keys.filter(k=>k.main&&k.free&&k.smaller!==0);if(mains.length>1)found.push("more than one main button: "+mains.map(k=>k.name));
  if(layers.length>1)found.push("more than one layer: "+layers);
  for(const w of words){
    if(w.px<(w.engraved?12:14))found.push(`${w.said} has ${w.px} px`);
    if(w.contrast<4.5)found.push(`${w.said} has a contrast of ${w.contrast.toFixed(1)}`);
    if(w.bare)found.push(w.said+" stands on the picture");
  }
  const inside=(a,b)=>b.name==="#departBar"&&[".taxi-map",".taxi-pad"].includes(a.name)||b.name===".dock"&&a.name==="#placeButton";
  for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1)){
    if(inside(a,b)||inside(b,a))continue;
    if(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1)found.push(a.name+" lies over "+b.name);
  }
  if(covered>middle)found.push(`${Math.round(covered*100)} % of the middle is covered`);
  return [...new Set(found)];
}
