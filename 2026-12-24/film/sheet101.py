import sys
from PIL import Image
k=sys.argv[1:];o=Image.new('RGB',(1920,402*((len(k)+1)//2)))
for i,n in enumerate(k):o.paste(Image.open(f'plan101/{n}.jpg').resize((960,402)),(i%2*960,i//2*402))
o.save('plan101/v.jpg')
