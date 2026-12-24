import numpy as np,subprocess,glob,os
from faster_whisper import WhisperModel
m=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=2)
for f in ["../v8/plan/voice/%s.wav"%i for i in "request roger rotate start1 start2 taxi taxirb v1".split()]:
    X=np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error","-i",f,"-ar","16000","-ac","1","-f","f32le","-"],capture_output=True).stdout,np.float32);X=np.concatenate([np.zeros(6000,np.float32),X,np.zeros(8000,np.float32)])
    s,_=m.transcribe(X,language="en",beam_size=3,condition_on_previous_text=False);print(os.path.basename(f)[:-4],"|"," ".join(k.text.strip() for k in s),flush=True)
