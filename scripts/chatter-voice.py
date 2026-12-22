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
INITIALS = ["zh", "ch", "sh"] + list("bpmfdtnlgkhjqxrzcsyw")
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


def english(model, text, speed):
    if model not in voices:
        voices[model] = PiperVoice.load(model)
        voices[model].session = session(model)
    config = SynthesisConfig(length_scale=1 / speed, noise_scale=.4, noise_w_scale=.4)
    parts = []
    for chunk in voices[model].synthesize(text, config):
        parts += [chunk.audio_float_array, GAP]
    return np.concatenate(parts[:-1])


def mandarin(model, text, speed):
    """Pinyin goes to the model as it is: the text analysis that Piper offers for Mandarin is not needed."""
    if model not in voices:
        voices[model] = (session(model), json.load(open(model + ".json"))["phoneme_id_map"])
    run, ids_of = voices[model]
    ids = list(ids_of["^"])
    for token in text.split():
        syllable = re.fullmatch(r"([a-z]+)([1-5])", token)
        if not syllable:
            ids += ids_of[token] + ids_of["_"]
            continue
        sound, tone = syllable.groups()
        first = next((x for x in INITIALS if sound.startswith(x) and sound[len(x):] in ids_of), "Ø")
        ids += ids_of[first] + ids_of[sound if first == "Ø" else sound[len(first):]] + ids_of[tone] + ids_of["_"]
    ids += ids_of["$"]
    return run.run(None, {"input": np.array([ids], np.int64), "input_lengths": np.array([len(ids)], np.int64),
                          "scales": np.array([.5, 1 / speed, .5], np.float32)})[0].squeeze()


def trim(x):
    loud = np.flatnonzero(np.abs(x) > .01)
    return x[max(0, loud[0] - 1500):loud[-1] + 1500].astype(np.float32)


def plain(text, language):
    # The recogniser leaves out "uh" and writes some words another way.
    text = re.sub(r"\b(uh|um|ah+)\b", "", text.lower()).replace("alright", "all right").replace("okay", "ok")
    return re.sub(r"[^\u4e00-\u9fff]" if language == "zh" else r"[^a-z0-9]", "", text)


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def understood(cues, language):
    joined = np.concatenate([np.concatenate([c, GAP]) for c in cues])
    joined = np.concatenate([GAP, joined])
    at = np.arange(0, len(joined) / RATE, 1 / 16000)
    heard = recogniser.transcribe(np.interp(at, np.arange(len(joined)) / RATE, joined).astype(np.float32), language=language,
                                  beam_size=1, temperature=0, max_new_tokens=120, condition_on_previous_text=False,
                                  initial_prompt="以下是台灣的機內廣播，使用正體中文。" if language == "zh" else None)[0]
    return " ".join(s.text.strip() for s in heard)


for job in json.load(open(jobs_file)):
    say, language = (mandarin, "zh") if job["mandarin"] else (english, "en")
    best = None
    for take in range(takes if recogniser else 1):
        cues = [trim(say(job["model"], text, job["speed"])) for text in job["parts"]]
        heard = understood(cues, language) if recogniser else ""
        wanted = plain(job["subtitle"], language)
        errors = distance(wanted, plain(heard, language)) if recogniser else 0
        if best is None or errors < best[0]:
            best = (errors, take + 1, heard, cues)
        if errors <= .03 * len(wanted):
            break
    for i, cue in enumerate(best[3]):
        cue.tofile(f"{out}/{job['id']}.{i}.f32")
    print(json.dumps({"id": job["id"], "errors": best[0], "of": len(wanted), "take": best[1], "heard": best[2]}, ensure_ascii=False), flush=True)
