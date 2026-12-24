const L=Math.log10,fft=N=>2.5*N*L(N)/L(2);
// WebKit: min 128, realtime stages <=12288 samples at max 2048, background beyond
for(const ms of [100,200,500,1000,4000]){let n=48*ms,ops=0,bg=0,off=0,N=128,first=true;while(off<n){const s=Math.min(N/2,n-off),b=off>12288;const c=first?2*s:(2*fft(N)+4*N+N)/(N/2);b?bg+=c:ops+=c;off+=N/2;if(!first)N*=2;first=false;if(!b&&N>2048&&off<=12288)N=2048;if(N>32768)N=32768;}console.log("WebKit",ms,"rt",(2*ops*.048).toFixed(0),"bg",(2*bg*.048).toFixed(0),"Mflop/s");}
// sphere ILD own sign check via low-order formula: near ear must be louder. IACC etc skip
// comb with band limited, 1/3-oct smoothing energy
for(const g of [.4,.6,1])console.log(g,(20*L(1+g)).toFixed(1),(20*L(Math.max(1e-9,1-g))).toFixed(1),"mean",(10*L(1+g*g)).toFixed(1));
