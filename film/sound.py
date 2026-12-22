"""Original score, sound effects and the final mix, all made here with numpy: no samples, no library music.
   python3 sound.py            writes ../.local/film/media/mix.wav (48 kHz stereo)"""
import json, os, subprocess
import numpy as np
SR = 48000; here = os.path.dirname(os.path.abspath(__file__)); media = here + "/../.local/film/media/"
data = json.load(open(media + "cues.json")); script = json.load(open(here + "/script.json")); cues = data["cues"]; LEN = data["length"]; N = int(LEN * SR); rng = np.random.default_rng(12)
said = lambda i, w: cues[i]["start"][cues[i]["text"].index(w)]
music, fx, talk = (np.zeros((N, 2)) for _ in range(3)); T = lambda d: np.arange(int(d * SR)) / SR; hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def put(bus, t, x, gain=1.0, pan=0.0):
    i = int(t * SR); x = x[: max(0, N - i)]
    if i < 0 or not len(x): return
    bus[i : i + len(x), 0] += x * gain * np.cos((pan + 1) * np.pi / 4) * 1.414; bus[i : i + len(x), 1] += x * gain * np.sin((pan + 1) * np.pi / 4) * 1.414
def noise(d, lo, hi): n = int(d * SR); f = np.fft.rfft(rng.standard_normal(n)); q = np.fft.rfftfreq(n, 1 / SR); f *= 1 / (1 + (lo / np.maximum(q, 1)) ** 4) / (1 + (q / hi) ** 4); y = np.fft.irfft(f, n); return y / (np.abs(y).max() + 1e-9)
fade = lambda x, a=0.003, b=0.02: x * np.minimum(1, np.minimum(np.arange(len(x)) / (a * SR), (len(x) - np.arange(len(x))) / (b * SR)))
# ---- instruments
def pizz(m, d=0.55): t = T(d); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * k * t * (1 + 0.0004 * k * k)) * np.exp(-t * (7 + 5 * k)) / k ** 1.15 for k in range(1, 9)) + noise(d, 300, 2500) * np.exp(-t * 90) * 0.25)
def marimba(m, d=0.6): t = T(d); f = hz(m); return fade(np.sin(2 * np.pi * f * t) * np.exp(-t * 8) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 26) + 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 55))
def celesta(m, d=1.6): t = T(d); f = hz(m); return fade(np.sin(2 * np.pi * f * t) * np.exp(-t * 2.8) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 7), 0.002, 0.2)
def bassoon(m, d=0.3): t = T(d); f = hz(m); v = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t * 4); ph = 2 * np.pi * f * np.cumsum(v) / SR; form = lambda q: np.exp(-(((q - 480) / 260) ** 2)) + 0.45 * np.exp(-(((q - 1150) / 350) ** 2)) + 0.12; return fade(sum(np.sin(k * ph + k) * form(k * f) / k ** 0.35 for k in range(1, 18) if k * f < 5000) * (0.7 + 0.3 * np.exp(-t * 9)), 0.018, 0.05) * 0.42
def tuba(m, d=0.42): t = T(d); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * k * t) / k ** 1.5 for k in range(1, 7)) * (0.6 + 0.4 * np.exp(-t * 7)), 0.02, 0.09)
def pad(m, d): t = T(d); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * (1 + e) * t + e * 900) for e in (-0.0018, 0, 0.0021)) / 3 + 0.2 * np.sin(4 * np.pi * f * t), 0.9, 1.3)
def brush(d=0.09): t = T(d); return noise(d, 2500, 9000) * np.exp(-t * 45)
def block(f=900): t = T(0.09); return np.sin(2 * np.pi * f * t) * np.exp(-t * 60)
# ---- the tune: a small, dignified creep in D minor
BEAT = 60 / 108; CH = [(38, (62, 65, 69)), (45, (61, 64, 67)), (38, (62, 65, 69)), (43, (62, 67, 70)), (38, (62, 65, 69)), (46, (62, 65, 70)), (45, (61, 64, 67)), (38, (62, 65, 69))]
TUNE = [[(0, 62), (0.5, 65), (1, 69), (2, 68), (3, 69)], [(0, 67), (0.5, 64), (1, 61), (2.5, 57)], [(0, 62), (0.5, 65), (1, 69), (2, 74), (3, 72)], [(0, 70), (1, 67), (2, 62)], [(0, 69), (0.5, 68), (1, 69), (1.5, 74), (2.5, 69)], [(0, 70), (0.5, 69), (1, 70), (2, 65)], [(0, 64), (0.5, 61), (1, 57), (2, 61), (3, 64)], [(0, 62), (2, 50)]]
def score(a, b, lead=bassoon, g=1.0, beat=BEAT, shift=0, start=0, drums=1.0, oct_=0, chords=1.0):
    bar, t0 = start, a
    while t0 < b - 0.05:
        root, ch = CH[bar % 8]
        for q in range(4):
            u = t0 + q * beat
            if u >= b - 0.05: break
            if q % 2 == 0: put(music, u, pizz(root + shift + (0 if q == 0 else -5 if root > 40 else 7), 0.7), 0.34 * g, -0.15)
            else: [put(music, u + 0.006 * j, pizz(n + shift, 0.3), 0.085 * g * chords, 0.25) for j, n in enumerate(ch)]
            put(music, u, brush(), (0.05 if q % 2 else 0.025) * g * drums, 0.4); put(music, u + beat / 2, brush(0.05), 0.018 * g * drums, 0.4)
        for q, n in TUNE[bar % 8]:
            u = t0 + q * beat
            if lead and u < b - 0.05: put(music, u, lead(n + shift + oct_), 0.17 * g * (0.8 if lead is bassoon else 1.1), -0.3)
        t0 += 4 * beat; bar += 1
