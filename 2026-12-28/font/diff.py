# What survey.mjs found only with the font, and which words need more lines with it.
import json
f,n=(json.load(open(x+"-survey.json")) for x in ("font","none"))
for x in sorted(set(f["found"])-set(n["found"])):print(x)
print("--- more lines with the font")
for lab,c in f["lines"].items():
    for k,v in c.items():
        w=n["lines"].get(lab,{}).get(k)
        if w is not None and v>w:print(lab,"|",k,w,"->",v)
