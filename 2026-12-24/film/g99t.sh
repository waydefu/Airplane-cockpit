../venv/bin/python - <<'P'
from PIL import Image
for k in range(3):Image.open(f'plan99/fire-{k}.jpg').resize((1920,804)).save(f'plan99/F{k}.jpg',quality=95)
P
rm -rf film7/fire; mkdir -p film7/fire; for i in $(seq 0 76); do k=$(( i<31?0:(i<60?1:2) )); ln -s ../../plan99/F$k.jpg film7/fire/$(printf %04d $i).jpg; done
for k in 5 31 45 70; do ../venv/bin/python grade99.py fire 1.45 1.18 .1 $k & done; wait
../venv/bin/python - <<'P'
from PIL import Image
o=Image.new('RGB',(1920,804))
for i,k in enumerate((5,31,45,70)):o.paste(Image.open(f'done7/fire/{k:04d}.jpg').resize((960,402)),(i%2*960,i//2*402))
o.save('plan99/f.jpg')
P
