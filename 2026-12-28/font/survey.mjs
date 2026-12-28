// Every page of the interface without the 3D picture, at every phone size: what is cut off, what runs out of its box, how many lines. node survey.mjs TREE NAME
import fs from "node:fs";
const [,,tree,name]=process.argv;
const kit=await import(tree+"/tests/browser-kit.mjs"),{broken}=await import(tree+"/tests/phone-rules.mjs"),{STEPS}=await import(tree+"/src/guide.mjs");
export const SIZES={barred:[360,640],small:[360,740],phone:[393,851],large:[412,915],smallSide:[740,360],side:[851,393],largeSide:[915,412],barredSide:[851,330],barredSmallSide:[780,304]};
const found=[],lines={};fs.mkdirSync(name+"-pages",{recursive:true});
const measure=()=>{
  const bad=[],count={},seen=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x);if(c.display==="contents")continue;if(!x.getClientRects().length||c.visibility==="hidden"||+c.opacity===0||c.clipPath.includes("inset(50%"))return false;}return true;};
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let t;t=walk.nextNode();){const said=t.textContent.trim(),e=t.parentElement;if(!said||!e||e.closest("script,style,svg,#departPanel,#loadStatus")||!seen(e))continue;
    const g=document.createRange();g.selectNodeContents(t);const rects=[...g.getClientRects()].filter(r=>r.width>.5&&r.height>.5);if(!rects.length)continue;
    const n=new Set(rects.map(r=>Math.round(r.top))).size,b=g.getBoundingClientRect(),key=(e.id||e.className||e.tagName)+"|"+said.slice(0,24);count[key]=n;
    let rolled=false;
    for(let p=e;p&&p!==document.body;p=p.parentElement){const c=getComputedStyle(p),q=p.getBoundingClientRect();
      if(p!==e&&/auto|scroll/.test(c.overflowY+c.overflowX)){rolled=true;break;}
      if((c.overflowX==="hidden"||c.overflowX==="clip")&&(b.right>q.right+1||b.left<q.left-1))bad.push("cut in width: "+key);
      if((c.overflowY==="hidden"||c.overflowY==="clip")&&(b.bottom>q.bottom+2||b.top<q.top-2))bad.push("cut in height: "+key);
      if(p.matches("button,.lamp,.plate,.korry,label,summary,a")&&(b.right>q.right+1||b.left<q.left-1||b.bottom>q.bottom+2||b.top<q.top-2))bad.push("runs out of its button: "+key);
    }
    if(!rolled&&(b.left<-1||b.right>innerWidth+1||b.top<-1||b.bottom>innerHeight+1))bad.push("out of the page: "+key);
    if(e.closest("button")&&n>1)bad.push("button with "+n+" lines: "+key);
  }
  if(document.documentElement.scrollWidth>innerWidth)bad.push("the page is wider than the phone");
  return {bad:[...new Set(bad)],count};
};
const check=async(page,label,rules=true,middle=1)=>{await page.waitForTimeout(250);const {bad,count}=await page.evaluate(measure);
  if(rules)bad.push(...(await broken(page,{middle})).map(b=>"rule: "+b));for(const b of bad)found.push(label+": "+b);lines[label]=count;await page.screenshot({path:`${name}-pages/${label.replace(/[, ]+/g,"-")}.png`});};
const turn=async(page,[width,height])=>{await page.setViewportSize({width,height});await page.waitForTimeout(350);};
const options={viewport:{width:360,height:640},isMobile:true,hasTouch:true};
// The first page, new and with a flight to go on with.
{const page=await kit.open(options);await page.route("https://cdn.jsdelivr.net/**",r=>r.abort());await page.route("https://unpkg.com/**",r=>r.abort());
 await page.goto(kit.url,{waitUntil:"domcontentloaded"});await page.waitForTimeout(1500);
 for(const [n,s] of Object.entries(SIZES)){await turn(page,s);await check(page,"gate, "+n,false);}
 await page.close();}
{const page=await kit.enter(options,{coach:true,routes:p=>p.route("https://cdn.jsdelivr.net/**",r=>r.abort())});await page.addStyleTag({content:"#loadStatus{display:none!important}"});
 for(const [n,s] of Object.entries(SIZES)){
  await turn(page,s);await check(page,"cold, "+n,true,.1);
  for(const which of ["views","systems","ground","scene","radio","settings","more"]){
    if(which==="more")await page.locator("#moreButton").tap();else await kit.sheet(page,which);await check(page,which+", "+n);
    const tabs=await page.locator('#sidePanel [role=tab]:visible').count();
    for(let i=1;i<tabs;i++){await page.locator('#sidePanel [role=tab]:visible').nth(i).tap({timeout:3000}).catch(()=>{});await page.waitForTimeout(250);await check(page,which+" tab "+i+", "+n);
      for(let l=1;l<6&&await page.locator("#leafNext:visible:enabled").count();l++){await page.locator("#leafNext").tap();await page.waitForTimeout(500);await check(page,which+" tab "+i+" leaf "+l+", "+n);}}
  }
  await page.locator("#sheetClose").tap();await page.waitForTimeout(300);
  // Every step of the guide in its strip.
  lines["steps, "+n]=await page.evaluate(steps=>{const q=id=>document.getElementById(id),t=q("coachText"),was=t.textContent,out={};
    for(const s of steps){t.textContent=s;const g=document.createRange();g.selectNodeContents(t);out[s]=new Set([...g.getClientRects()].map(r=>Math.round(r.top))).size;out["height|"+s]=Math.round(q("coach").getBoundingClientRect().height);if(t.scrollWidth>t.clientWidth+1)out["cut|"+s]=1;}
    t.textContent=was;return out;},STEPS.map(s=>typeof s.text==="string"?s.text:typeof s.title==="string"?s.title:null).filter(Boolean));
 }
 await page.close();}
fs.writeFileSync(name+"-survey.json",JSON.stringify({found,lines},null,1));console.log(name,found.length,"found");for(const f of found)console.log(f);
await kit.browser.close();
