"""Compone y graba la música del juego por código (original, sin muestras). Uso: python3 herramientas/musica.py   (numpy y ffmpeg)
Si pones tus propios musica_*.mp3 y corres herramientas/sonidos.py sobre ellos, reemplazan a estos."""
import json, os, subprocess
import numpy as np
SR = 44100; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sounds'); rng = np.random.default_rng(11)

def lp(x, fc, res=0.0):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / np.sqrt(1 + (f / fc) ** 6) + res * np.exp(-((f - fc) / (fc * .18)) ** 2); return np.fft.irfft(F * g, len(x))
def hp(x, fc): return x - lp(x, fc)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def env(n, a, d, s, r, hold):
    t = np.arange(n) / SR; e = np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / d)); return e * np.where(t > hold, np.exp(-(t - hold) / r), 1)
def saw(f, n, ph=0.0, vib=0.0):
    t = np.arange(n) / SR; p = f * t + vib * np.sin(2 * np.pi * 5.4 * t) * np.minimum(1, t * 3) + ph; k = np.arange(1, max(2, min(28, int(9000 / f))) + 1); return sum(np.sin(2 * np.pi * i * p) / i for i in k) * .6
def strings(m, d, bright=2600):
    n = int((d + .5) * SR); x = sum(saw(hz(m) * (1 + c), n, rng.random(), .0016 * hz(m) / 100) for c in (-.004, 0, .0045)); return lp(x, bright) * env(n, .09, 2, .85, .16, d) * .22
def brass(m, d):
    n = int((d + .25) * SR); t = np.arange(n) / SR; x = saw(hz(m), n) + saw(hz(m) * 1.003, n, .3); b = np.minimum(1, t / .05) * np.exp(-t * 1.2); return (lp(x, 900) * (1 - b) + lp(x, 3600) * b) * env(n, .025, .5, .7, .07, d) * .3
def bass(m, d, dirt=2.2):
    n = int((d + .06) * SR); x = saw(hz(m), n) + .8 * np.sin(2 * np.pi * hz(m) * np.arange(n) / SR); return np.tanh(lp(x, 520, .3) * dirt) * env(n, .004, .25, .6, .03, d) * .34
def guitar(ms, d):
    n = int((d + .12) * SR); x = sum(saw(hz(m) * (1 + c), n, rng.random()) for m in ms for c in (-.002, .002)); x = np.tanh(hp(x, 110) * 5); x = lp(x, 3300, .4) - .35 * lp(x, 240); return x * env(n, .003, .6, .75, .05, d) * .17
def lead(m, d):
    n = int((d + .3) * SR); x = np.tanh((saw(hz(m), n, 0, .003 * hz(m) / 100 * 6) + .6 * saw(hz(m) * 1.005, n, .4)) * 1.7); return lp(x, 3900) * env(n, .012, .8, .75, .13, d) * .2
def choir(m, d):
    n = int((d + .9) * SR); x = sum(saw(hz(m) * (1 + c), n, rng.random(), .003) for c in (-.006, .001, .007)); F = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1 / SR); g = sum(a * np.exp(-((f - c) / w) ** 2) for c, w, a in ((620, 130, 1), (1080, 170, .55), (2650, 300, .2))); return np.fft.irfft(F * g, n) * env(n, .35, 3, .9, .4, d) * .5
def pluck(m, d):
    n = int(.6 * SR); t = np.arange(n) / SR; return sum(np.sin(2 * np.pi * hz(m) * k * t) * np.exp(-t * (5 + 3 * k)) / k for k in (1, 2, 3, 4)) * .26
def taiko(v=1, f=68):
    n = int(.9 * SR); t = np.arange(n) / SR; p = f * t + 34 * (1 - np.exp(-t * 26)) / 26 * 2; return (np.sin(2 * np.pi * p) * np.exp(-t * 6) + .5 * lp(rng.standard_normal(n), 700) * np.exp(-t * 38) * 3 + .22 * hp(rng.standard_normal(n), 2500) * np.exp(-t * 130)) * v * .85
def kick():
    n = int(.3 * SR); t = np.arange(n) / SR; return np.tanh((np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 55)) / 5)) * np.exp(-t * 13) + .3 * hp(rng.standard_normal(n), 3000) * np.exp(-t * 260)) * 1.6) * .75
def snare():
    n = int(.35 * SR); t = np.arange(n) / SR; return (np.sin(2 * np.pi * 188 * t) * np.exp(-t * 24) * .6 + hp(rng.standard_normal(n), 1300) * np.exp(-t * 17) * .5) * .62
