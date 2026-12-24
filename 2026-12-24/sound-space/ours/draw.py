from an import *
from rec import load,kw
from PIL import Image,ImageDraw,ImageFont
fp="/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc";S=2
ft=lambda s:ImageFont.truetype(fp,s*S)
INK,SEC,GRID="#191919","#666666","#e6e6e6";C=["#257de0","#f47230","#00b894"]
V=[("inside","座艙 13 個視角"),("outFrontLeft","左前方"),("outFront","正前方"),("outEngine","引擎近看"),("outWing","機翼與襟翼"),("outTail","機尾"),("outTerminal","右側")]
ST=[("cold","冷機＋旁邊電源車"),("ext","外電與風扇"),("apu","APU 運轉"),("packs","空調開"),("start1_motor","1 發起動 N2 15%"),("start1_lit","1 發點火 N2 35%"),("idle2","雙發慢車"),("idle2_L1","雙發＋左前門開"),("idle2_cargo","雙發＋貨艙門開"),("cold_rain","冷機＋雨"),("ext_rain","外電＋雨"),("idle2_rain","雙發＋雨")]
key=lambda v:v if v=="inside" else v+"/land"
M={(s,v):measure(G["states"][s][key(v)]) for s,_ in ST for v,_ in V}
class Cv:
    def __init__(s,w,h):s.im=Image.new("RGB",(w*S,h*S),"#ffffff");s.d=ImageDraw.Draw(s.im)
    def t(s,x,y,t,z=13,f=INK,a="la"):s.d.text((x*S,y*S),t,font=ft(z),fill=f,anchor=a)
    def l(s,p,f,w=2):s.d.line([(x*S,y*S) for x,y in p],fill=f,width=round(w*S),joint="curve")
    def r(s,x,y,X,Y,f):s.d.rounded_rectangle([x*S,y*S,X*S,Y*S],radius=3*S,fill=f)
    def save(s,n):s.im.save(n)
def mix(t):
    a=np.array([232,241,252]);b=np.array([13,68,140]);return tuple((a+(b-a)*min(1,max(0,t))).astype(int))
def heat(name,k,title,lo,hi):
    c=Cv(1010,560);c.t(20,14,title,18);c.t(20,42,"由程式的增益、濾波與聲音檔算出（預設音量、晴天 17:30、橫向畫面），沒有人聽過；五項用瀏覽器錄出比對，差 0.7 LU 以內",12,SEC)
    for j,(v,n) in enumerate(V):c.t(265+j*105+50,86,n,12,SEC,"mm")
    for i,(s,n) in enumerate(ST):
        y=102+i*36;c.t(250,y+17,n,13,INK,"rm")
        for j,(v,_) in enumerate(V):
            x=M[s,v][k];q=(x-lo)/(hi-lo);c.r(265+j*105,y,265+j*105+103,y+34,mix(q));c.t(265+j*105+51,y+17,f"{x:.1f}",14,"#ffffff" if q>.5 else INK,"mm")
    c.save(name)
heat("levels-lufs.png","lufs","每個視角的響度（LUFS，越接近 0 越大聲）",-45,-13)
heat("levels-phone.png","phone","手機喇叭放得出來的部分（300 Hz 以上，LUFS）",-55,-13)
cen=[31.5*2**(i/3) for i in range(0,26)]
def thirds(m):
    p=(m["L"]+m["R"])/2;return [db(p[(F>=f/2**(1/6))&(F<f*2**(1/6))].sum()*dF) for f in cen]
LO,HI=-90,-20
def panel(c,x,y,w,h,title,series):
    c.t(x,y-22,title,14)
    for d in range(LO,HI+1,10):
        Y=y+h*(HI-d)/(HI-LO);c.l([(x,Y),(x+w,Y)],GRID,1)
        if d%20==0:c.t(x-6,Y,str(d),10,SEC,"rm")
    X=lambda f:x+w*math.log(f/cen[0])/math.log(cen[-1]/cen[0])
    for f,n in((63,"63"),(250,"250"),(1000,"1k"),(4000,"4k"),(8000,"8k")):c.t(X(f),y+h+5,n,10,SEC,"ma")
    for col,m in series:c.l([(X(f),y+h*(HI-min(HI,max(LO,q)))/(HI-LO)) for f,q in zip(cen,thirds(m))],col)
def legend(c,x,y,items):
    for col,n in items:c.l([(x,y),(x+22,y)],col,3);c.t(x+28,y,n,13,INK,"lm");x+=60+len(n)*14
c=Cv(1130,1010);c.t(20,14,"各狀態的頻譜：座艙內、引擎旁、機尾（1/3 倍頻程，dBFS；橫軸 Hz）",18);legend(c,22,56,list(zip(C,["座艙內（13 個視角都一樣）","引擎近看","機尾"])))
pick=["cold","ext","apu","packs","start1_motor","start1_lit","idle2","idle2_L1","idle2_rain"]
for i,s in enumerate(pick):panel(c,60+(i%3)*365,110+(i//3)*300,310,235,dict(ST)[s],[(C[k],M[s,v]) for k,v in enumerate(["inside","outEngine","outTail"])])
c.save("spectra-states.png")
for s,tt in(("idle2","雙發慢車"),("ext","外電與風扇（電源車在旁）"),("packs","APU＋空調")):
    c=Cv(1130,710);c.t(20,14,f"{tt}：六個機外視角與座艙內比較（1/3 倍頻程，dBFS；橫軸 Hz）",18);legend(c,22,56,[(C[0],"座艙內"),(C[1],"這個機外視角")])
    for i,(v,n) in enumerate(V[1:]):
        m=M[s,v];panel(c,60+(i%3)*365,110+(i//3)*300,310,235,f"{n}  {m['lufs']:.1f} LUFS，右減左 {m['bal']:+.1f} dB",[(C[0],M[s,"inside"]),(C[1],m)])
    c.save(f"spectra-views-{s}.png")
c=Cv(1000,430);c.t(20,14,"換視角的瞬間（瀏覽器錄出，每 0.1 秒的響度，LUFS）",18);legend(c,22,56,[(C[0],"雙發慢車"),(C[1],"外電，電源車在旁")])
x0,y0,w,h=60,90,900,290
for d in range(-40,-9,5):Y=y0+h*(-10-d)/30;c.l([(x0,Y),(x0+w,Y)],GRID,1);c.t(x0-6,Y,str(d),11,SEC,"rm")
for t in range(0,13,1):c.t(x0+w*t/12,y0+h+6,str(t)+" 秒",11,SEC,"ma")
for at,n in((3,"→ 引擎近看／正前方"),(6,"→ 機尾"),(9,"→ 座艙")):X=x0+w*at/12;c.l([(X,y0),(X,y0+h)],"#999999",1);c.t(X+5,y0+3,n,12,SEC)
for col,n in((C[0],"t-idle"),(C[1],"t-ext")):
    x=kw(load(n));q=[-.691+db((x[:,int(t*4800):int(t*4800)+4800]**2).mean(1).sum()) for t in range(8,119)];c.l([(x0+w*(t+.5)/120,y0+h*(-10-max(-40,z))/30) for t,z in zip(range(8,119),q)],col)
c.save("transitions.png")
# step inside->outside, similarity between outside views, dual mono share
for s,_ in ST:print(s,"step in->out",{v:round(M[s,v]["lufs"]-M[s,"inside"]["lufs"],1) for v,_ in V[1:]},"phone",{v:round(M[s,v]["phone"]-M[s,"inside"]["phone"],1) for v,_ in V[1:]})
