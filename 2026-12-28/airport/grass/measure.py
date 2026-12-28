import sys; sys.path.insert(0,"WORK/look/tools"); import measure as m
# boxes in a picture 1920 wide
for v,b in [("near",[1300,820,600,75]),("near5",[1300,760,600,75]),("near5",[900,520,600,75]),("runway",[1100,800,600,75]),("runway5",[1300,760,500,75])]:
    for t in sys.argv[2].split(","):
        for g in sys.argv[1].split(","):
            q=m.patch(m.load(f"out/{v}-{t}-{g}.png"),b); print(v,b[1],t,g,{k:q[k] for k in ("L","a","b","C","d1","d4","d14","local","spots")})