OFF = said("off", "goes off") + 0.28; HIT, JAM = 69.75, 70.75; STAMP = said("name", "Permit") + 0.02; END = cues["apply"]["a"] + 0.1; HOLD = cues["counter"]["b"] + 0.25; WIN = said("race", "One wins")
for i, n in enumerate([74, 69, 65, 69]): put(music, 0.05 + i * 0.36, celesta(n, 1.0), 0.13, 0.2)
put(music, 2.95, bassoon(38, 0.34), 0.3); put(music, 3.2, bassoon(37, 0.6), 0.3)
for i in range(12): put(music, 4.75 + i * BEAT / 2, pizz(50 + [0, 0, 7, 0, 8, 7, 0, 0, 7, 8, 9, 11][i], 0.3), 0.15 + i * 0.006, -0.1)
score(STAMP, 15.4, g=1.1); score(15.5, 37.0, lead=marimba, g=0.72, oct_=0); score(37.05, 49.45, lead=bassoon, g=0.78, oct_=-12)
for i in range(6): put(fx, 49.6 + i * 0.5, block(1250 if i % 2 else 950), 0.13, 0.35)  # the clock, and nobody humming
for i, (n, d) in enumerate([(62, 1), (65, 1), (69, 1), (74, 2), (69, 1), (70, 1), (69, 1), (65, 1), (64, 2), (61, 1), (62, 3)]): put(music, 55.5 + sum(x for _, x in [(62, 1), (65, 1), (69, 1), (74, 2), (69, 1), (70, 1), (69, 1), (65, 1), (64, 2), (61, 1), (62, 3)][:i]) * 0.56, celesta(n + 12), 0.1, 0.2)
for n in (50, 57, 65): put(music, 55.3, pad(n, 4.8), 0.05); put(music, 59.6, pad(n - 1 if n != 57 else 57, 4.8), 0.045)
score(65.25, JAM - 0.1, lead=tuba, g=0.95, beat=60 / 120, oct_=-24, drums=2.2)
score(74.3, 82.2, lead=marimba, g=0.7, start=4)
score(84.95, HOLD, lead=tuba, g=0.8, beat=60 / 92, oct_=-24, shift=-2, drums=0.6); put(music, cues["sleepnow"]["a"] - 0.05, celesta(74), 0.09); put(music, cues["sleepnow"]["b"] - 0.35, celesta(81), 0.08)
score(100.45, 105.6, lead=marimba, g=0.7, start=2)
for i, n in enumerate([62, 61, 60, 59, 58]): put(music, 106.05 + i * 0.52, pizz(n, 0.9), 0.17); put(music, 106.05 + i * 0.52, pizz(n - 24, 0.9), 0.24)
for a, ch in ((110.4, (50, 57, 62)), (114.9, (48, 55, 63)), (119.4, (46, 53, 62))): [put(music, a, pad(n, 5.6), 0.05, 0.3 * (j - 1)) for j, n in enumerate(ch)]
for i, n in enumerate([74, 69, 77, 74, 72, 67, 75, 72, 70, 65, 74]): put(music, 110.9 + i * 1.12, celesta(n + (0 if i % 2 else 0), 2), 0.07, 0.4 * (-1) ** i)
score(125.1, 130.5, g=0.85); score(130.6, WIN, lead=None, g=1.25, beat=60 / 220, drums=2.6); [put(music, WIN + 0.02, pizz(n, 1), 0.2) for n in (50, 62, 66, 69)]
score(132.9, 141.7, lead=marimba, g=0.68, start=4)
for i, ch in enumerate([(45, 61, 64, 67), (38, 62, 66, 69, 74)]): [put(music, said("apply", "Apply") + 1.05 + i * 0.42, pizz(n, 1.4), 0.2 if n < 50 else 0.12) for n in ch]
put(music, 151.72, pizz(38, 0.9), 0.4); put(music, 151.72, pizz(50, 0.7), 0.2)
# ---- effects
def thud(g=1.0): t = T(0.55); return (np.sin(2 * np.pi * (48 * t + 26 * (1 - np.exp(-t * 28)) / 9)) * np.exp(-t * 9) + noise(0.55, 90, 1400) * np.exp(-t * 34) * 0.8) * g
def click(): t = T(0.05); return noise(0.05, 1400, 7000) * np.exp(-t * 190) + 0.5 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 160)
def key(): t = T(0.07); return noise(0.07, 900, 5200) * np.exp(-t * (120 + rng.random() * 70)) + 0.35 * np.sin(2 * np.pi * (190 + 40 * rng.random()) * t) * np.exp(-t * 70)
def whoosh(d=0.42): t = T(d); return noise(d, 500, 3600) * np.sin(np.pi * t / d) ** 2.5
def paper(): d = 0.12 + rng.random() * 0.12; t = T(d); return noise(d, 1800, 8000) * np.exp(-t * 24) * (0.6 + 0.4 * np.sin(2 * np.pi * 60 * t))
def boing(d=1.1): t = T(d); return np.sin(2 * np.pi * (170 * t + 15 * np.sin(2 * np.pi * 13 * t) * np.exp(-t * 2.4) / 3)) * np.exp(-t * 3.4) + 0.3 * np.sin(2 * np.pi * 510 * t + 9 * np.sin(2 * np.pi * 13 * t)) * np.exp(-t * 5)
def bell(m=84, d=1.4): t = T(d); f = hz(m); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((1, 1, 4), (2.76, 0.5, 6), (5.4, 0.25, 10)))
def pop(m=70): t = T(0.09); return np.sin(2 * np.pi * (hz(m) * t + 90 * t * t * 9)) * np.exp(-t * 40)
def snore(d=1.5): t = T(d); return noise(d, 110, 520) * np.sin(np.pi * t / d) ** 2 * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 27 * t)) * 0.8)
put(fx, 1.36, click(), 0.5); put(fx, 1.62, thud(), 0.95); put(fx, 1.6, noise(0.5, 60, 700) * np.exp(-T(0.5) * 8), 0.3); put(fx, 2.9, whoosh(0.3), 0.12); put(fx, said("click", "click"), click(), 0.4)
for i in range(30): put(fx, cues["fixed"]["a"] + 0.7 + i * 0.022 + rng.random() * 0.02, paper(), 0.16, rng.random() * 1.4 - 0.7)
put(fx, STAMP, thud(), 1.0)
for i in range(26): put(fx, STAMP + 0.1 + i / 70, key(), 0.07)
for i in range(12): put(fx, said("name", "Twelve") + i * 0.075, pop(62 + i), 0.13, 0.4)
F = data["rolls"]["form"]; ev = {e["name"]: e["t"] for e in F["events"]}; urgent = said("tray", "Urgent means")
for f in F["frames"]:
    if ev["reason"] + 0.05 < f["t"] < ev["typed"]: put(fx, 17.2 + f["t"] - ev["reason"], key(), 0.26, rng.random() * 0.3 - 0.15)
