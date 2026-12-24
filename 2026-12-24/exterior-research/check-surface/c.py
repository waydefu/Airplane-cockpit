import urllib.request,urllib.parse,json,time,re
T="""Wing-fuselage_fairing_of_an_Airbus_A320.jpg
VH-VQD_Airbus_A320-232_Jetstar_Airways_(6934985222).jpg
Aft_door_of_A320.jpg
A320neo_Pitot_Tube.jpg
LN-RGM_A320neo_SAS_CFMI_LEAP-1A26_ARN_01.jpg
Airbus_A320_(Aer_Lingus)_(5894542421).jpg
A320_(6718224553).jpg
CFM_International_LEAP_engine_on_a_2023_Airbus_A320neo_operated_by_EasyJet.jpg
EC-MXY_A320neo_Iberia_LEAP-1A26_MAD_01.jpg
Streaks_on_the_wing_top_surface_of_a_Lufthansa_A320.jpg
Estabilizador_horizontal-Airbus_A320.jpg
EC-NZQ_A320neo_Iberia_CFMI_LEAP-1A26_ARN_01.jpg
SE-ROU_A320neo_SAS_CFMI_LEAP_ARN.jpg
A320neo_Nose_Landing_Gear.jpg
Tragfläche_(Airbus_A320).jpg
Airport_Marrakech-Menara_(RAK),_2025_(25).jpg
A320-main-landing-gear.jpg
VVO_5613_(15385316790).jpg
T-way_air_Boeing_737-8Q8_HL8294_20180916_150042.jpg""".split("\n")
UA={"User-Agent":"research-check/1.0"}
q=urllib.parse.urlencode({"action":"query","format":"json","prop":"imageinfo","iiprop":"url|size|extmetadata","iiurlwidth":1280,"titles":"|".join("File:"+t for t in T)})
d=json.load(urllib.request.urlopen(urllib.request.Request("https://commons.wikimedia.org/w/api.php?"+q,headers=UA)))
for p in d["query"]["pages"].values():
    if "imageinfo" not in p: print("MISSING",p["title"]);continue
    i=p["imageinfo"][0];m=i["extmetadata"]
    n=re.sub(r"\W+","_",p["title"][5:-4])[:40]
    print(n,i["width"],i["height"],m.get("LicenseShortName",{}).get("value"),"|",re.sub("<[^>]+>"," ",m.get("ImageDescription",{}).get("value",""))[:250].replace("\n"," "))
    for u,s in((i["thumburl"],""),):
        try: open(n+s+".jpg","wb").write(urllib.request.urlopen(urllib.request.Request(u,headers=UA)).read())
        except Exception as e: print(" fail",e)
        time.sleep(1.5)
    open(n+".url","w").write(i["url"])
