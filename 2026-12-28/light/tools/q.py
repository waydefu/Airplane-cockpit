# q.py 夾... : 驗收框的數字
import sys;sys.path.insert(0,__file__.rsplit("/",1)[0]);import measure as M,os
B=[("水泥陰","20noselow",[300,680,400,110]),("白漆陰","13engine",[1050,300,90,50]),("天空陰","20noselow",[1000,20,700,250]),("機腹","41bellyrw",[870,40,160,70]),("翼下","15wing",[500,235,240,30]),("輪胎","10nosegear",[870,470,40,60]),("頭頂","03overhead",[400,420,120,70]),("中央台","04parkbrk",[1110,210,110,70]),("主面板","01cockpit",[810,350,60,14]),("窗外地","01cockpit",[1000,205,300,30]),("主面板晴","s01cockpit",[810,350,60,14]),("晴地70","70sun",[1000,680,400,120]),("晴地71","71sunbelly",[300,680,400,110]),("晴地73","73sunR",[1250,680,300,110]),("傍晚地","dusk",[300,680,400,110]),("夜地","night",[300,680,400,110]),("雨地","rain",[300,680,400,110]),("雨天","rain",[1000,20,700,250]),("霧地","fog",[300,680,400,110]),("霧天","fog",[1000,20,700,250]),("雨夜地","rnight",[300,680,400,110])]
for n,f,b in B:
    r=[]
    for d in sys.argv[1:]:
        p=f"{d}/{f}.png"
        if os.path.exists(p):m=M.patch(M.load(p),b);r.append(f"{m['L']:6.1f} (local {m['local']:.1f})")
        else:r.append("   -   ")
    print(n.ljust(6,"　"),"  ".join(r))
for f in ["01cockpit","s01cockpit","duskin","nightin","rainin","fogin","rnightin","dusk","night","rain","fog","rnight","71sunbelly"]:
    print(f.ljust(12)," | ".join((lambda w:f"p10 {w['p10']} p50 {w['p50']} p99 {w['p99']}")(M.whole(M.load(f"{d}/{f}.png"))) if os.path.exists(f"{d}/{f}.png") else "-" for d in sys.argv[1:]))
