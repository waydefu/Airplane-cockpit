#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-only
# Rebuilds public/audio/a320 from the GPL-2.0 WAVs kept in the repository's own
# corresponding-source archive, and the air conditioning from a script of our own.
# Needs: tar, ffmpeg (libmp3lame), ffprobe, python3, node.
#
# Loops: the source is filtered and cross-faded into an exactly periodic loop of P
# samples, then encoded with PAD seconds of the same period before and after it.
# The player loops [PAD, PAD+P/rate]. Any codec delay or padding only shifts the
# window inside a periodic signal, so the loop is seamless in every decoder.
# One-shots stay PCM WAV: no codec delay between the press and the click.
set -euo pipefail
cd "$(dirname "$0")/.."
ARCHIVE=public/assets/a320/flightgear-source.tar.gz
OUT=public/audio/a320
ROOT=vendor/flightgear-a320
RATE=22050
PAD=3307   # samples, about 0.15 s; more than any MP3 encoder+decoder delay
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
tar -xzf "$ARCHIVE" -C "$TMP" "$ROOT/Sounds" "$ROOT/LICENSE" "$ROOT/README.copyright.md" "$ROOT/REVISION" 2>/dev/null
SRC="$TMP/$ROOT/Sounds"
mkdir -p "$OUT"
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
  local edits="atrim=start=$start:duration=$length,asetpts=PTS-STARTPTS,afade=t=in:d=0.001,afade=t=out:st=$(python3 -c "print(round($length-$fade,4))"):d=$fade,volume=${gain}dB"
  if [[ "${8:-wav}" == mp3 ]]; then
    ff -i "$SRC/$source" -af "$edits,aresample=$rate" -ac 1 -c:a libmp3lame -b:a 56k -flags:a +bitexact -map_metadata -1 "$OUT/$name.mp3"
  else
    ff -i "$SRC/$source" -af "$edits,aresample=$rate" -ac 1 -c:a pcm_s16le -flags:a +bitexact -map_metadata -1 "$OUT/$name.wav"
  fi
  printf '%s\t%s\t%s\t%s\t%s\n' "$name.${8:-wav}" "$source" shot 0 "$edits; $rate Hz" >> "$TMP/rows.tsv"
}

#    name     source                     start fade period curve gain  filters
loop avionics SASA/A320_cabin.wav        2205  3307 86400  tri   3     "highpass=f=45"
synth aircond synth-aircond.mjs 75000   # upstream's recording is marked GPL v3, see docs/LICENSE-REVIEW.zh-TW.md
loop apu      SASA/x320_apu.wav          4410  4410 60000  tri   -3    "highpass=f=45,lowpass=f=2600:p=1"

# Engines: the archive has CFM56 recordings, not the LEAP-1A of the A320neo.
loop engine-inside  SASA/CFM56B/cockpit/cfm-idle.wav  2205  8820 110250 qsin  -1  "highpass=f=30,lowpass=f=5000:p=1"
loop engine-outside SASA/CFM56B/external/cfm-idle.wav 2205  6615 130095 qsin  -1  "highpass=f=30"
loop starter        SASA/CFM56B/start/A320_cockpit_starter.wav 44100 11025 99225 qsin 14 "highpass=f=30,lowpass=f=3000:p=1"
loop flaps          SASA/A320_flapmotor.wav           4410  6615 77175  qsin  -3  "highpass=f=45"
# Four strokes of the power transfer unit, cut in the pauses between two strokes.
loop ptu            Hydraulic/airbus_ptu.wav          25346 600  28652  tri   9   "highpass=f=60"

#    name     source                     start  len   fade  rate  gain
shot button   Cockpit/pushbutton.wav     0.039  0.090 0.030 44100 2
shot fcu      Cockpit/button3.wav        0.003  0.036 0.010 44100 -4
shot switch   Cockpit/switch.wav         0.017  0.100 0.030 48000 -5
shot knob     Cockpit/knob.wav           0      0.0206 0.006 44100 -6
shot lever    Cockpit/detenta.wav        0.024  0.078 0.020 44100 -5
shot relay    Cockpit/relay-external.wav 0.058  0.349 0.040 48000 -4
shot chime    Cockpit/cabin-chime.wav    0      1.075 0.060 22050 0 mp3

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
under $ROOT/Sounds/, and scripts/build-audio.sh in this project's repository rebuilds
every file here from that archive and from scripts/synth-aircond.mjs.

The engine recordings (engine-inside, engine-outside, starter) are of a CFM56 engine, as in the
upstream project. The application shows an A320neo with LEAP-1A engines, which sound different.
Levels, and the change of pitch while an engine speeds up or slows down, are our own (illustrative).

Only samples used by the application are distributed here. The master-warning recording is left out
because that system is not simulated. Wind, rain, distant apron noise, the electric hydraulic pumps and
the ground power unit are not recorded: src/audio-synth.mjs synthesises them.
The project does not imply endorsement by Airbus or FlightGear.
NOTICE
} > "$OUT/NOTICE.txt"

python3 -I - "$TMP" "$OUT" "$SRC" "$RATE" "$PAD" "$ARCHIVE" <<'PY'
import sys,json,hashlib,os
tmp,out,src,rate,pad,archive=sys.argv[1:]
rate,pad=int(rate),int(pad)
sha=lambda p:hashlib.sha256(open(p,"rb").read()).hexdigest()
files={}
for row in open(tmp+"/rows.tsv"):
    name,source,kind,period,edits=row.rstrip("\n").split("\t")
    own=source.startswith("scripts/")   # our own script instead of an upstream recording
    entry={"source":source if own else "Sounds/"+source,"sourceSha256":sha(source if own else os.path.join(src,source)),**({"synthesised":True} if own else {}),"sha256":sha(os.path.join(out,name)),
           "bytes":os.path.getsize(os.path.join(out,name)),"kind":kind,"edits":edits}
    if kind=="loop":
        entry["loopStart"]=round(pad/rate,6);entry["loopEnd"]=round((pad+int(period))/rate,6)
    files[name]=entry
data={"licence":"GPL-2.0-only","upstream":"https://github.com/legoboyvdlp/A320-family",
      "revision":open(tmp+"/vendor/flightgear-a320/REVISION").read().strip(),
      "correspondingSource":archive,"builtBy":"scripts/build-audio.sh",
      "totalBytes":sum(f["bytes"] for f in files.values()),"files":files}
json.dump(data,open(out+"/sources.json","w"),indent=1);open(out+"/sources.json","a").write("\n")
print("audio:",len(files),"files,",data["totalBytes"],"bytes")
PY
