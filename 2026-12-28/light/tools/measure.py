#!/usr/bin/env python3
"""畫質量測。python3 -I measure.py 設定.json 結果.json   或   python3 -I measure.py --test
設定 = [{"name","cat","ref":圖,"our":圖,"box_ref":[x,y,w,h],"box_our":[...],"edge":[[x0,y0,x1,y1]*2] 可省}]
座標為 1920 寬的圖。每塊先轉 CIE Lab(D65)：
 L 中位數、range=L 的 p95-p5、a b 中位數、C=彩度；
 local=去掉大範圍明暗(高斯 40)後 L 的 p95-p5；
 細節 d1 d4 d14 = L 的帶通標準差，約 1-2、3-6、10-20 像素；
 spots=比周圍暗或亮 4 個 L 以上的像素比例(%)；
 edge=沿線取樣(旁邊 9 條平均)，10-90% 寬度(像素)。"""
import json,os,sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G,map_coordinates
def lab(rgb):
    v=np.asarray(rgb,float)/255;v=np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
    x=v@np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]]).T/[.95047,1,1.08883]
    f=np.where(x>.008856,np.cbrt(x),x*7.787+16/116);return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
_c={}
def load(p):
    if p not in _c:
        im=Image.open(p).convert("RGB")
        if im.width!=1920:im=im.resize((1920,round(im.height*1920/im.width)),Image.LANCZOS)
        _c[p]=lab(im)
    return _c[p]
def patch(L3,box):
    x,y,w,h=box;c=L3[y:y+h,x:x+w];L=c[...,0];bp=lambda a,b:float((G(L,a)-G(L,b)).std())
    p=lambda a:float(np.percentile(a,95)-np.percentile(a,5));loc=L-G(L,40);dev=L-G(L,6)
    a,b=float(np.median(c[...,1])),float(np.median(c[...,2]))
    return {k:round(v,2) for k,v in dict(L=float(np.median(L)),range=p(L),local=p(loc),a=a,b=b,C=float(np.hypot(a,b)),d1=float((L-G(L,1.2)).std()),d4=bp(1.2,3.5),d14=bp(3.5,11),spots=float((abs(dev)>4).mean()*100)).items()}
def edge(L3,seg,lines=9):
    # 先把旁邊 lines 條平行線平均（壓掉顆粒），再量 10% 到 90% 之間的寬度；線段兩端各五分之一當作兩側
    x0,y0,x1,y1=seg;d=np.hypot(x1-x0,y1-y0);n=int(d*8);t=np.linspace(0,1,n);nx,ny=-(y1-y0)/d,(x1-x0)/d
    s=np.mean([map_coordinates(L3[...,0],[y0+(y1-y0)*t+ny*o,x0+(x1-x0)*t+nx*o],order=1) for o in np.arange(lines)-(lines-1)/2],0)
    lo,hi=np.median(s[:n//5]),np.median(s[-n//5:]);u=(s-lo)/(hi-lo) if abs(hi-lo)>2 else None
    if u is None:return None
    m=np.argmax(u>=.5);j=np.where(u[:m+1]<=.1)[0];i=np.where(u[m:]>=.9)[0]
    return dict(width=round(float((m+i[0]-j[-1])*d/(n-1)),2),step=round(float(abs(hi-lo)),1)) if len(i) and len(j) else None
def whole(L3):
    L=L3[...,0];q=np.percentile(L,[1,10,50,90,99]);return dict(zip(["p1","p10","p50","p90","p99"],[round(float(v),1) for v in q]),C=round(float(np.median(np.hypot(L3[...,1],L3[...,2]))),1))
def test():
    g=np.full((400,400,3),119,np.uint8);r=patch(lab(g),[0,0,400,400]);assert abs(r["L"]-50)<.3 and r["C"]<.1 and r["d1"]<.01,r
    assert abs(lab(np.array([[[255,0,0]]]))[0,0]-[53.24,80.09,67.20]).max()<.1
    yy,xx=np.mgrid[:400,:400];got={}
    for per,name in ((3,"d1"),(12,"d4"),(40,"d14")):
        L3=np.zeros((400,400,3));L3[...,0]=50+5*np.sin(2*np.pi*xx/per);r=patch(L3,[0,0,400,400]);got[name]=r;assert max(("d1","d4","d14"),key=lambda k:r[k])==name,(per,r)
    for s in (1,3,6):
        L3=np.zeros((60,120,3));from scipy.special import erf;L3[...,0]=30+20*(1+erf((np.arange(120)-60)/s/2**.5));w=edge(L3,[20,30,100,30])['width'];assert abs(w-2.563*s)<.35,(s,w)
        assert abs(edge(L3,[100,30,20,30])['width']-2.563*s)<.35
    print("自我測試通過：灰階與紅色的 Lab、三種週期各落在正確的帶、三種已知邊緣寬度誤差 0.35 像素內")
if __name__=="__main__":
    if sys.argv[1]=="--test":test();sys.exit()
    out=[]
    for c in json.load(open(sys.argv[1])):
        O=load(c["our"]);R=load(c["ref"]) if os.path.exists(c["ref"]) else None;r={"name":c["name"],"cat":c["cat"],"whole_our":whole(O)} # 沒有參考圖時只量我們這邊
        if R is not None:r["whole_ref"]=whole(R)
        if "box_ref" in c:r["our"]=patch(O,c["box_our"])
        if "edge" in c:r["edge_our"]=edge(O,c["edge"][1],c.get("lines",9))
        if R is not None and "box_ref" in c:r["ref"]=patch(R,c["box_ref"])
        if R is not None and "edge" in c:r["edge_ref"]=edge(R,c["edge"][0],c.get("lines",9))
        out.append(r)
    json.dump(out,open(sys.argv[2],"w"),ensure_ascii=False,indent=1)
