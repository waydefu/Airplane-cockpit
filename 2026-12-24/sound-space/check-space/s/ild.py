import cmath,math
def P(f,th,a=.0875,c=343.):
    # Duda-Martens style far field: sum (2m+1)(-i)^(m-1)... using h' by recurrence
    x=2*math.pi*f*a/c;u=math.cos(math.radians(th))
    h=[cmath.exp(1j*x)/(1j*x)];h.append(h[0]*(1/x-1j))
    s=0;p0,p1=1,u;M=int(x*1.5)+25
    for m in range(1,M+2):h.append((2*m+1)/x*h[m]-h[m-1])
    for m in range(M):
        pm=1 if m==0 else u if m==1 else None
        if pm is None: pm=((2*m-1)*u*p1-(m-1)*p0)/m;p0,p1=p1,pm
        dh=m/x*h[m]-h[m+1]
        s+=(2*m+1)*(-1j)**(m-1)*pm/dh
    return 20*math.log10(abs(s)/(x*x))
for f in(250,500,1000,2000,3000):print(f,"ILD60 %.1f"%(P(f,30)-P(f,150)),"ILD90 %.1f"%(P(f,0)-P(f,180)),"ears100: 60 %.1f 90 %.1f"%(P(f,40)-P(f,160),P(f,10)-P(f,170)), "faces %.1f"%P(f,0))
