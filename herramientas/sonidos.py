"""Prepara los sonidos para el juego: brillo donde falta, bucles sin costura, volumen parejo y lista.json.
Uso: python3 herramientas/sonidos.py CARPETA_CON_LOS_WAV [--tal-cual]     (necesita numpy y ffmpeg)"""
import json, os, re, subprocess, sys
import numpy as np
SR = 44100; SRC = sys.argv[1]; TAL_CUAL = '--tal-cual' in sys.argv;  OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sounds')
rng = np.random.default_rng(7)

def read(p, ch):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 's16le', '-ac', str(ch), '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(b, np.int16).reshape(-1, ch).astype(float) / 32768
def band(x, lo, hi):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6) / np.sqrt(1 + (f / hi) ** 6)
    return np.fft.irfft(F * g[:, None], len(x), axis=0)
def shelf(x, at, db):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); k = f * f / (f * f + at * at)
    return np.fft.irfft(F * (1 + (10 ** (db / 20) - 1) * k)[:, None], len(x), axis=0)
def burst(n, at, decay, lo, hi, amp, attack=0.0008):
    t = np.arange(n) / SR - at; env = np.where(t < 0, 0, np.exp(-np.maximum(t, 0) / decay) * np.minimum(1, np.maximum(t, 0) / attack))
    x = band(rng.standard_normal((n, 2)) * 0.6 + rng.standard_normal((n, 1)), lo, hi); return amp * x / np.abs(x).max() * env[:, None]
def whoosh(n, peak, width, lo, hi, amp):
    t = np.arange(n) / SR; return amp * (lambda x: x / np.abs(x).max())(band(rng.standard_normal((n, 2)), lo, hi)) * np.exp(-((t - peak) / width) ** 2)[:, None]
def metal(n, base, decay, amp):
    t = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * base * r * t + rng.random() * 6) * np.exp(-t / (decay / (1 + i * .5))) / (1 + i * .5) for i, r in enumerate((1, 1.51, 2.32, 3.17, 4.08)))
    return (amp * x / np.abs(x).max() * np.minimum(1, t / .001))[:, None]
def loop(x, secs, keep):
    """Granos solapados que dan la vuelta: el final calza con el principio."""
    a = x[int(keep[0] * SR):int(keep[1] * SR)]; w = int(.25 * SR); p = np.convolve((a ** 2).mean(1), np.ones(w) / w, 'same') ** .5
    a = a / np.maximum(p, p.max() * .02)[:, None]; n = int(secs * SR); g = int(.9 * SR); out = np.zeros((n, 2)); win = np.sin(np.pi * np.arange(g) / g)[:, None]
    for i in range(round(n / (g / 4))):
        s = rng.integers(0, len(a) - g); out[(np.arange(g) + i * g // 4) % n] += a[s:s + g] * win
    return out

def polish(name, x):
    n = len(x); b = re.sub(r'_\d+$', '', name)
    if b == 'golpe': x = shelf(x, 1200, 8) + burst(n, 0, .006, 2500, 12000, .5) + burst(n, .002, .03, 700, 3200, .55)
    elif b == 'golpe_fuerte': x = shelf(x, 1200, 8) + burst(n, 0, .009, 2200, 11000, .6) + burst(n, .003, .06, 500, 2600, .6)
    elif b == 'patada': x = shelf(x, 1200, 6) + whoosh(n, .06, .03, 900, 5000, .3) + burst(n, .082, .02, 900, 6000, .55)
    elif b == 'corte_pesado': x = shelf(x, 900, 10) + whoosh(n, .09, .05, 700, 6000, .5) + metal(n, 1250, .3, .1)
    elif b == 'bloqueo': x = shelf(x, 1000, 8) + burst(n, 0, .008, 2500, 12000, .5) + metal(n, 1680, .22, .22)
    elif b == 'ko': x = shelf(x, 1000, 10) + burst(n, 0, .02, 1500, 10000, .6) + burst(n, .1, .12, 400, 3000, .35)
    elif b == 'cuenta': x = shelf(x, 700, 10) + burst(n, 0, .012, 1500, 7000, .35)
    elif b == 'inicio': x = shelf(x, 700, 9) + metal(n, 523, 1.1, .16) + burst(n, 0, .02, 2000, 9000, .25)
    elif b in ('sombra', 'dominio', 'trueno', 'ring_out', 'proyectil', 'aterrizaje', 'pisada', 'tierra', 'muro', 'derrumbe'): x = shelf(x, 900, 8)
    elif b == 'aura_loop': x = loop(shelf(x, 1500, 6), 5, (.3, 2.8))
    elif b == 'publico_loop': x = loop(x, 9, (.2, 4.2))
    return x

def loudness(x):
    """Lo fuerte que se oye el tramo más intenso (ponderación A, ventana de 80 ms)."""
    m = x.mean(1); F = np.fft.rfft(m); f = np.maximum(np.fft.rfftfreq(len(m), 1 / SR), 1); f2 = f * f
    A = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)) * 1.26
    y = np.fft.irfft(F * A, len(m)) ** 2; w = min(len(y), int(.08 * SR)); return 10 * np.log10(np.convolve(y, np.ones(w) / w, 'valid').max() + 1e-9)

