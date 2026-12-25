# python3 voice/say9.py: the lines that version 9 says anew. Needs voices/ (scripts/build-atc.mjs downloads and checks them) and piper-tts 1.9.2
import subprocess,os
L=[("cleared","en_US-john-medium",1.12,"Three two zero, runway one zero, cleared for take-off."),
("roger","en_US-joe-medium",1.22,"Runway one zero, cleared for take-off, three two zero."),
("lineup","en_US-john-medium",1.12,"Three two zero, line up and wait, runway one zero."),
("brakes","en_GB-cori-high",1.1,"Confirm brakes released?"),("released","en_US-joe-medium",1.1,"Brakes released."),
("ready","en_US-joe-medium",1.15,"Ground crew, flight deck. Ready for push back."),
("bye","en_US-john-medium",.95,"Three two zero, have a good flight.")]
os.makedirs("dry",exist_ok=True)
for i,v,s,t in L:subprocess.run(["venv/bin/python","-m","piper","-m",f"voices/{v}.onnx","-f",f"dry/{i}.wav","--length-scale",str(1/s),"--noise-scale","0.4","--noise-w-scale","0.4","--sentence-silence","0.12"],input=t.encode(),check=True,capture_output=True)