def hat(o=0):
    n = int((.22 if o else .05) * SR); t = np.arange(n) / SR; return hp(rng.standard_normal(n), 7500) * np.exp(-t * (15 if o else 85)) * .2
def crash():
    n = int(2.4 * SR); t = np.arange(n) / SR; return hp(rng.standard_normal(n), 4200) * np.exp(-t * 1.9) * .24
def riser(d):
    n = int(d * SR); t = np.arange(n) / SR; w = rng.standard_normal(n); return (lp(w, 900) * (1 - t / d) + hp(w, 2200) * (t / d)) * (t / d) ** 2.2 * .28

class Song:
    def __init__(s, bpm, bars, tail=0.0): s.b = 60 / bpm; s.n = int(round(bars * 4 * s.b * SR)); s.loop = tail == 0; s.x = np.zeros((s.n + int(tail * SR), 2)); s.dry = {}
    def put(s, beat, w, vol=1.0, pan=0.0):
        i = int(round(beat * s.b * SR)); N = len(s.x); idx = np.arange(i, i + len(w)); st = np.stack([w * np.sqrt((1 - pan) / 2), w * np.sqrt((1 + pan) / 2)], 1) * vol * 1.4
        if s.loop: np.add.at(s.x, idx % N, st)  # la cola vuelve al principio: el bucle no se nota
        else: k = idx < N; s.x[idx[k]] += st[k]
    def save(s, name, wet=.2, goal=-19):
        n = int(1.9 * SR); t = np.arange(n) / SR; ir = rng.standard_normal((n, 2)) * np.exp(-t * 3.6)[:, None]; ir = np.stack([lp(hp(ir[:, c], 220), 5200) for c in (0, 1)], 1); N = len(s.x)
        size = N if s.loop else N + n; rev = np.fft.irfft(np.fft.rfft(s.x, size, axis=0) * np.fft.rfft(ir, size, axis=0), size, axis=0)[:N]; rev *= np.sqrt((s.x ** 2).mean() / (rev ** 2).mean()); y = s.x + rev * wet
        if not s.loop: k = int(1.4 * SR); y[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5
        e = np.sqrt(np.convolve(np.r_[(y ** 2).mean(1)[-4410:], (y ** 2).mean(1), (y ** 2).mean(1)[:4410]], np.ones(8821) / 8821, 'same')[4410:-4410]); th = np.percentile(e, 60); y *= (np.minimum(1, (th / np.maximum(e, 1e-6)) ** .45))[:, None]
        y = np.tanh(y / np.abs(y).max() * 1.15); y *= .84 / np.abs(y).max()
        rms = 20 * np.log10(np.sqrt((y ** 2).mean())); vol = round(float(min(1, 10 ** ((goal - rms) / 20))), 3)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', os.path.join(OUT, name + '.mp3')], input=y.astype(np.float32).tobytes(), check=True)
        L = os.path.join(OUT, 'lista.json'); d = json.load(open(L)); d[name] = [[name + '.mp3', vol]]; json.dump(d, open(L, 'w'), indent=1, ensure_ascii=False); print(f'{name:22}{len(y) / SR:6.1f}s rms {rms:.1f} volumen {vol}')

MIN = [0, 2, 3, 5, 7, 8, 10]  # menor natural
def deg(root, d): return root + 12 * (d // 7) + MIN[d % 7]
def chord(root, d): return [deg(root, d), deg(root, d + 2), deg(root, d + 4)]

def battle(name, bpm, root, prog, theme, feel, bars=32):
    s = Song(bpm, bars); n = len(prog)
    for bar in range(bars):
        B = bar * 4; d = prog[bar % n]; ch = chord(root, d); sec = bar // 8  # tema, desarrollo, respiro, clímax
        soft = sec == 2; full = sec == 3 or sec == 1
        if bar % 8 == 0: s.put(B, crash(), .9, .2)
        if bar % 8 == 7: s.put(B + 2, riser(2 * s.b), .7)
        # Batería
        if not soft:
            for q in feel['kick']: s.put(B + q, kick())
            for q in feel['snare']: s.put(B + q, snare(), 1, -.05)
            for q in np.arange(0, 4, feel['hat']): s.put(B + q, hat(q % 2 == 1.5), .8 if q % 1 else 1.0, .3)
        for q, v in (feel['taiko'] if not soft else [(0, 1), (1.5, .55), (3, .7), (3.5, .5)]): s.put(B + q, taiko(v, 62 + 8 * (q % 1 > 0)), .8, -.25 if q % 2 < 1 else .25)
        if bar % 8 == 7:
            for i in range(8): s.put(B + 2 + i * .25, taiko(.45 + i * .07, 80 - i * 2), .8, (i % 2) * .6 - .3)
        # Bajo y guitarra al galope
        low = deg(root, d) - 24 + (12 if deg(root, d) - 24 < 26 else 0)
        for q in feel['bass']: s.put(B + q, bass(low, .42 * s.b if feel['bass'][1] - feel['bass'][0] < .9 else .8 * s.b), 1 if q == int(q) else .8)
        if not soft:
            for q, L in feel['gtr']: s.put(B + q, guitar([low + 12, low + 19], L * s.b), .9, -.45); s.put(B + q + .006, guitar([low + 12, low + 19], L * s.b), .9, .45)
        # Cuerdas y coro
        for i, m in enumerate(ch): s.put(B, strings(m, 4 * s.b, 3000 if full else 1900), .8, (i - 1) * .5)
        if full or soft:
            for i, m in enumerate(ch): s.put(B, choir(m + (12 if i == 0 else 0), 4 * s.b), .75 if soft else .5, (1 - i) * .4)
        if soft:
            for i, q in enumerate(np.arange(0, 4, .5)): s.put(B + q, pluck(ch[[0, 1, 2, 1][i % 4]] + 12, .5), .8, np.sin(i) * .5)
        # Melodía: la misma idea, cada sección la dice con otra voz
        if sec != 2 or bar % 8 >= 4:
            q = 0
            for step, L in theme[bar % len(theme)]:
                if step is not None:
                    m = deg(root + 12, step)
                    if sec == 0: s.put(B + q, brass(m - 12, L * s.b * .92), .95)
                    elif sec == 1: s.put(B + q, lead(m, L * s.b * .95), .9, .1); s.put(B + q, brass(m - 12, L * s.b * .9), .5, -.2)
                    elif sec == 2: s.put(B + q, strings(m, L * s.b, 2400), 1.2)
                    else: s.put(B + q, lead(m, L * s.b * .95), .85, .15); s.put(B + q, lead(m - 5 if (step % 7) in (4, 0) else m - 12, L * s.b * .95), .45, -.3); s.put(B + q, brass(m - 12, L * s.b * .9), .7)
                q += L
    s.save(name, .16)

GALOP = dict(kick=[0, .75, 1.5, 2, 2.75, 3.5], snare=[1, 3], hat=.5, taiko=[(0, 1), (2, .8), (2.5, .5)], bass=[0, .5, .75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75], gtr=[(0, .45), (.5, .22), (.75, .22), (1, .45), (1.5, .22), (1.75, .22), (2, .45), (2.5, .22), (2.75, .22), (3, .9)])
MARCH = dict(kick=[0, 2.5], snare=[2], hat=.5, taiko=[(0, 1), (.75, .6), (1.5, .8), (2.5, .7), (3, .9), (3.5, .6)], bass=[0, .75, 1.5, 2, 2.75, 3.5], gtr=[(0, .7), (.75, .7), (1.5, .45), (2, .7), (2.75, .7), (3.5, .45)])
DRIVE = dict(kick=[0, 1, 2, 3], snare=[1, 3], hat=.25, taiko=[(0, .9), (3.5, .6)], bass=list(np.arange(0, 4, .5)), gtr=[(0, 1.4), (1.5, 1.4), (3, .9)])
RUSH = dict(kick=[0, .5, 1, 1.5, 2, 2.5, 3, 3.5], snare=[1, 3], hat=.5, taiko=[(0, 1), (.5, .5), (1.5, .8), (2, .9), (3, .8), (3.5, .7)], bass=list(np.arange(0, 4, .25)), gtr=[(0, .7), (.75, .7), (1.5, .45), (2, .7), (2.75, .7), (3.5, .45)])
T1 = [[(0, 1.5), (2, .5), (4, 2)], [(5, 1), (4, .5), (2, .5), (1, 2)], [(2, 1.5), (4, .5), (6, 1), (4, 1)], [(4, 3), (None, 1)], [(7, 1.5), (6, .5), (4, 2)], [(5, 1), (6, .5), (5, .5), (4, 2)], [(2, 1), (1, 1), (0, 1), (-1, 1)], [(0, 3), (None, 1)]]
T2 = [[(None, .5), (0, .5), (0, .5), (1, .5), (2, 2)], [(4, 1.5), (3, .5), (2, 2)], [(None, .5), (0, .5), (2, .5), (3, .5), (4, 2)], [(3, 1), (2, 1), (1, 2)], [(7, 2), (5, 1), (4, 1)], [(3, 1.5), (4, .5), (2, 2)], [(1, 1), (2, 1), (3, 1), (1, 1)], [(0, 4)]]
T3 = [[(4, .75), (4, .75), (5, .5), (4, 2)], [(2, .75), (2, .75), (4, .5), (1, 2)], [(4, .75), (4, .75), (7, .5), (6, 2)], [(5, 1), (4, 1), (2, 2)], [(4, .75), (5, .75), (7, .5), (8, 2)], [(7, .75), (6, .75), (4, .5), (5, 2)], [(4, 1), (2, 1), (1, 1), (2, 1)], [(0, 3), (None, 1)]]
T4 = [[(7, .5), (6, .5), (7, .5), (4, 1.5), (5, 1)], [(6, .5), (5, .5), (6, .5), (4, 1.5), (2, 1)], [(5, .5), (4, .5), (5, .5), (2, 1.5), (4, 1)], [(4, 2), (6, 2)], [(9, 1.5), (8, .5), (7, 2)], [(8, 1.5), (7, .5), (6, 2)], [(7, 1), (6, 1), (5, 1), (4, 1)], [(7, 3), (None, 1)]]
battle('musica_pelea_1', 160, 57, [0, 5, 2, 6, 0, 5, 3, 4], T1, GALOP)
battle('musica_pelea_2', 140, 52, [0, 0, 5, 6, 0, 3, 5, 4], T2, MARCH)
battle('musica_pelea_3', 150, 55, [0, 6, 5, 6, 0, 2, 3, 4], T3, DRIVE)
battle('musica_climax', 172, 59, [0, 6, 5, 4, 3, 2, 5, 4], T4, RUSH)

def calm(name, bpm, root, prog, theme, bars, pulse):
    s = Song(bpm, bars)
    for bar in range(bars):
        B = bar * 4; ch = chord(root, prog[bar % len(prog)]); late = bar >= bars // 2
        for i, m in enumerate(ch): s.put(B, strings(m, 4 * s.b, 1500), .8, (i - 1) * .5); s.put(B, choir(m, 4 * s.b), .45, (1 - i) * .5)
        s.put(B, bass(ch[0] - 24 if ch[0] - 24 > 27 else ch[0] - 12, 3.6 * s.b, 1.1), .6)
        for i in range(8): s.put(B + i * .5, pluck(ch[[0, 2, 1, 2, 0, 2, 1, 2][i]] + 12 + (12 if i % 4 == 3 else 0), .5), .65, np.sin(i * 1.3) * .6)
        for q, v in pulse if late or name.endswith('seleccion') else pulse[:1]: s.put(B + q, taiko(v, 58), .7, .2)
        if name.endswith('seleccion'):
            for q in np.arange(0, 4, .5): s.put(B + q, hat(), .6, .3)
        q = 0
        for step, L in theme[bar % len(theme)]:
            if step is not None and bar >= 4: s.put(B + q, (brass if late else strings)(deg(root + (0 if late else 12), step), L * s.b * .95), .8)
            q += L
    s.save(name, .32)
calm('musica_menu', 88, 57, [0, 5, 2, 6], T1, 16, [(0, .7), (2.5, .4), (3, .5)])
calm('musica_seleccion', 112, 52, [0, 3, 5, 4], T2, 16, [(0, .9), (1.5, .5), (2, .7), (3.5, .5)])

w = Song(120, 5, 2.5); r = 60; MAJ = lambda d: r + 12 * (d // 7) + [0, 2, 4, 5, 7, 9, 11][d % 7]
for b, ds, L in ((0, (0, 2, 4), .5), (.75, (0, 2, 4), .25), (1, (1, 3, 5), 1), (2, (2, 4, 7), 1), (3, (3, 5, 7), 1), (4, (4, 6, 8), 2), (6, (4, 7, 9), 2), (8, (7, 9, 11), 6)):
    for d in ds: w.put(b, brass(MAJ(d) - 12, L * w.b * .95), .9); w.put(b, strings(MAJ(d), L * w.b, 3400), .7)
    w.put(b, taiko(1 if L > .5 else .6), .9); w.put(b, bass(MAJ(ds[0]) - 24, L * w.b * .9, 1.4), .7)
for i in range(8): w.put(7 + i * .125, taiko(.3 + i * .08, 80), .7, (i % 2) * .5 - .25)
w.put(8, crash(), 1.2); [w.put(8, choir(MAJ(d), 5 * w.b), .8) for d in (7, 9, 11)]
w.save('musica_victoria', .3, -17)
