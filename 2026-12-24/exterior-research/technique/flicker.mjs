// Peak and sum of the current glare sprite at its smallest size, over sub-pixel positions.
function shot(size,cx,cy,f){let peak=0,sum=0;for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const dx=(x+.5-cx)*2/size,dy=(y+.5-cy)*2/size;if(Math.abs(dx)>1||Math.abs(dy)>1)continue;const r=dx*dx+dy*dy;if(r>1)continue;const a=f(r);peak=Math.max(peak,a);sum+=a;}return [peak,sum];}
const now=r=>(Math.exp(-r*26)*1.6+Math.exp(-r*5)*.22)*(1-r);
const old=r=>{const q=1-r,s=Math.min(1,r/.16),ss=s*s*(3-2*s);return q*q*q*.55+(1-ss)*1.25;}; // POINT_FS, vSoft 0
const soft=r=>Math.max(0,1-r)**2;
for(const [n,f,sizes] of [["aircraft glare",now,[3,4,6,10]],["scenery point",old,[1.6,2,3,4]],["(1-r)^2 kernel",soft,[3,4,5]]])for(const s of sizes){let P=[1e9,0],S=[1e9,0];for(let i=0;i<20;i++)for(let j=0;j<20;j++){const [p,t]=shot(s,i/20,j/20,f);P=[Math.min(P[0],p),Math.max(P[1],p)];S=[Math.min(S[0],t),Math.max(S[1],t)];}console.log(n,s,"px  peak",P.map(v=>v.toFixed(3)).join("-"),"sum",S.map(v=>v.toFixed(3)).join("-"),"ratio",(S[1]/S[0]).toFixed(1));}
const f=900/2/Math.tan(20*Math.PI/180);console.log("f px, 900px high, 40deg",f.toFixed(0),"aircraft 35.8 m wide at 2,5,10 km:",[2,5,10].map(k=>(35.8*f/k/1000).toFixed(1)),"3px reached by .55 m and 1.7 m glare at",(.55*f/3).toFixed(0),(1.7*f/3).toFixed(0));
