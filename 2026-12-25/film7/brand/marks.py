import subprocess
A="#ffb23a"
R=lambda x,y,w,h:f'<rect x="{x}" y="{y}" width="{w}" height="{h}"/>'
P=lambda d:f'<path d="{d}"/>'
def both(f):return f(1)+f(-1)
m=lambda k,pts:"M"+"L".join(f"{k*x} {y}" for x,y in pts)+"Z"
V={
"1 now":R(-13,-13,26,26)+both(lambda k:P(m(k,[(45,-12),(176,-12),(176,13),(71,13),(71,46),(45,46)]))),
"2 long":R(-15,-15,30,30)+both(lambda k:P(m(k,[(34,-9),(220,-9),(220,9),(52,9),(52,30),(34,30)]))),
"3 front":f'<circle r="27"/>'+both(lambda k:P(m(k,[(40,-2),(230,-26),(230,-14),(98,8),(98,36),(74,36),(74,11),(40,16)])))+P("M-4 -40L4 -40L6 -92L-0 -98Z"),
"4 front sq":R(-22,-22,44,44)+both(lambda k:P(m(k,[(36,-9),(226,-9),(226,9),(104,9),(104,38),(74,38),(74,9),(36,9)])))+R(-6,-92,12,56),
"5 fin":R(-20,-20,40,40)+both(lambda k:P(m(k,[(34,-9),(222,-9),(222,9),(54,9),(54,36),(34,36)])))+R(-7,-86,14,52),
"6 dihedral":f'<circle r="24"/>'+both(lambda k:P(m(k,[(38,-4),(226,-34),(226,-18),(64,12),(64,38),(38,38)])))+R(-6,-88,12,50),
}
cell="".join(f'<g transform="translate({160+(i%3)*420+60},{150+(i//3)*330})"><g transform="scale(.8)">{b}</g><g transform="translate(0,120) scale(.16)">{b}</g><text x="-190" y="-85" font-size="20" fill="#888">{n}</text></g>' for i,(n,b) in enumerate(V.items()))
open("out/marks.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="640"><rect width="1300" height="640"/><g fill="{A}">{cell}</g></svg>')
