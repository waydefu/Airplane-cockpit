#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-only
# Rebuilds public/audio/a320 from the GPL-2.0 WAVs kept in the repository's own
# corresponding-source archives, and the air conditioning from a script of our own.
# Needs: tar, ffmpeg (libmp3lame), ffprobe, python3, node.
#
# Loops: the source is filtered and cross-faded into an exactly periodic loop of P
# samples, then encoded with PAD seconds of the same period before and after it.
# The player loops [PAD, PAD+P/rate]. Any codec delay or padding only shifts the
# window inside a periodic signal, so the loop is seamless in every decoder.
# One-shots stay PCM WAV: no codec delay between the press and the click.
set -euo pipefail
# The second archive holds five more WAVs of the same upstream commit. It is a separate file because the aircraft model
# is tied to the SHA-256 of the first one.
cd "$(dirname "$0")/.."
ARCHIVE=public/assets/a320/flightgear-source.tar.gz
EXTRA=public/assets/a320/flightgear-audio-source.tar.gz
OUT=${OUT:-public/audio/a320}
ROOT=vendor/flightgear-a320
RATE=22050
PAD=3307   # samples, about 0.15 s; more than any MP3 encoder+decoder delay
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
tar -xzf "$ARCHIVE" -C "$TMP" "$ROOT/Sounds" "$ROOT/LICENSE" "$ROOT/README.copyright.md" "$ROOT/REVISION" 2>/dev/null
SRC="$TMP/$ROOT/Sounds"
tar -xzf "$EXTRA" -C "$TMP"
mkdir -p "$OUT"
# The items of src/audio-items.mjs that sound as they did before are also cut as before.
PUT_BACK=${PUT_BACK-$(node -e 'import("./src/audio-items.mjs").then(m=>console.log(m.PUT_BACK.join(" ")))')}
before(){ [[ " $PUT_BACK " == *" $1 "* ]]; }
rm -f "$OUT"/*.mp3 "$OUT"/*.wav
: > "$TMP/rows.tsv"
ff(){ ffmpeg -nostdin -v error -y -fflags +bitexact "$@"; }

# Folds [start, start+period+fade) into one exact period, then adds PAD samples of the same period on each side.
cat > "$TMP/fold.py" <<'PY'
import sys,math
from array import array
src,dst,start,fade,period,curve,pad=sys.argv[1:]
start,fade,period,pad=map(int,(start,fade,period,pad))
x=array("f",open(src,"rb").read())[start:start+period+fade]
if len(x)!=period+fade:sys.exit("source too short for loop: %d < %d"%(len(x),period+fade))
loop=x[:period]
for i in range(fade):
    t=(i+.5)/fade
    up,down=(math.sin(t*math.pi/2),math.cos(t*math.pi/2)) if curve=="qsin" else (t,1-t)
    loop[i]=x[i]*up+x[period+i]*down          # the tail of the take leads into its own start
out=array("f",(loop[(i-pad)%period] for i in range(period+2*pad)))
open(dst,"wb").write(out.tobytes())
PY

# loop NAME SOURCE START FADE PERIOD CURVE GAIN_DB FILTERS   (START/FADE/PERIOD in samples at RATE)
loop(){
  local name=$1 source=$2 start=$3 fade=$4 period=$5 curve=$6 gain=$7 filters=$8
  ff -i "$SRC/$source" -af "aresample=$RATE,$filters,volume=${gain}dB" -ac 1 -ar $RATE -f f32le "$TMP/$name.f32"
  python3 -I "$TMP/fold.py" "$TMP/$name.f32" "$TMP/$name.loop.f32" "$start" "$fade" "$period" "$curve" "$PAD"
  ff -f f32le -ar $RATE -ac 1 -i "$TMP/$name.loop.f32" -c:a libmp3lame -b:a 56k -flags:a +bitexact -map_metadata -1 "$OUT/$name.mp3"
  printf '%s\t%s\t%s\t%s\t%s\n' "$name.mp3" "$source" loop "$period" "resample $RATE Hz; $filters; from sample $start; ${fade}-sample $curve cross-fade; ${gain} dB; MP3 56 kbit/s mono" >> "$TMP/rows.tsv"
}
# synth NAME SCRIPT PERIOD   The script writes the period with PAD samples more on both sides, as the loops above have them.
synth(){
  local name=$1 script=$2 period=$3
  node "scripts/$script" "$TMP/$name.loop.f32"
  [[ $(stat -c %s "$TMP/$name.loop.f32") == $(( (period+2*PAD)*4 )) ]] || { echo "$script: another length than expected"; exit 1; }
  ff -f f32le -ar $RATE -ac 1 -i "$TMP/$name.loop.f32" -c:a libmp3lame -b:a 56k -flags:a +bitexact -map_metadata -1 "$OUT/$name.mp3"
  printf '%s\t%s\t%s\t%s\t%s\n' "$name.mp3" "scripts/$script" loop "$period" "synthesised at $RATE Hz, no recording used; MP3 56 kbit/s mono" >> "$TMP/rows.tsv"
}
# shot NAME SOURCE START_SECONDS LENGTH_SECONDS FADEOUT_SECONDS RATE GAIN_DB
shot(){
  local name=$1 source=$2 start=$3 length=$4 fade=$5 rate=$6 gain=$7
  local edits="${HIGHPASS:+highpass=f=$HIGHPASS,}atrim=start=$start:duration=$length,asetpts=PTS-STARTPTS,afade=t=in:d=0.001,afade=t=out:st=$(python3 -c "print(round($length-$fade,4))"):d=$fade,volume=${gain}dB"
  if [[ "${8:-wav}" == mp3 ]]; then
    ff -i "$SRC/$source" -af "$edits,aresample=$rate" -ac 1 -c:a libmp3lame -b:a 56k -flags:a +bitexact -map_metadata -1 "$OUT/$name.mp3"
  else
    ff -i "$SRC/$source" -af "$edits,aresample=$rate" -ac 1 -c:a pcm_s16le -flags:a +bitexact -map_metadata -1 "$OUT/$name.wav"
  fi
  printf '%s\t%s\t%s\t%s\t%s\n' "$name.${8:-wav}" "$source" shot 0 "$edits; $rate Hz" >> "$TMP/rows.tsv"
}

# slots NAME GAIN_DB BITRATE FILTERS SOURCE:START:LENGTH ...   Each part gets its own slot between two silences, so a codec
# delay cannot cut into it. Slot lengths are rounded up to 10 ms and written to sources.json.
slots(){
  local name=$1 gain=$2 bitrate=$3 filters=$4; shift 4
  : > "$TMP/$name.f32"; local list="" at=0 i=0
  for part in "$@"; do
    IFS=: read -r source start length <<<"$part"
    ff -i "$SRC/$source" -af "aresample=$RATE,atrim=start=$start:duration=$length,asetpts=PTS-STARTPTS,$filters,afade=t=in:d=0.004,afade=t=out:st=$(python3 -c "print(round($length-.02,4))"):d=0.02,volume=${gain}dB" -ac 1 -ar $RATE -f f32le "$TMP/part.f32"
    python3 -I - "$TMP/part.f32" "$TMP/$name.f32" "$RATE" "$SLOT_SILENCE" "$TMP/slot" <<'PYSLOT'
import sys,math
data=open(sys.argv[1],"rb").read();rate=int(sys.argv[3]);quiet=int(float(sys.argv[4])*rate)
n=len(data)//4;total=math.ceil((n+2*quiet)/(rate/100))*rate//100
open(sys.argv[2],"ab").write(b"\0"*4*quiet+data+b"\0"*4*(total-n-quiet));open(sys.argv[5],"w").write("%.6f"%(total/rate))
PYSLOT
    list+="${list:+,}[$at,$(cat "$TMP/slot")]"; at=$(python3 -c "print(round($at+$(cat "$TMP/slot"),6))"); i=$((i+1))
  done
  ff -f f32le -ar $RATE -ac 1 -i "$TMP/$name.f32" -c:a libmp3lame -b:a $bitrate -flags:a +bitexact -map_metadata -1 "$OUT/$name.mp3"
  local first="${1%%:*}"
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$name.mp3" "$first" slots "$list" "parts (source:start:seconds) $*; $filters; ${gain} dB; $SLOT_SILENCE s of silence on both sides of each part; MP3 $bitrate mono" "$*" >> "$TMP/rows.tsv"
}
SLOT_SILENCE=0.06

#    name     source                     start fade period curve gain  filters
loop avionics SASA/A320_cabin.wav        2205  3307 86400  tri   3     "highpass=f=45"
synth aircond synth-aircond.mjs 75000   # upstream's recording is marked GPL v3, see docs/LICENSE-REVIEW.zh-TW.md

# Engines: the archive has CFM56 recordings, not the LEAP-1A of the A320neo. From outside, the steady tones, which give the CFM56
# away, are cut out; only the broadband noise is kept. All else of the LEAP-1A is synthesised in the browser.
cut(){ local out="" f w g p; for p in "$@"; do IFS=: read -r f w g <<<"$p"; out+=",equalizer=f=$f:width_type=h:width=$w:g=-$g"; done; echo "${out#,}"; } # FREQUENCY:WIDTH_HZ:DB
# Two whistles in the recording of the APU; the one at 1190 Hz is probably an electric pump that ran at the same time.
APU_TONES="$(cut 1190:30:6 2154:40:6),"; if before apu-run; then APU_TONES=""; fi
loop apu      SASA/x320_apu.wav          4410  4410 60000  tri   -3    "${APU_TONES}highpass=f=45,lowpass=f=2600:p=1"
OUTSIDE_TONES="$(cut 131.9:10:7 148:10:8 220:14:21 295.4:12:16 339.8:12:15 2087.4:20:8 4251.5:24:7 5610.5:26:21 6284:44:15 6937:30:9 7083.1:36:12 7352.9:24:5 7828.7:24:7)"
if before idle-outside; then OUTSIDE_TONES=""; else OUTSIDE_TONES+=","; fi
if before idle-inside; then loop engine-inside SASA/CFM56B/cockpit/cfm-idle.wav 2205 8820 110250 qsin -1 "highpass=f=30,lowpass=f=5000:p=1"; fi
loop engine-outside SASA/CFM56B/external/cfm-idle.wav 2205  6615 130095 qsin  -1 "${OUTSIDE_TONES}highpass=f=30"
if before starter; then loop starter SASA/CFM56B/start/A320_cockpit_starter.wav 44100 11025 99225 qsin 14 "highpass=f=30,lowpass=f=3000:p=1"; fi
if before flaps; then loop flaps SASA/A320_flapmotor.wav 4410 6615 77175 qsin -3 "highpass=f=45"; fi
if ! before pump; then loop pump Hydraulic/yellowHydPump.wav 1102  6615 40000  tri   -4 "highpass=f=60"; fi
# Power transfer unit: its start, and the only three strokes of the take that are not copies of each other.
# Before: four strokes, cut in the pauses between two of them.
if before ptu; then loop ptu Hydraulic/airbus_ptu.wav 25346 600 28652 tri 9 "highpass=f=60"
else slots ptu 6 56k "highpass=f=60" Hydraulic/airbus_ptu.wav:0.13:0.31 Hydraulic/airbus_ptu.wav:0.44:0.31 Hydraulic/airbus_ptu.wav:0.76:0.35 Hydraulic/airbus_ptu_on.wav:0:0.93; fi

#    name     source                     start  len   fade  rate  gain
if before button; then shot button Cockpit/pushbutton.wav 0.039 0.090 0.030 44100 2
else
  shot button   Cockpit/pushbutton.wav   0.034  0.050 0.020 44100 2
  shot button2  Cockpit/button2.wav      0.338  0.055 0.020 44100 -2
fi
shot fcu      Cockpit/button3.wav        0.003  0.036 0.010 44100 -4
if before switch; then shot switch Cockpit/switch.wav 0.017 0.100 0.030 48000 -5
else shot switch Cockpit/switch.wav      0.013  0.070 0.030 44100 -5; fi
shot knob     Cockpit/knob.wav           0      0.0206 0.006 44100 -6
if before thrust; then shot lever Cockpit/detenta.wav 0.024 0.078 0.020 44100 -5
else HIGHPASS=80 shot lever Cockpit/detenta.wav 0.020 0.060 0.020 44100 -5; fi
if ! before flaplever; then shot flaplever SASA/A320_flaplever.wav 0.115 0.135 0.030 22050 0; fi
if before relay; then shot relay Cockpit/relay-external.wav 0.058 0.349 0.040 48000 -4
else
  shot relay  Cockpit/relay-external.wav 0.046  0.355 0.040 16000 -4
  shot relay-battery Cockpit/relay-battery.wav 0 0.120 0.030 16000 2
fi
if before chime; then shot chime Cockpit/cabin-chime.wav 0 1.075 0.060 22050 0 mp3; fi

cp "$TMP/$ROOT/LICENSE" "$OUT/LICENSE.txt"
{
cat <<NOTICE
A320 cockpit sound samples
==========================

NOTICE
cat "$TMP/$ROOT/README.copyright.md"
cat <<NOTICE


Origin: FlightGear A320-family, https://github.com/legoboyvdlp/A320-family
Commit: $(cat "$TMP/$ROOT/REVISION")
Licence: GNU General Public License version 2, see LICENSE.txt in this directory.

Except aircond.mp3, these files are MODIFIED versions of the upstream WAV files: trimmed,
filtered, level-adjusted, cross-faded into loops and re-encoded. sources.json lists, for
each file, the upstream path, both SHA-256 values and the exact edits.

aircond.mp3 (air conditioning, since 2026-12-23) is this project's own work, GPL-2.0-only. It is
calculated by scripts/synth-aircond.mjs from noise and contains no recording. It replaces a file
made from upstream's Sounds/SASA/A320_aircond.wav, which is marked "Licensed under GPL v3".

Corresponding source: the unmodified WAVs are in ../../assets/a320/flightgear-source.tar.gz
and ../../assets/a320/flightgear-audio-source.tar.gz, under $ROOT/Sounds/ in both,
and scripts/build-audio.sh in this project's repository rebuilds every file here from them
and from scripts/synth-aircond.mjs.

The engine recording (engine-outside) is of a CFM56 engine, as in the
upstream project. The application shows an A320neo with LEAP-1A engines, which sound different. The strongest
steady tones of the CFM56 have been cut out, so that this file is used as background noise only.
The tones of the LEAP-1A are SYNTHESISED, not recorded: their frequencies are calculated from the type
certificate data (N1 100 % = 3856 rpm, N2 100 % = 16645 rpm), its gear ratio for the hydraulic pump and 18 fan blades.
What is heard of them inside, and the growl after light-off, follows measurements of two cabin recordings
(freesound.org 729477 by Ryding and 853381 by George_Papargyris, both CC BY 4.0). Only numbers were taken from
them: neither recording is distributed or played here, and neither names its engine.
The aircraft, engine and microphone position of every upstream recording are otherwise unknown; none of them is
claimed to be an A320neo. "pump" is one recording used for both the yellow and the blue electric pump.
Levels, and the change of pitch while a machine speeds up or slows down, are our own (illustrative).

Only samples used by the application are distributed here. The master-warning recording is left out
because that system is not simulated. Wind, rain, distant apron noise, the ground power unit, the airflow of the
air conditioning, the engine and starter tones, the noise of an idling engine inside, the light-off, the APU starter,
the flap motor, the cabin chime and the sliding of a lever are not recorded: src/audio-synth.mjs and src/audio-beds.mjs synthesise them.
The project does not imply endorsement by Airbus or FlightGear.
NOTICE
[[ -z "$PUT_BACK" ]] || printf '\nThese items are as they were in an earlier version, unlike what is said above: %s\n' "$PUT_BACK"
} > "$OUT/NOTICE.txt"

python3 -I - "$TMP" "$OUT" "$SRC" "$RATE" "$PAD" "$ARCHIVE" "$EXTRA" <<'PY'
import sys,json,hashlib,os
tmp,out,src,rate,pad,archive,extra=sys.argv[1:]
rate,pad=int(rate),int(pad)
sha=lambda p:hashlib.sha256(open(p,"rb").read()).hexdigest()
files={}
for row in open(tmp+"/rows.tsv"):
    name,source,kind,period,edits,*more=row.rstrip("\n").split("\t")
    own=source.startswith("scripts/")   # our own script instead of an upstream recording
    entry={"source":source if own else "Sounds/"+source,"sourceSha256":sha(source if own else os.path.join(src,source)),**({"synthesised":True} if own else {}),"sha256":sha(os.path.join(out,name)),
           "bytes":os.path.getsize(os.path.join(out,name)),"kind":kind,"edits":edits}
    if kind=="loop":
        entry["loopStart"]=round(pad/rate,6);entry["loopEnd"]=round((pad+int(period))/rate,6)
    if kind=="slots":
        entry["slots"]=json.loads("["+period+"]")
        entry["otherSources"]={"Sounds/"+p:sha(os.path.join(src,p)) for p in sorted({m.split(":")[0] for m in more[0].split()}-{source})}
    files[name]=entry
data={"licence":"GPL-2.0-only","upstream":"https://github.com/legoboyvdlp/A320-family",
      "revision":open(tmp+"/vendor/flightgear-a320/REVISION").read().strip(),
      "correspondingSource":archive,"moreCorrespondingSource":extra,"builtBy":"scripts/build-audio.sh",
      "totalBytes":sum(f["bytes"] for f in files.values()),"files":files}
json.dump(data,open(out+"/sources.json","w"),indent=1);open(out+"/sources.json","a").write("\n")
print("audio:",len(files),"files,",data["totalBytes"],"bytes")
PY
