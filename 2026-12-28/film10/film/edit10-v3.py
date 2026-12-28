"""Version 10, the take-off only, second cut. T=0 is the stroke of the music on which the lamps come on (109.69 s of music/titan.mp3); its strokes come every 6 s, a beat is .375 s."""
HIT=109.69;FPS=30;A,B=-10.99,42.0
# start, clip, second of the clip there, seconds of the dissolve out of the shot before
SHOTS=[(A,"x_dark",0,0),(-4.8,"x_line",.4,1.0),(3,"x_spool",.1,.5),(6.75,"x_fan",.1,.4),(10.5,"x_go",.1,0),
 (13.5,"x_wheel",.1,0),(15.75,"x_hundred",.1,0),(17.625,"x_low",.1,0),(20.25,"x_v1",.1,0),(21.75,"x_cap",.1,0),
 (24,"x_rot",.1,0),(27,"x_up",.9,.4),(30.3,"x_belly",.15,.5),(35.9,"x_climb",.0,.8)]   # slower than the second cut: 14 shots for 16
TW,CR="site/public/audio/tower/","site/public/audio/crew/"
VOICE=[(-7.9,TW+"takeoff-2.mp3",4,"跑道 10，許可起飛，DEMOAIR 320。"),(15.9,CR+"fly-hundred.mp3",3,""),(20.45,CR+"fly-v1.mp3",5,""),(21.9,CR+"fly-rotate.mp3",3,""),(26.7,CR+"fly-climb.mp3",6,""),(28.2,CR+"fly-gear.mp3",5,"")]
