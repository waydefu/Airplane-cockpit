"""Score of the ritual film. Film time 0 is second 6.37 of Vanguard: a bar begins at 1.8*k-4.9. The start is played uncut up to the
cut to the living cockpit (bar 36), goes on there with the end of the piece (bar 118: last build, hit, silence, hit), then Titan, a semitone lower."""
import numpy as np,wave
from join import SR,music
SEMI=2**(-1/12);END=98.0
def ramp(x,a=0,b=0):
    if a:k=int(a*SR);x[:k]*=np.sin(np.linspace(0,np.pi/2,k))[:,None]
    if b:k=int(b*SR);x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]
    return x
out=np.zeros((int((END+3)*SR),2))
def lay(x,at,g=1.):
    i=int(round(at*SR));out[i:i+len(x)]+=x*g
F=lambda k:1.8*k-4.9
J=F(36);X=.03
lay(ramp(music("vanguard",6.37,J+X),1.2,X),0)
late=1.47+1.8*118;hit=J+221.07-late;turn=J+226.51-late;PRE=.05
lay(ramp(music("vanguard",late-X,233.2-late+X),X,1.5),J-X)
t0=115.65;d=18+4.6;y=music("titan",t0-PRE,d,int(SR*SEMI));lay(ramp(y,PRE,3.9),turn-PRE/SEMI,.74)
last=turn+18/SEMI
print("join %.2f hit %.2f turn %.2f last %.2f"%(J,hit,turn,last))
# the level, by hand: second, dB. Softest at the start, never a step the ear takes for a fault
P=[(0,3.5),(9,4.5),(13,5),(16.6,5.5),(16.75,3.5),(27.4,3.5),(27.6,2.5),(38,3),(45.5,2),(49,1.5),(55,1),(59.85,2),(59.95,-1.2),(63.5,-.5),(65.3,-.5),(hit-.02,-3),(hit,-4),(hit+1.5,-.3),(turn-.1,.8),(turn+.05,-5.5),(turn+3.2,-2),(turn+8,-1),(last-.1,-1),(last,-2),(END,-1)]
t=np.arange(len(out))/SR;out*=(10**(np.interp(t,*zip(*P))/20))[:,None];x=out[:int(END*SR)]
k=int(1.2*SR);x[-k:]*=np.linspace(1,0,k)[:,None]**2
np.save("music96.npy",x.astype(np.float32))
R=lambda a,b:20*np.log10(np.sqrt((x[int(a*SR):int(b*SR)]**2).mean())+1e-9)
print(" ".join(f"{s}:{R(s,s+1):.0f}" for s in range(98)),"peak %.2f"%np.abs(x).max())
