// what the three shaders give outside the disc if discard is simply removed
const glare=r=>(Math.exp(-r*26)*1.6+Math.exp(-r*5)*.22)*(1-r);
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const point=(r,s)=>{const q=1-r;return q*q*q*mix(.55,.2,s)+q**6*s*.35+(1-sm(0,mix(.16,.02,s),r))*1.25};
for(const r of [.9,1,1.2,1.5,2])console.log(r,"glare",glare(r).toFixed(4),"point",point(r,0).toFixed(3),"halo",point(r,1).toFixed(3),"pool (1-r)^2",((1-r)**2).toFixed(3));
console.log("mirrored corner r",(3.2**2+1),"halo",point(3.2**2+1,1).toExponential(2),"plain",point(3.2**2+1,0).toFixed(1));
// dimmed strobe
const f=450/Math.tan(20*Math.PI/180);for(const d of [1000,2000,5000,10000])console.log(d,"m strobe area ratio",((1.7*f/d/3)**2).toFixed(4),"nav",((.55*f/d/3)**2).toFixed(5));
// worst second of flashes
const ev=[];for(let i=0;i<4000;i++)ev.push([i*1.05,'b'],[i*1.15+.5,'s'],[i*1.15+.62,'s']);ev.sort((a,b)=>a[0]-b[0]);let m=0,b=0;const st=ev.filter(e=>e[0]<4000).map(e=>e[0]);for(let i=0;i<st.length;i++){let k=i;while(k<st.length&&st[k]<=st[i]+1)k++;m=Math.max(m,k-i);}console.log("max flash starts in 1 s",m);
