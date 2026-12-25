# cpu.sh TIER ROUNDS shot… : processor time of the drawing, before against after, both orders
cd "$(dirname "$0")"; T=$1; N=$2; shift 2; o=$(mktemp -d)
node cpu.mjs $T $N 8141 8142 $* > $o/1 & sleep 4; node cpu.mjs $T $N 8142 8141 $* > $o/2; wait
python3 - $o $T <<'P'
import sys,math
g=lambda f:{l.split()[0]:list(map(float,l.split()[1:])) for l in open(sys.argv[1]+'/'+f) if not l.startswith('E')}
a,b=g('1'),g('2')
for n in a:
    x,y=a[n],b[n];q=[x[1]/x[0]-1,y[0]/y[1]-1];B=(x[0]+y[1])/2;m=sum(q)/2
    print(f'{sys.argv[2]:7}{n:15} {B:.0f} -> {B*(1+m):.0f} ms  {100*m:+.0f}%   (each order {100*q[0]:+.0f}% {100*q[1]:+.0f}%)')
P
grep -h ERR $o/* | head -3
