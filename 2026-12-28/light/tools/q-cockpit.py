import sys;sys.path.insert(0,"tools");import measure as M,os
for n,f,b in [("頭頂板","03overhead",[400,420,120,70]),("頭頂板2","03overhead",[560,340,100,60]),("旋鈕旁","03overhead",[130,240,75,120]),("中央台","04parkbrk",[1110,210,110,70]),("中央台2","04parkbrk",[120,440,160,100]),("主面板","01cockpit",[810,350,60,14]),("側台","01cockpit",[200,560,100,40])]:
    print(n,*[(d,*[M.patch(M.load(f"gi/{d}/{f}.png"),b)[k] for k in("L","range","local","d1")]) for d in sys.argv[1:] if os.path.exists(f"gi/{d}/{f}.png")])
for d in sys.argv[1:]:
    if os.path.exists(f"gi/{d}/01cockpit.png"):print(d,M.whole(M.load(f"gi/{d}/01cockpit.png")))