for t in (15.32, 17.12, urgent, said("file", "File") + 0.25, 53.05, said("receipt", "Change") + 0.45, 129.95): put(fx, t, click(), 0.45)
put(fx, 27.05, bell(86, 0.8), 0.07); put(fx, 53.1, bell(81, 1.0), 0.06)
t = T(2.1); put(fx, said("tray", "moth") - 0.8, noise(2.1, 200, 900) * (0.5 + 0.5 * np.sin(2 * np.pi * 24 * t)) * np.sin(np.pi * t / 2.1) ** 1.5, 0.14, 0.5)
for t0 in (9.35, 14.75, 15.45, 37, 49.5, 52.3, 55.45, 64.75, 74.2, 78.95, 82.45, 84.75, 100.35, 105.75, 112.6, 117.5, 125, 130.55, 132.75, 135.35, 138.35, 141.95): put(fx, t0, whoosh(), 0.1)
put(fx, 65.62, thud(0.7), 0.7, 0.3); put(fx, HIT, thud(), 1.0, 0.3); put(fx, HIT + 0.03, bell(79, 0.7), 0.05, 0.3); put(fx, JAM, thud(0.8), 0.9, 0.3); put(fx, JAM + 0.02, noise(0.3, 700, 5000) * np.exp(-T(0.3) * 16), 0.35, 0.3); put(fx, JAM + 0.06, boing(), 0.34, 0.4)
for i in range(4): put(fx, 84.98 + 0.35 + i * 0.32, thud(0.4), 0.45, 0.6 * (-1) ** (i + 1))
for i, w in enumerate(("watts", "seal", "paper", "counter")): put(fx, cues[w]["a"] - 0.08, pop(66 + i * 2), 0.14, 0.5 * (-1) ** (i + 1))
put(fx, 83.35, thud(), 1.0); put(fx, 83.42, bell(86, 1.6), 0.13)
put(fx, OFF, click(), 0.75); t = T(1.1); put(fx, OFF + 0.03, np.sin(2 * np.pi * (300 * t - 118 * t * t)) * np.exp(-t * 3.2), 0.13)
for i in range(3): put(fx, OFF + 0.55 + i * 3.7 if i == 0 else 200, snore(), 0.2, 0.4)
put(fx, 116.35, bell(88, 1.4), 0.08); put(fx, said("receipt", "Change") + 0.52, bassoon(46, 0.16), 0.3); put(fx, said("receipt", "Change") + 0.72, bassoon(41, 0.42), 0.32)
for i in range(18): put(fx, 130.62 + i * 0.072, block(500 + 180 * (i % 2)), 0.1, -0.5 + i * 0.05)
put(fx, WIN + 0.03, thud(0.6), 0.6, 0.3); put(fx, WIN + 0.05, bell(84, 1.0), 0.1, 0.3); put(fx, 137.3, thud(0.35), 0.5); put(fx, said("lost", "refused"), thud(0.8), 0.85); put(fx, END, thud(), 1.0); put(fx, 146.7, click(), 0.5); put(fx, 147.72, pop(76), 0.16, -0.1); put(fx, 147.76, pop(79), 0.16, 0.1)
# ---- voices, each brought to the same loudness
for l in script["lines"]:
    x = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(l.get("skip", 0)), "-i", f"{media}voice/{l['id']}.mp3", "-af", "highpass=f=75", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float)
    w = np.sqrt(np.convolve(x**2, np.ones(4800) / 4800, "same")); loud = np.sqrt((x[w > w.max() * 0.25] ** 2).mean()); g = {"P": 0.105, "Q": 0.125}.get(l["who"], 0.12) * (0.8 if l["id"] == "off" else 1) / loud
    x = fade(np.tanh(x * g * 1.6) / 1.6, 0.004, 0.03); put(talk, l["at"] + l.get("skip", 0), x, 1.0, {"W": -0.35, "S": 0.35, "I": -0.35, "C": 0.35, "R": 0.2}.get(l["who"], 0))
