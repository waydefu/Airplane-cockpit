import sys,numpy as np,thin
for s in sys.argv[1:]:
    thin.CIRRUS=int(s);c=thin.cirrus(1024);np.save(f'../out/cirrus{s}.npy',c.astype('f2'));print(s,'over .05 %.2f over .15 %.2f over .5 %.2f'%((c>.05).mean(),(c>.15).mean(),(c>.5).mean()))
import pv,skies;F0='clear';skies.FIELDS['clear']['veil']=.7
from PIL import Image
Image.fromarray(np.concatenate([pv.render(F0,45,hi='cirrus'+s) for s in sys.argv[1:]]+[pv.render(F0,8.5,hi='cirrus'+sys.argv[1])],0)).save('pics/clear1.png')
