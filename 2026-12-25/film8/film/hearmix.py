import sys,subprocess,numpy as np;sys.path.insert(0,"film");from edit8 import *
from faster_whisper import WhisperModel
m=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=2)
for t,i,_ in VOICE:
    X=np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error","-ss",str(max(0,t-.4)),"-t","6","-i","plan/mix.wav","-ar","16000","-ac","1","-f","f32le","-"],capture_output=True).stdout,np.float32)
    s,_=m.transcribe(X,language="en",beam_size=3,condition_on_previous_text=False);print(i,"|"," ".join(k.text.strip() for k in s),flush=True)