room = noise(0.9, 200, 5000) * np.exp(-T(0.9) * 7.5); room /= np.sqrt((room**2).sum()); n = 1 << int(np.ceil(np.log2(N + len(room)))); wet = lambda x: np.stack([np.fft.irfft(np.fft.rfft(x[:, c], n) * np.fft.rfft(np.roll(room, 37 * c), n), n)[:N] for c in (0, 1)], 1)
env = np.abs(talk).max(1); hop = 480; e = env[: N // hop * hop].reshape(-1, hop).max(1) > 0.02; duck = np.ones(len(e)); k = 1.0
hold = np.convolve(e, np.ones(45), "full")[22 : 22 + len(e)] > 0  # opens slightly early, closes slightly late
for i, h in enumerate(hold): k += ((0.27 if h else 1.0) - k) * (0.16 if h else 0.05); duck[i] = k
duck = np.interp(np.arange(N), np.arange(len(duck)) * hop, duck)[:, None]
stops = np.ones(N)  # hard stops, where the joke needs silence
for a, b in ((1.6, 2.9), (49.48, 53.0), (JAM, 74.25), (HOLD, cues["sleepnow"]["a"] - 0.1), (OFF, 110.3), (146.7, 147.7)): i, j, r = int(a * SR), int(b * SR), int(0.05 * SR); stops[i:j] = 0; stops[i - r : i] = np.minimum(stops[i - r : i], np.linspace(1, 0, r))
m = (music + 0.22 * wet(music)) * stops[:, None] * duck * 2.1; out = m + (fx + 0.12 * wet(fx)) * (0.55 + 0.45 * duck) * 0.62 + (talk + 0.05 * wet(talk)) * 1.9; out = np.tanh(out * 0.9) / 0.9
rms = lambda x, sel: 20 * np.log10(np.sqrt((x[sel] ** 2).mean()) + 1e-9); sp = np.interp(np.arange(N), np.arange(len(e)) * hop, e) > 0.5
print(f"while someone speaks: voice {rms(talk * 1.9, sp):.1f} dB, music {rms(m, sp):.1f} dB; music alone {rms(m, ~sp):.1f} dB; peak {np.abs(out).max():.2f}")
import wave
with wave.open(media + "mix-raw.wav", "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
j = subprocess.run(["ffmpeg", "-hide_banner", "-i", media + "mix-raw.wav", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr; q = json.loads(j[j.rindex("{") :])
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", media + "mix-raw.wav", "-af", f"loudnorm=I=-15:TP=-1.5:LRA=11:measured_I={q['input_i']}:measured_TP={q['input_tp']}:measured_LRA={q['input_lra']}:measured_thresh={q['input_thresh']}:offset={q['target_offset']}:linear=true", "-ar", str(SR), media + "mix.wav"], check=True); print("measured", q["input_i"], "LUFS before, aimed at -15")