# Qué tan fuerte debe oírse cada familia; lo que se repite mucho, más bajo
GOAL = {'arrastre_loop': -19, 'aire_romo': -24, 'aire_vara': -25, 'golpe_romo': -13, 'golpe_vara': -16, 'golpe_guante': -15, 'estocada': -15, 'garra': -15, 'latigo': -16, 'flecha': -20, 'flecha_pega': -17, 'bala': -17, 'bala_pega': -18, 'bloqueo_metal': -17, 'escudo': -18, 'parada': -15, 'choque_cuerpo': -13, 'choque_poderes': -11, 'cuerpo_choca': -16, 'forcejeo_cuerpo': -23, 'rayo_loop': -19, 'choque_loop': -17, 'meteoro_cae': -19, 'transformacion_carga': -17, 'portal': -19, 'polvo': -21, 'chispas': -23, 'paso_arena': -30, 'paso_pasto': -31, 'paso_nieve': -30, 'paso_metal': -30, 'paso_madera': -30, 'sello': -23, 'invocacion': -15, 'tiempo_para': -14, 'tiempo_sigue': -12, 'eco': -18, 'implosion': -12, 'paso_veloz': -22, 'filo_sale': -20, 'columna': -13, 'broca': -18, 'golpe': -17, 'golpe_fuerte': -13, 'critico': -11, 'patada': -16, 'aire': -27, 'espada_limpia': -23, 'espada_grave': -21, 'espada_tajo': -15, 'espada_rapida': -15, 'espada_acero': -13, 'choque': -14, 'bloqueo': -18, 'forcejeo': -22, 'desarme': -16, 'desenvaine': -20, 'disparo': -18, 'esquiva': -24, 'salto': -25, 'aterrizaje': -21, 'paso': -30, 'pisada': -17, 'teletransporte': -20, 'carga_rayo': -18, 'proyectil': -19, 'menu_mover': -32, 'menu_aceptar': -25, 'menu_volver': -26, 'publico': -21, 'publico_loop': -26, 'uuh': -22, 'palmas': -23, 'aura_loop': -26, 'curacion': -20, 'victoria': -14, 'cuenta': -15, 'inicio': -13, 'explosion': -12, 'remate': -10, 'ko': -11, 'rayo': -13, 'choque_rayos': -13, 'transformacion': -12, 'dominio': -12, 'trueno': -15, 'derrumbe': -15, 'ring_out': -14, 'narrador': -13}
# Se suma a lo que ya hay: solo reemplaza los sonidos que vienen en la carpeta nueva
LIST = os.path.join(OUT, 'lista.json'); lista = json.load(open(LIST)) if os.path.exists(LIST) else {}; nuevos = set()
for root, _, files in os.walk(SRC):
    for f in sorted(files):
        name, ext = os.path.splitext(f)
        if ext not in ('.wav', '.mp3'): continue
        song = name.startswith('musica_'); voice = bool(re.match(r'(narrador|heroe|bruto|heroina|guerrera|villano|criatura)_', name)); base = name if (song or name.startswith('narrador')) and not re.search(r'_\d+$', name) else re.sub(r'_\d+$', '', name)
        x = read(os.path.join(root, f), 1 if voice else 2)
        if not voice and not song and not TAL_CUAL: x = polish(name, x)
        # Corta silencio al inicio y al final
        amp = np.abs(x).max(1); on = np.where(amp > amp.max() * .004)[0]
        if not base.endswith('_loop') and not (song and name != 'musica_victoria'): x = x[max(0, on[0] - 44):on[-1] + 400]; k = min(400, len(x)); x[-k:] *= np.linspace(1, 0, k)[:, None]
        x = x - x.mean(0)
        x *= .89 / np.abs(x).max(); loud = loudness(x)
        goal = -11 if song else (-13 if name.startswith('narrador') else -16) if voice else GOAL.get(base, -22 if base.endswith('_sale') else -15 if base.endswith('_pega') else -17)
        vol = round(float(10 ** ((goal - loud) / 20)), 3)
        if vol > 1: x = np.tanh(x * min(vol, 2.5) * 1.05) ; x *= .89 / np.abs(x).max(); vol = round(min(1, float(10 ** ((goal - loudness(x)) / 20))), 3)
        short = len(x) < .8 * SR or base.endswith('_loop'); out = name + ('.wav' if short else '.mp3')
        cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-'] + (['-c:a', 'pcm_s16le'] if short else ['-b:a', '96k' if voice else '160k']) + [os.path.join(OUT, out)]
        subprocess.run(cmd, input=x.astype(np.float32).tobytes(), check=True)
        if base not in nuevos:
            nuevos.add(base)
            for viejo, _v in lista.pop(base, []):
                if viejo != out and os.path.exists(os.path.join(OUT, viejo)): os.remove(os.path.join(OUT, viejo))
        lista.setdefault(base, []).append([out, vol]); print(f'{name:28}{len(x) / SR:5.2f}s  se oía {loud:6.1f}  meta {goal}  volumen {vol}')
json.dump(lista, open(LIST, 'w'), indent=1, ensure_ascii=False)
