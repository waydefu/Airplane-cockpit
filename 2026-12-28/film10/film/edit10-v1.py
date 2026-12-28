"""Version 10, the take-off only. T=0 is the stroke of the music on which the lamps come on (109.69 s of music/titan.mp3); its strokes come every 6 s, a beat is .375 s."""
HIT=109.69;FPS=30;A,B=-5.5,28.0
# start, clip, second of the clip there, dissolve
SHOTS=[(A,"x_dark",0,0),(-2.0,"x_line",0,0),(3,"x_spool",0,0),(6,"x_n1",0,0),(7.875,"x_fan",0,0),(9.75,"x_go",0,0),
 (11.25,"x_wheel",0,0),(12,"x_low",0,0),(13.5,"x_hundred",0,0),(14.625,"x_nose",0,0),(15.375,"x_fan2",0,0),(16.125,"x_v1",0,0),(17.25,"x_cap",0,0),
 (18,"x_rot",0,0),(20.25,"x_up",0,0),(22.5,"x_gear",0,0),(24,"x_climb",0,0)]
TW,CR="site/public/audio/tower/","site/public/audio/crew/"
VOICE=[(-5.2,TW+"takeoff-2.mp3",4,"跑道 10，許可起飛，DEMOAIR 320。"),(13.35,CR+"fly-hundred.mp3",3,""),(16.35,CR+"fly-v1.mp3",4,""),(17.42,CR+"fly-rotate.mp3",3,""),(20.5,CR+"fly-climb.mp3",4,""),(22.0,CR+"fly-gear.mp3",4,"")]
HUSH=(17.32,18.0)      # engines and wheels hold their breath, the music goes on
