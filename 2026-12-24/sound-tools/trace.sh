cd ${A320_WORK:?}/snd; python3 - "$@" <<'P'
import sys
s=open('tests/audio-views.test.mjs').read()
i=s.index('test("quick taps')
s=s[:i]+'''
const [name,from,ids,pause]=%s;
 const audio=await player(STATES[name]());await until(()=>audio.pending.length===0&&audio.costs.has("engineOutside"));clock.now=20;go(audio,from);clock.now=40;
 const t0=clock.now,out=[];const l=u=>{for(;clock.now<u-1e-9;clock.now+=.05)out.push((clock.now-t0).toFixed(2)+":"+loudAt(clock.now).toFixed(1));};
 l(t0+.2);for(const id of ids){out.push(id);go(audio,id);l(clock.now+pause);}l(clock.now+1.5);console.log(name,out.join(" "));audio.dispose();
''' % sys.argv[1]
open('tests/tmpt.mjs','w').write(s)
P
node tests/tmpt.mjs; rm tests/tmpt.mjs
