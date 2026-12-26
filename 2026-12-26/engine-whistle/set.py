# set.py Name gain ... : gain of the loop with this name in audio-items.mjs
import re,sys
p='../tips/src/audio-items.mjs';s=open(p).read()
for n,g in zip(sys.argv[1::2],sys.argv[2::2]):
    s,k=re.subn(r'(both\("'+n+r'","\w+",\{sample:"\w+",gain:)[\d.]+',r'\g<1>'+g,s,count=1);assert k==1,n
open(p,'w').write(s)
