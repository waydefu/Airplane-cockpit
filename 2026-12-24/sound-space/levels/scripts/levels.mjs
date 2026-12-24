// levels at places, computed from published source data
const F=[63,125,250,500,1000,2000,4000,8000];
const A=[-26.2,-16.1,-8.6,-3.2,0,1.2,1.0,-1.1];
const sum=l=>10*Math.log10(l.reduce((s,x)=>s+10**(x/10),0));
// ISO 9613-1 absorption at 10 C, 70 % (ISO 9613-2 table 2), dB/km
const atm=[.1,.4,1,1.9,3.7,9.7,32.8,117];
const src={A320:[124,128,125,123,123,122,121,117],neo:[118,121,123,123,121,118,120,117]};
// Are the bands A-weighted? table total compare (31.5 Hz band = 63 Hz band)
for(const [k,v] of Object.entries(src)){console.log(k,'sum as given',sum([v[0],...v]).toFixed(1),'sum if A must still be applied',sum(v.map((x,i)=>x+A[i])).toFixed(1));}
const at=(v,r)=>{const b=v.map((x,i)=>x-20*Math.log10(r)-8-atm[i]*r/1000);return {t:sum(b),b,cut:b.map(x=>+(x-sum(b)).toFixed(0))};};
for(const k in src)for(const r of [5,10,20,50,100,300,1000])console.log(k,r,at(src[k],r).t.toFixed(1),at(src[k],r).b.map(x=>x.toFixed(0)).join(' '));
// idle V2500 array average vs N1
const n=[30,40,50,60,72,82],o=[101.5,105.5,110,115,120.3,124.5];
const mx=n.reduce((a,b)=>a+b)/6,my=o.reduce((a,b)=>a+b)/6,s=n.reduce((q,x,i)=>q+(x-mx)*(o[i]-my),0)/n.reduce((q,x)=>q+(x-mx)**2,0);
console.log('slope dB per % N1',s.toFixed(3),'at 19%',(my+s*(19-mx)).toFixed(1),'19->82',(s*63).toFixed(1));
// cabin cruise spectrum, A320-214 seat 23E read from figure 4 (third octaves 40..8000)
const f3=[40,50,63,80,100,125,160,200,250,315,400,500,630,800,1000,1250,1600,2000,2500,3150,4000,5000,6300,8000];
const cab=[78,83,88,84,80,81,81,80,79,77,75,73,71,67,65,61,57,53,50,46,47,45,42,40];
const aw=f=>{const x=f*f;const R=12194**2*x*x/((x+20.6**2)*Math.sqrt((x+107.7**2)*(x+737.9**2))*(x+12194**2));return 20*Math.log10(R)+2;};
console.log('cabin cruise dB(Z)',sum(cab).toFixed(1),'dB(A)',sum(cab.map((x,i)=>x+aw(f3[i]))).toFixed(1));
console.log('A bands',cab.map((x,i)=>f3[i]+':'+(x+aw(f3[i])).toFixed(0)).join(' '));
// what a phone keeps: high pass at 300 Hz
console.log('cabin share above 315 Hz, dB(Z)',sum(cab.filter((_,i)=>f3[i]>=315)).toFixed(1),'A',sum(cab.map((x,i)=>x+aw(f3[i])).filter((_,i)=>f3[i]>=315)).toFixed(1));
// lab chamber figure 7: outside vs inside
const F7=[63,125,250,500,1000,2000,4000,8000],out=[106,101,109,106,107,105,105,100],ins=[90,85,80,73,66,58,48,43];
console.log('A320 section outside - inside',F7.map((f,i)=>f+':'+(out[i]-ins[i])).join(' '),'(third octave readings)');
// laminated glass 26 mm: thirds -> octaves (63 uses 80)
const g={63:[21],125:[28,32,30],250:[32,34,36],500:[34,36,36],1000:[37,40,43],2000:[44,46,47],4000:[49,50,50],8000:[50]};
const oct=a=>-10*Math.log10(a.reduce((q,t)=>q+10**(-t/10),0)/a.length);
const TL=F.map(f=>oct(g[f]));console.log('windshield-like TL',TL.map(x=>x.toFixed(0)).join(' '));
// opening: composite of closed wall and hole; area ratio
const comp=(tl,open)=>-10*Math.log10((1-open)*10**(-tl/10)+open);
for(const open of [0,.001,.01,.03,.05,.1,.2])console.log('open share',open,F.map((f,i)=>comp(TL[i],open).toFixed(0)).join(' '),'neo taxi spectrum: dBA drop',(sum(at(src.neo,20).b)-sum(at(src.neo,20).b.map((x,i)=>x-comp(TL[i],open)))).toFixed(1));
// skin TL (NASA fig 59, 60..105 deg band mid)
const skin=[15,17,20,20,28,38,50,55];
console.log('neo idle through skin only: drop dBA',(sum(at(src.neo,20).b)-sum(at(src.neo,20).b.map((x,i)=>x-skin[i]))).toFixed(1));
const sh=at(src.neo,20).b.map((x,i)=>x-TL[i]);console.log('inside shape rel dBA',sh.map(x=>(x-sum(sh)).toFixed(0)).join(' '));
