"""Outlines of the name for the stage of the mark, out of the fonts of the film (Noto Sans TC 700 and B612 700, both SIL OFL 1.1)."""
import glob,json,re,sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
F="font/fontsource-%s/package/files/"
def outline(files,ch):
    for f in files:
        t=TTFont(f);c=t.getBestCmap()
        if ord(ch) in c:
            s=t.getGlyphSet();p=DecomposingRecordingPen(s);s[c[ord(ch)]].draw(p);u=t["head"].unitsPerEm
            return {"ch":ch,"adv":s[c[ord(ch)]].width/u,"path":[[o,[[round(a/u,5),round(b/u,5)] for a,b in q if (a,b)!=(None,None)] if q else []] for o,q in p.value]}
    raise SystemExit("no "+ch)
zh=sorted(glob.glob(F%"noto-sans-tc"+"*700-normal.woff2"));en=sorted(glob.glob(F%"b612"+"*latin-700-normal.woff2"))
json.dump({c:outline(zh if ord(c)>255 else en,c) for c in "冷艙COLD&ARK"},open("film/logo9/glyphs.json","w"))
