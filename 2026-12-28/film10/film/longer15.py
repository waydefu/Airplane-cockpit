"""music/titan-15.wav: the piece with strokes 4-7 twice (titan-long.wav) and 19-22 twice; the engines' repeat of the version before is gone"""
t=open("film/longer12.py").read();a=t.index("o2=offset(");exec(t[:a])
o2=offset(S(19),S(23));out=twice(a_:=globals()["a"],S(19),S(23),o2) if False else twice(np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i","music/titan-long.wav","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float),S(19),S(23),o2)
print("length",len(out)/SR,"o2",o2)
f=wave.open("music/titan-15.wav","wb");f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((np.clip(out/1.2,-1,1)*32767).astype("<i2").tobytes());f.close()
