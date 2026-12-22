#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-only
# Speaks the lines that scripts/build-chatter.mjs hands over. Not meant to be called by hand.
#   pip install piper-tts==1.9.2 [faster-whisper==1.2.1]
#   python -I chatter-voice.py JOBS.json OUTDIR TAKES [WHISPER_MODEL]
# Synthesis is partly random. With a speech recognition model every line is spoken up to TAKES times and the take that is
# understood best is kept; what was understood goes to stdout, one JSON object per line. Without a model the first take stays.
import json, re, sys
import numpy as np
import onnxruntime as ort
from piper_tts import PiperVoice, SynthesisConfig

RATE = 22050
GAP = np.zeros(int(.22 * RATE), np.float32)
jobs_file, out, takes = sys.argv[1], sys.argv[2], int(sys.argv[3])
recogniser = None
if len(sys.argv) > 4:
    from faster_whisper import WhisperModel
    recogniser = WhisperModel(sys.argv[4], device="cpu", compute_type="int8", cpu_threads=2)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
voices = {}


def session(model):
    return ort.InferenceSession(model, options, providers=["CPUExecutionProvider"])


def speak(model, text, speed):
    if model not in voices:
        voices[model] = PiperVoice.load(model)
        voices[model].session = session(model)
    config = SynthesisConfig(length_scale=1 / speed, noise_scale=.4, noise_w_scale=.4)
    parts = []
    for chunk in voices[model].synthesize(text, config):
        parts += [chunk.audio_float_array, GAP]
    return np.concatenate(parts[:-1])


def trim(x):
    loud = np.flatnonzero(np.abs(x) > .01)
    return x[max(0, loud[0] - 1500):loud[-1] + 1500].astype(np.float32)


def plain(text):
    # The recogniser leaves out "uh" and writes some words another way.
    text = re.sub(r"\b(uh|um|ah+)\b", "", text.lower()).replace("alright", "all right").replace("okay", "ok")
    return re.sub(r"[^a-z0-9]", "", text)


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def understood(cues):
    joined = np.concatenate([np.concatenate([c, GAP]) for c in cues])
    joined = np.concatenate([GAP, joined])
    at = np.arange(0, len(joined) / RATE, 1 / 16000)
    heard = recogniser.transcribe(np.interp(at, np.arange(len(joined)) / RATE, joined).astype(np.float32), language="en",
                                  beam_size=1, temperature=0, max_new_tokens=120, condition_on_previous_text=False)[0]
    return " ".join(s.text.strip() for s in heard)


for job in json.load(open(jobs_file)):
    best = None
    for take in range(takes if recogniser else 1):
        cues = [trim(speak(job["model"], text, job["speed"])) for text in job["parts"]]
        heard = understood(cues) if recogniser else ""
        wanted = plain(job["subtitle"])
        errors = distance(wanted, plain(heard)) if recogniser else 0
        if best is None or errors < best[0]:
            best = (errors, take + 1, heard, cues)
        if errors <= .03 * len(wanted):
            break
    for i, cue in enumerate(best[3]):
        cue.tofile(f"{out}/{job['id']}.{i}.f32")
    print(json.dumps({"id": job["id"], "errors": best[0], "of": len(wanted), "take": best[1], "heard": best[2]}), flush=True)
