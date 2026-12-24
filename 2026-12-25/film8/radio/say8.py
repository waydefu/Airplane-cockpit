import subprocess,json,sys,os,numpy as np
from scipy.io import wavfile
P="venv/bin/piper";V="voices/en_US-%s-medium.onnx"
# id, voice, radio, speed, words, subtitle
L=[("call1","kristin",1,1.0,"Three two zero, [[ sˈʌŋ ʃˈɑːn ]] Ground. How do you read?","320，松山地面，聽得到嗎？"),
("call2","kristin",1,.92,"Three two zero?","320？"),
("awake","joe",1,1.0,"[[ sˈʌŋ ʃˈɑːn ]] Ground, three two zero. Good morning. Loud and clear.","松山地面，320，早安。聽得很清楚。"),
("ready","joe",1,1.05,"Ground crew, flight deck. Ready for push back.","地勤，這裡是駕駛艙，準備後推。"),
("brake","john",1,1.0,"Flight deck, ground crew. Release parking brake.","駕駛艙，請放開停機煞車。"),
("start2","joe",0,1.0,"Starting engine two.","啟動 2 號引擎。"),
("start1","joe",0,1.0,"Starting engine one.","啟動 1 號引擎。"),
("both","mike",0,1.0,"Both engines stable.","兩具引擎穩定。"),
("taxirb","joe",1,1.1,"Holding point, runway one zero. Three two zero.","跑道 10 等待點，320。"),
("lineup","john",1,1.1,"Three two zero, line up and wait, runway one zero.","320，進跑道 10 等待。"),
("request","joe",1,1.1,"Three two zero, request push back and start up.","320，請求後推、開車。"),
("approved","kristin",1,1.1,"Three two zero, push back and start up approved.","320，核准後推、開車。"),
("taxi","kristin",1,1.1,"Three two zero, taxi to holding point, runway one zero.","320，滑行到跑道 10 等待點。"),
("cleared","john",1,1.0,"Three two zero, runway one zero. Cleared for take-off.","320，跑道 10，許可起飛。"),
("roger","joe",0,.95,"Cleared for take-off.","許可起飛。"),
("hundred","mike",0,1.05,"One hundred.",""),("v1","mike",0,1.0,"Vee one.",""),("rotate","mike",0,.95,"Rotate.",""),
("positive","mike",0,1.0,"Positive climb.",""),("gear","joe",0,1.0,"Gear up.",""),
("bye","kristin",1,.92,"Three two zero, have a good flight.","320，一路順風。")]
os.makedirs("dry",exist_ok=True)
for i,v,r,s,t,z in L:
    subprocess.run([P,"-m",V%v,"-f",f"dry/{i}.wav","--length-scale",str(1/s),"--noise-scale","0.4","--noise-w-scale","0.4","--sentence-silence","0.22"],input=t.encode(),check=True,capture_output=True)
json.dump([[a,c,f] for a,b,c,d,e,f in L],open("lines.json","w"),ensure_ascii=False)
hear=[]
for i,*_ in L:
    r,x=wavfile.read(f"dry/{i}.wav");e=np.abs(x.astype(float));k=np.where(e>e.max()*.02)[0];print(i,round(len(x)/r,2),"speech",round((k[-1]-k[0])/r,2))
