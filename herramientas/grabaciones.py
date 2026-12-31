"""Arma los sonidos de la pelea con grabaciones reales de dominio público (CC0): golpes, cuchillos, piedra, vidrio, agua, fuego.
Fuente: https://github.com/Robj1925/free-sfx-library (Kenney, rubberduck, Ben Burnes, Wyzowl, Warfork, Karoryfer y otros).
Uso: python3 herramientas/grabaciones.py CARPETA_SOUNDS_DE_LA_BIBLIOTECA CARPETA_SALIDA [nombres…]   y luego  python3 herramientas/sonidos.py CARPETA_SALIDA --tal-cual
Regla de la casa: nada de notas que quedan sonando (campanas) en golpes, armas ni choques."""
import functools, os, subprocess, sys, zlib
import numpy as np
SR = 44100; R = np.random.default_rng(1)
FILES = {}
def index(root):
    for d, _, fs in os.walk(root):
        for f in fs:
            if f.endswith(('.wav', '.ogg')): FILES.setdefault(os.path.splitext(f)[0], os.path.join(d, f)); FILES[os.path.basename(d) + '/' + os.path.splitext(f)[0]] = os.path.join(d, f)
@functools.lru_cache(None)
def read(name): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', FILES[name], '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
def filt(x, lo=0, hi=0):
    n = len(x) + 4000; F = np.fft.rfft(x, n, axis=0); f = np.fft.rfftfreq(n, 1 / SR); g = np.ones(len(f))
    if lo: g = g / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: g = g / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(F * g[:, None], n, axis=0)[:len(x)]
def power(x, w=.006): k = max(1, int(w * SR)); return np.convolve((x ** 2).mean(1), np.ones(k) / k, 'same')
def L(name, v=1.0, r=1.0, at=None, ini=0.0, dur=None, lo=0, hi=0, rev=False, on=False):
    """Una toma: volumen, velocidad (menos = más grave y grande), en qué segundo cae su golpe, desde dónde y cuánto se usa, filtros, al revés."""
    x = read(name)[int(ini * SR):]
    if rev: x = x[::-1]
    if r != 1: q = np.arange(0, len(x) - 1, r); x = np.stack([np.interp(q, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    if lo or hi: x = filt(x, lo, hi)
    p = power(x); top = p.max() + 1e-12; k = int(np.argmax(p > top * (.06 if on else .55))); x = x / np.sqrt(top) * .3 * v
    if dur: e = k + int(dur * SR); x = x[:e].copy(); m = min(len(x), int(dur * .6 * SR)); x[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * .5 + .5)[:, None]
    return x, k, at
def mix(*layers, at=.012, room=.1, tail=.22, drive=1.0, fin=None):
    """Junta las tomas haciendo calzar sus golpes en el mismo instante."""
    layers = [(x, k, at if a is None else a) for x, k, a in layers]; n = max(len(x) - k + int(a * SR) for x, k, a in layers) + int(.35 * SR); out = np.zeros((n, 2))
    for x, k, a in layers:
        s = int(a * SR) - k; x = x[max(0, -s):]; s = max(0, s); m = min(64, len(x)); x = x.copy(); x[:m] *= np.linspace(0, 1, m)[:, None]; out[s:s + len(x)] += x[:n - s]
    if room: t = np.arange(int(tail * 4 * SR)) / SR; ir = filt(np.random.default_rng(5).standard_normal((len(t), 2)), 250, 5000) * np.exp(-t / tail * 2.2)[:, None]; ir /= np.sqrt((ir ** 2).sum()); m = n + len(ir); out = np.concatenate([out, np.zeros((len(ir), 2))]) + room * np.fft.irfft(np.fft.rfft(out.mean(1)[:, None], m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0) * 1.4
    out = np.tanh(out * 1.3 * drive) / 1.3
    if fin: e = int(fin * SR); out = out[:e]; m = min(len(out), int(fin * .5 * SR)); out[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * .5 + .5)[:, None]
    return out
def loop(x, secs):
    """Vuelta sin costura."""
    n = int(secs * SR); f = int(.4 * SR); x = np.concatenate([x] * (1 + (n + f) // len(x)))[:n + f]; w = np.linspace(0, 1, f)[:, None]; y = x[:n].copy(); y[:f] = x[:f] * np.sqrt(w) + x[n:n + f] * np.sqrt(1 - w); return y
def V(*makers): return list(makers)
pm = lambda i: f'impactPunch_medium_00{i % 5}'
ph = lambda i: f'impactPunch_heavy_00{i % 5}'
MELON = ['Slap the Melon 1', 'Slap the Melon 2', 'Slap the Melon 3', 'Hammer Strike']
WET = ['slime_01', 'slime_07', 'slime_14', 'mud_09', 'slime_02']
CLANK = ['bfh1_metal_hit_01', 'sfx100v2_metal_hit_02', '100-CC0-wood-metal-SFX/metal_hit_02', 'hammer_03']
SCRAPE = ['80-CC0-RPG-SFX/metal_03', 'sfx100v2_metal_05', 'sfx100v2_metal_04', 'sfx100v2_metal_03']
CORTE = ['blade_01', 'blade_02', 'knifeSlice']
ROCK = ['bfh1_rock_breaking_01', 'bfh1_rock_falling_03', 'bfh1_breaking_01']

def bank():
    B = {}
    def n(name, count, make): B[name] = (count, make)
    # --- Cuerpo a cuerpo ---
    n('golpe', 6, lambda i: mix(L(pm(i), 1.1), L(['sfx100v2_hit_02', 'bfh1_hit_08', 'Slap the Melon 2'][i % 3], .65, 1 + .05 * (i % 2)), L('bfh1_hit_05', .4, .85), L('bfh1_hit_12', .3, .9 + .04 * i, dur=.1), drive=1.7, room=.08))
    n('golpe_fuerte', 4, lambda i: mix(L(ph(i), 1.2), L(MELON[i], .8, .85), L('bfh1_hit_12', .6, .8, dur=.18), L('bfh1_hit_01', .45, .85, dur=.18), L('impact-heavy-firm', .6), drive=2, room=.14))
    n('patada', 3, lambda i: mix(L(ph(i + 2), 1, 1.12), L(['sfx100v2_hit_01', 'Slap the Melon 1', 'bfh1_hit_08'][i], .75), L('bfh1_hit_03', .4, .9), drive=1.7, room=.1))
    n('critico', 3, lambda i: mix(L(ph(i), 1.1, .8), L('bfh1_breaking_02', .7, .85 + .06 * i), L('boom-hit-medium', .7), L('cannon_03', .35, dur=.35), drive=2, room=.2, tail=.3))
    n('golpe_guante', 4, lambda i: mix(L(ph(i), 1.1), L('impactPlate_light_00%d' % i, .5), L('100-CC0-wood-metal-SFX/metal_hit_01', .4, .9), drive=1.6))
    n('golpe_romo', 4, lambda i: mix(L('bfh1_hit_02', 1, .85 + .05 * i, dur=.35), L(ph(i), 1.1, .78), L(['wood_slam_04', 'wood_slam_01', 'wood_hit_08', 'wood_slam_03'][i], .7, .85), drive=2, room=.16))
    n('golpe_vara', 4, lambda i: mix(L(['wood_hit_01', 'wood_hit_04', 'wood_hit_08', 'wood_hit_06'][i], .85), L(pm(i), .9), drive=1.5))
    n('cuerpo_choca', 3, lambda i: mix(L('bfh1_hit_07', 1, .9 + .08 * i), L(ph(i), 1, .85), L('stones_0%d' % (i + 1), .22, at=.09), drive=1.6, room=.14))
    n('choque_cuerpo', 3, lambda i: mix(L(ph(i), 1.1), L(ph(i + 2), .9, .8, at=.03), L('boom-hit-medium', .7), L('whoosh-medium-hard', .4, 1.2, at=.05), drive=2, room=.22, tail=.3))
    n('parada', 2, lambda i: mix(L('Slap the Melon 3', .9, .95 + .1 * i), L(ph(i), 1), L('whoosh-fast-hard', .4, at=.09), drive=1.8, room=.16))
    n('bloqueo', 3, lambda i: mix(L(pm(i + 1), 1, .86), L('sfx100v2_hit_02', .5, .85), L('cloth4', .3, 1.3), drive=1.3, room=.08))
    # --- Aire ---
    n('aire', 4, lambda i: mix(L(f'Swish {i + 1}', 1, .92), at=.06, room=.04))
    n('aire_romo', 3, lambda i: mix(L('whoosh-medium-medium', 1, .8 + .07 * i), L('Whistle 6', .35, .8), at=.14, room=.05))
    n('aire_vara', 3, lambda i: mix(L(['Swish 5', 'Classic Swish 2', 'plastic-ruler-swoosh'][i], 1), L('whoosh-fast-medium', .35, 1.1), at=.09, room=.04))
    n('esquiva', 3, lambda i: mix(L('Classic Swish %d' % (i + 1), .7, .8), L(['cloth4', 'cloth2', 'fast-cloth-whoosh'][i], .8, 1.15), at=.07, room=.04))
    n('salto', 2, lambda i: mix(L('cloth%d' % (2 + 2 * i), .8, 1.1), L('Swish 2', .6, .7), at=.06, room=.04))
    n('aterrizaje', 2, lambda i: mix(L('impactSoft_heavy_00%d' % i, .9), L('footstep_concrete_00%d' % i, .7, .8), L('bfh1_hit_07', .4, 1.1), room=.08))
    n('paso_veloz', 4, lambda i: mix(L('whoosh-fast-hard', 1, 1.15 + .1 * i), L('sfx100v2_air_03', .35, 1.1), at=.08, room=.06))
    n('teletransporte', 1, lambda i: mix(L('reverse-whoosh-short-strong', 1, 1.25, at=.12), L('appear-poof', .8, at=.15), room=.14))
    # --- Hojas: aire cortado, carne, y metal que raspa. Ninguna canta ---
    n('espada_limpia', 5, lambda i: mix(L(CORTE[i % 3], .9, 1 - .05 * i, lo=900), L(f'Swish {i + 1}', .7), at=.08, room=.05))
    n('espada_grave', 4, lambda i: mix(L('whoosh-medium-hard', 1, .92 - .05 * i), L('blade_02', .4, .72, lo=700), at=.14, room=.06))
    n('espada_rapida', 5, lambda i: mix(L('knifeSlice2', .55, 1.05 + .05 * i, dur=.12), L(WET[i], .6, 1.1, dur=.12), L(pm(i), .75, 1.1), drive=1.5, room=.06))
    n('espada_tajo', 5, lambda i: mix(L('chop', .7, .95 + .04 * i), L(['Rip and Tear 1', 'paper-tear-8', 'Rip and Tear 2'][i % 3], .5, 1.1, dur=.16), L(WET[(i + 2) % 5], .65, .95, dur=.2), L(ph(i), .9), drive=1.6, room=.08))
    n('espada_acero', 4, lambda i: mix(L('chop', .7, .8), L(ph(i), 1.2, .9), L(['Rip and Tear 1', 'Rip and Tear 2'][i % 2], .6, .85, dur=.24), L(WET[i], .7, .8, dur=.25), L(SCRAPE[i], .28, .9, at=.05, dur=.14), drive=2, room=.14))
    n('estocada', 4, lambda i: mix(L('knifeSlice2', .45, 1.2, dur=.07), L(WET[i], .9, .92, at=.03), L(pm(i), .9), drive=1.5, room=.06))
    n('garra', 4, lambda i: mix(L('paper-tear-8', .6, .95 + .05 * i), L('Rip and Tear 1', .8, 1 + .06 * i, dur=.22), L('paper-rip', .5, 1.1, at=.05), L(pm(i), .8), drive=1.6, room=.07))
    n('choque', 4, lambda i: mix(L(CLANK[i], .8, .9, dur=.16), L(CLANK[(i + 1) % 4], .5, .72, at=.02, dur=.14), L(SCRAPE[i], .5, .95, at=.07, dur=.2), L('bfh1_metal_hit_04', .7, .85), L(pm(i), .6), drive=1.8, room=.14))
    n('bloqueo_metal', 3, lambda i: mix(L(['bfh1_metal_hit_02', 'bfh1_metal_hit_04', 'bfh1_metal_hit_06'][i], .9, .9), L(CLANK[i], .35, .85, dur=.1), L(pm(i), .9, .9), drive=1.6, room=.1))
    n('forcejeo', 3, lambda i: mix(L(['Unpleasant Scraping 1', 'Serrated Knife - Scrape 1', 'Big Knife - Scrape 6'][i], .8, .8, hi=7000, dur=.45), L('sfx100v2_metal_04', .4, .8, at=.1), room=.08, fin=.55))
    n('desenvaine', 1, lambda i: mix(L('Big Knife - Unsheath 2', .9, 1.1, at=.3, dur=.3, lo=500), L('drawKnife1', .8, .9, at=.18), L('80-CC0-RPG-SFX/metal_02', .35, at=.32), room=.1))
    n('desarme', 1, lambda i: mix(L('bfh1_metal_hit_04', .9), L('bfh1_metal_falling_01', .8, at=.35), room=.12))
    n('filo_sale', 4, lambda i: mix(L(['blade_02', 'sfx100v2_metal_03', 'blade_01', 'sfx100v2_metal_02'][i], 1, 1.15, lo=800), L('Slash', .6, 1.1), at=.05, room=.06))
    n('latigo', 3, lambda i: mix(L('light-rope-whoosh', .5, 1.4, at=.05), L('sfx100v2_hit_03', 1, 1.1 + .1 * i, at=.09), L('shot_02', .7, 1.3, at=.09, dur=.12), drive=1.7, room=.16))
    n('flecha', 3, lambda i: mix(L('wood_hit_09', .7, 1.2), L('plastic-ruler-swoosh', .9, 1.1 + .1 * i, at=.03), L('Swish 5', .7, 1.3, at=.09), room=.06))
    n('flecha_pega', 3, lambda i: mix(L('wood_hit_0%d' % (5 + i), .8, 1.1), L('Thunk 2', .7), L(pm(i), .6, 1.2), drive=1.3, room=.06))
    n('bala', 3, lambda i: mix(L('25-CC0-bang-sfx/shot_0%d' % (i + 1), 1.1), L('impact-heavy-hard', .7), drive=2, room=.2, tail=.3))
    n('bala_pega', 3, lambda i: mix(L('bfh1_hit_08', .9, 1.1), L(WET[i], .4, 1.2, dur=.1), L(pm(i), .7, 1.2), drive=1.5))
    # --- Defensa y energía ---
    n('escudo', 3, lambda i: mix(L('laser_strong_stop', .9, 1.35 + .1 * i, on=True), L('spell_02', .6, .9), L('impact-heavy-firm', .8), drive=1.4, room=.14))
    n('choque_poderes', 1, lambda i: mix(L('rocket_strong_explosion', 1, on=True), L('explosionCrunch_003', 1), L('electrobolt_strong', .7), L('cannon_03', .7), drive=2, room=.24, tail=.4))
    n('rayo', 2, lambda i: mix(L('laserLarge_00%d' % (2 + i), 1, .8), L('thrusterFire_002', .7, dur=.7, on=True), L('electrobolt_strong', .6, .9), L('impact-deep-hard', .6), drive=1.8, room=.14, fin=1.1))
    n('carga_rayo', 1, lambda i: mix(L('reverse-whoosh-medium-strong', 1, 1.15, at=.33, dur=.05), L('laser_strong_fire', .4, 1.4, rev=True, at=.3, dur=.06), room=.05, fin=.42))
    n('choque_rayos', 1, lambda i: mix(L('explosionCrunch_001', 1), L('electrobolt_strong', .9), L('rocket_strong_explosion', .7, 1.2, on=True), L('bfh1_hit_01', .5, .8), drive=2, room=.22, tail=.35, fin=1.6))
    n('rayo_loop', 1, lambda i: loop(mix(L('thrusterFire_004', 1, .9, at=1), L('thrusterFire_001', .6, 1.1, at=1), at=1, room=0, drive=1.4)[int(.3 * SR):], 3))
    n('choque_loop', 1, lambda i: loop(mix(L('thrusterFire_002', 1, 1.25, at=.8), L('thrusterFire_004', .7, 1.4, at=.8), L('digital-static', .25, .8, at=.6), at=1, room=0, drive=1.8)[int(.3 * SR):], 2.4))
    n('arrastre_loop', 1, lambda i: loop(mix(L('Rough Up the Melon', .9, .85, at=1.5), L('bfh1_falling_05', .6, .9, at=.4), L('sfx100v2_stones_03', .5, .85, at=1), L('bfh1_falling_05', .5, 1.05, at=1.7), L('stones_03', .5, .9, at=2.2), L('cloth1', .4, .8, at=1.3), at=1, room=.05)[int(.4 * SR):], 2.4))
    n('aura_loop', 1, lambda i: loop(mix(L('thrusterFire_003', .8, .8, at=1), L('fire_loop', .6, at=1), at=1, room=0)[int(.2 * SR):], 2.8))
    # --- Lo grande ---
    n('explosion', 3, lambda i: mix(L(['rocket_strong_explosion', 'explosionCrunch_004', 'explosionCrunch_001'][i], 1.1, on=True), L('cannon_04', .8, .85), L('cinematic-slam-big', .8), L('bfh1_falling_04', .3, .8, at=.25), drive=2, room=.2, tail=.4))
    n('trueno', 2, lambda i: mix(L('sfx100v2_thunder_01', 1.1, 1 + .12 * i, ini=.75), L('shot_01', .6, .7), L('cinematic-thunder-big', .7), drive=1.8, room=.15, fin=3))
    n('derrumbe', 2, lambda i: mix(L('bfh1_rock_breaking_01', .9, .8), L('bfh1_rock_falling_01', .9, .8, at=.25), L('bfh1_falling_04', .7, .8, at=.4), L('cinematic-slam-big', .9), L('bfh1_rock_falling_09', .4, .9 + .1 * i, at=.55), drive=1.8, room=.16))
    n('muro', 1, lambda i: mix(L('bass-rumble-short', .9, 1.4, at=.15), L('bfh1_rock_falling_03', .9, .85, at=.2), L('stones_02', .7, .75, at=.3), L('cinematic-slam-big', .6, at=.42), drive=1.6, room=.12))
    n('pisada', 2, lambda i: mix(L('cinematic-slam-big', 1, 1.1), L('bfh1_hit_02', .8, .8), L('stones_0%d' % (i + 1), .3, .8, at=.08), drive=1.5, fin=.9))
    n('meteoro_cae', 1, lambda i: mix(L('riser-1s-strong', .9, .95, at=1.03, dur=.03), L('rocket_fly_strong', .5, .8, at=.7), L('spell_fire_04', .35, .7, at=.8), room=.05, fin=1.12))
    n('transformacion_carga', 1, lambda i: mix(L('riser-1s-strong', 1, .85, at=1.2, dur=.05), L('bass-rumble-medium', .9, .9, at=.8), L('spell_fire_04', .4, .6, at=.7), room=.1, fin=1.35))
    n('transformacion', 1, lambda i: mix(L('explosionCrunch_003', 1), L('cinematic-slam-massive', 1, on=True), L('spell_fire_02', .7, .8, at=.08), L('appear-burst', .6, .8), drive=2, room=.24, tail=.45))
    n('dominio', 1, lambda i: mix(L('reverse-whoosh-long-strong', .9, 1.3, at=.54), L('cinematic-drum-massive', 1.1, at=.56), L('explosive-impact-whoosh', .7, at=.6), L('aggressive-braam', .5, .8, at=.75), drive=1.7, room=.24, tail=.5))
    n('remate', 1, lambda i: mix(L(ph(0), 1, .8), L('bfh1_breaking_02', .7, .8), L('cinematic-slam-massive', 1.2, on=True), L('cannon_01', .6, .8), drive=2.2, room=.26, tail=.5))
    n('ko', 1, lambda i: mix(L('cinematic-drum-massive', 1.2, on=True), L(ph(1), .9, .75), L('cannon_04', .5, .7), drive=1.9, room=.24, tail=.5))
    n('cuenta', 1, lambda i: mix(L('cinematic-drum-big', 1, 1.15), L('impactWood_heavy_000', .7), room=.14, fin=.9))
    n('inicio', 1, lambda i: mix(L('cinematic-drum-massive', 1.1, on=True), L('cinematic-slam-big', .8), L('faller-1s-strong', .4, .9, at=.05), drive=1.6, room=.24, tail=.5))
    n('ring_out', 1, lambda i: mix(L('whoosh-slow-hard', .9, at=.2), L('cinematic-slam-big', 1, at=.55), L('bfh1_falling_04', .5, at=.6), L('celebration-applause-big', .3, at=.9), room=.15))
    n('columna', 1, lambda i: mix(L('reverse-whoosh-short-strong', .7, 1.8, at=.15), L('cinematic-thunder-big', 1, 1.2, at=.17), L('laser_strong_fire', .6, .7, at=.25), L('spell_fire_03', .5, .8, at=.4), drive=1.8, room=.22, tail=.4, fin=2.2))
    n('implosion', 1, lambda i: mix(L('reverse-whoosh-medium-strong', 1.1, 1.5, at=.29, dur=.02), L('boom-drop-medium', 1.1, at=.31, on=True), L('explosionCrunch_000', .8, .8, at=.31), drive=1.9, room=.2, tail=.4, fin=2))
    n('invocacion', 1, lambda i: mix(L('Growl 1', .7, .8, at=.6, dur=.7), L('reverse-whoosh-medium-strong', .7, .8, at=.5), L('boom-hit-medium', 1, at=.52), L('spell_fire_05', .4, .8, at=.6), drive=1.5, room=.24, tail=.45, fin=2))
    n('portal', 1, lambda i: mix(L('whoosh-slow-hard', .8, .7, at=.45), L('laser_strong_fire', .6, .6, at=.4), L('space-swoosh', .6, .8, at=.5), room=.22, tail=.4))
    n('tiempo_para', 1, lambda i: mix(L('reverse-whoosh-medium-strong', .9, 1.1, at=.4, dur=.02), L('bfh1_glass_breaking_01', .6, .8, at=.42), L('boom-hit-strong', 1, at=.42), room=.2, tail=.4))
    n('tiempo_sigue', 1, lambda i: mix(L('digital-power-up', .3, 1.6, at=.05, dur=.2), *[L(pm(k), .5 + .1 * k, at=.12 + .05 * k) for k in range(4)], L('cinematic-slam-big', 1.1, at=.32), L('bfh1_breaking_01', .5, at=.32), drive=1.9, room=.2, tail=.4))
    n('eco', 1, lambda i: mix(*[L(ph(k), .9 * .6 ** k, .9 - .06 * k, at=.02 + .17 * k, hi=5000 - 1100 * k) for k in range(4)], room=.3, tail=.5))
    n('broca', 1, lambda i: mix(L('30-cc0-sfx-loops/saw', .5, 1.3, at=.5), L('Twirl 2', .7, 1.8, at=.45), L('riser-1s-strong', .7, 1.3, at=.6), room=.08, fin=1.1))
    n('sello', 5, lambda i: mix(L('impactPlank_medium_00%d' % i, .9, 1 + .06 * i), L('cloth%d' % (1 + i % 4), .3, 1.5), L('Swish 6', .3, 1.2), drive=1.2, room=.12))
    n('curacion', 1, lambda i: mix(L('spell_01', .8, .9, at=.12), L('appear-dissolve', .5, 1.1, at=.2), L('transform-fill', .35, 1.2, at=.4), room=.22, tail=.4))
    n('desgarro', 2, lambda i: mix(L('Rip and Tear %d' % (i + 1), 1, .8), L('wood_cracking_04', .7, .8, at=.04), L('slime_08', .8, .8, at=.08), L(ph(i), .9, .85), drive=1.8, room=.1))
    n('forcejeo_cuerpo', 3, lambda i: mix(L(['clothBelt2', 'cloth1', 'cloth3'][i], .9, .9), L('footstep_carpet_00%d' % (i % 2), .4, .8, at=.15), at=.15, room=.05, fin=.6))
    n('polvo', 2, lambda i: mix(L('impactSoft_heavy_00%d' % i, .8), L('sfx100v2_air_02', .5, .7, hi=3500, dur=.5), L('stones_04', .3, .8, at=.08), room=.1))
    n('chispas', 2, lambda i: mix(L('fw_02', .8, 1.1, dur=.6), L('digital-zap', .3, .9), room=.1, fin=.9))
    n('publico', 2, lambda i: mix(L('stadium-crowd-applause', 1, 1 - .07 * i, at=.4, dur=2.2), L('celebration-applause-big', .5, .85, at=.6, dur=2), room=.15, tail=.5))
    n('publico_loop', 1, lambda i: loop(mix(L('stadium-crowd-applause', 1, .85, at=.5, hi=3500), at=.5, room=.2, tail=.6)[int(.5 * SR):], 5))
    n('palmas', 1, lambda i: mix(L('crowd-clapping', 1, at=.5), room=.14))
    # --- Suelo ---
    for name, src, r in (('paso', 'footstep_concrete', 1), ('paso_pasto', 'footstep_grass', 1), ('paso_nieve', 'footstep_snow', 1), ('paso_madera', 'footstep_wood', 1)): n(name, 5, lambda i, s=src, r=r: mix(L(f'{s}_00{i}', 1, r * (.94 + .02 * i)), room=.05))
    n('paso_arena', 5, lambda i: mix(L(f'footstep_snow_00{i}', .6, 1.25, hi=5000), L(f'footstep_carpet_00{i % 2}', .8, .9), room=.04))
    n('paso_metal', 5, lambda i: mix(L(f'impactPlate_light_00{i}', .6, .85, dur=.1), L(f'footstep_concrete_00{i}', .8), room=.1))
    # --- Interfaz ---
    n('menu_mover', 1, lambda i: mix(L('mechanical-switch-light', 1), room=0)); n('menu_aceptar', 1, lambda i: mix(L('mechanical-latch-heavy', 1), L('impactWood_heavy_001', .7), room=.08)); n('menu_volver', 1, lambda i: mix(L('mechanical-switch-heavy', 1, .85), L('Classic Swish 1', .3), room=.05))
    # --- Elementos: la misma materia sale y pega ---
    def el(name, sale, pega, at=.22): n(name + '_sale', len(sale), lambda i: mix(*sale[i](), at=at, room=.08, fin=.75)); n(name + '_pega', len(pega), lambda i: mix(*pega[i](), drive=1.6, room=.14, tail=.28, fin=1.5))
    T = lambda f, *cases: [functools.partial(f, *(c if isinstance(c, tuple) else (c,))) for c in cases]
    el('fuego', T(lambda a, r: (L(a, 1, r), L('whoosh-medium-medium', .4, .9)), ('spell_fire_01', 1), ('spell_fire_04', 1.15)), T(lambda a, r, k: (L(a, 1.1, r), L(f'explosionCrunch_00{k}', .7), L('impact-heavy-firm', .7)), ('spell_fire_02', 1, 0), ('spell_fire_06', .95, 1), ('spell_fire_02', .85, 3)))
    el('plasma', T(lambda r: (L('bladegun_strong_fire', .8, r), L('laser_strong_fire', .6, 1.5)), 1, .88), T(lambda k, r: (L(f'laserLarge_00{k}', 1, r), L(f'bladegun_strong_hit_{1 + k % 3}', .5, .9, on=True), L('plasmagun_strong_explosion', .8)), (2, 1), (3, .9), (4, 1.05)))
    el('hielo', T(lambda k, r: (L(f'bfh1_glass_falling_0{k}', .6, r), L('stones_04', .5, 1.4), L('sfx100v2_air_03', .4, 1.2)), (2, 1.1), (4, 1)), T(lambda a, r: (L(a, 1, r), L('bfh1_rock_breaking_03', .8, 1.25), L('bfh1_hit_12', .5), L('impact-heavy-firm', .7)), ('bfh1_glass_breaking_01', .85), ('bfh1_glass_breaking_03', .8), ('bfh1_glass_breaking_01', .72)))
    el('cristal', T(lambda k: (L(f'bfh1_glass_falling_0{k}', 1, .9),), 1, 2), T(lambda a, b: (L(a, 1.1), L(b, .6, at=.07), L('impact-medium-hard', .6)), ('bfh1_glass_breaking_03', 'bfh1_glass_falling_02'), ('bfh1_glass_breaking_01', 'bfh1_glass_falling_04'), ('bfh1_glass_breaking_03', 'sfx100v2_glass_03')))
    el('rayo', T(lambda r: (L('digital-static', .7, r, dur=.12), L('digital-zap', .8, r), L('shot_02', .2, 1.4)), 1, 1.2), T(lambda r: (L('shot_02', .8, .9 * r), L('electrobolt_strong', 1, 1.2 * r), L('cinematic-thunder-big', .9, 1.3), L('digital-static', .3, at=.1, dur=.15)), 1, .9, 1.12), at=.15)
    el('agua', T(lambda k: (L(f'splash_{k}', 1, 1),), '06', '08'), T(lambda k, r: (L(f'splash_{k}', 1.1, r), L('splash_04', .5, .9), L('impact-heavy-soft', .8)), ('01', .9), ('05', .85), ('07', .92)))
    el('tinta', T(lambda k: (L(f'slime_{k}', 1, .8, hi=3500),), 10, 15), T(lambda a, r: (L(a, 1, r, hi=4000), L('mud_03', .7, .8), L('impact-heavy-soft', .9)), ('slime_04', .8), ('slime_08', .72), ('mud_04', .8)))
    el('sangre', T(lambda k: (L(f'slime_{k}', .9, 1), L('Slash', .5)), 12, 11), T(lambda a, k: (L(a, .8, 1.05, dur=.25), L(k, .9), L('slime_05', .5, at=.1), L(pm(1), .9)), ('Rip and Tear 1', 'slime_01'), ('Rip and Tear 2', 'slime_07'), ('paper-tear-8', 'mud_09')))
    el('veneno', T(lambda a: (L(a, .9), L('sfx100v2_air_03', .5, .9)), 'bubble_03', 'slime_06'), T(lambda a, r: (L(a, 1, r), L('sfx100v2_air_02', .55, 1.1, at=.08, dur=.7), L('30-cc0-sfx-loops/water_boiling', .5, 1.3, at=.2, dur=.7), L('impact-medium-soft', .8)), ('slime_05', 1), ('slime_02', .9), ('slime_10', 1.1)))
    el('viento', T(lambda a, r: (L(a, 1, r),), ('air-whoosh', .8), ('space-swoosh', 1.3)), T(lambda r: (L('whoosh-slow-hard', 1, r, at=.08), L('sfx100v2_air_02', .4, .8, at=.06, dur=.5), L('Thunk 1', .8, .8)), 1.3, 1.15, 1.45))
    el('arena', T(lambda a, r: (L(a, .9, r, hi=6500), L('whoosh-medium-soft', .4)), ('bfh1_falling_01', 1.2), ('sfx100v2_stones_03', 1)), T(lambda a, r: (L(a, 1, r, hi=6500), L('sfx100v2_stones_03', .6, .85, at=.05), L('bfh1_hit_07', .8)), ('bfh1_falling_01', 1), ('bfh1_falling_05', 1), ('bfh1_falling_01', .85)))
    el('tierra', T(lambda k, r: (L(f'stones_0{k}', .9, r), L('bass-rumble-short', .6, 1.6)), (2, .8), (1, .72)), T(lambda a, b: (L(a, .9, .75), L(b, .7, .8, at=.12), L('bfh1_hit_02', .9, .85), L('cinematic-slam-big', .6)), ('bfh1_rock_breaking_01', 'bfh1_rock_falling_01'), ('bfh1_breaking_01', 'bfh1_rock_falling_02'), ('bfh1_rock_breaking_01', 'stones_02')))
    el('hueso', T(lambda a, r: (L(a, 1, r, dur=.4),), ('bones_up', 1.1), ('bones_down', 1)), T(lambda a, k: (L(a, .9, .95), L(f'wood_cracking_0{k}', .8, .9), L('bones_down', .5, at=.12, dur=.4), L(pm(k), .9)), ('bfh1_wood_breaking_02', 2), ('bfh1_wood_breaking_01', 4), ('bfh1_wood_breaking_03', 1)))
    el('acero', T(lambda k: (L(f'80-CC0-RPG-SFX/metal_0{k}', .9), L('whoosh-fast-hard', .5)), 2, 3), T(lambda a, k: (L(a, .8, .8, dur=.2), L(f'impactPlate_heavy_00{k}', .6, dur=.14), L('bfh1_metal_hit_04', .8, .8), L('sfx100v2_metal_05', .35, .8, at=.1), L(ph(k), .8)), ('hammer_03', 1), ('100-CC0-wood-metal-SFX/metal_hit_02', 2), ('sfx100v2_metal_hit_02', 0)))
    el('naturaleza', T(lambda k: (L(f'wood_squeak_0{k}', .7, .7), L('footstep_grass_001', .7, .8), L('paper-3', .25, .8)), 1, 2), T(lambda a, k: (L(a, .9, .85), L('bfh1_wood_hit_03', .8), L(f'footstep_grass_00{k}', .6, .8, at=.08), L('bfh1_wood_falling_02', .5, at=.15), L('impact-heavy-firm', .6)), ('100-CC0-wood-metal-SFX/wood_breaking_01', 0), ('100-CC0-wood-metal-SFX/wood_breaking_02', 2), ('bfh1_wood_breaking_03', 3)))
    el('sombra', T(lambda r: (L('reverse-whoosh-medium-strong', .9, r, hi=2600), L('breath', .5, .55)), 1.1, .95), T(lambda k, r: (L('laser_strong_fire', .9, r, on=True), L(f'monster_0{k}', .5, .7, at=.1), L('boom-hit-strong', .9), L('spell_fire_05', .4, .65, hi=2500)), (1, .75), (3, .68), (5, .82)))
    el('luz', T(lambda r: (L('spell_02', .9, r), L('sfx100v2_air_03', .5, 1.3)), 1.1, 1), T(lambda r: (L('appear-burst', 1, r), L('spell_02', .7, r), L('explosionCrunch_002', .4, 1.3, lo=500), L('impact-heavy-firm', .7)), 1, 1.12, .9))
    el('arcano', T(lambda r: (L('spell_01', 1, r),), 1.1, .95), T(lambda r: (L('spell_01', 1, .8 * r), L('spell_02', .6, .8), L('appear-burst', .5, .8), L('boom-hit-medium', .8)), 1, .9, 1.1))
    el('psiquico', T(lambda r: (L('space-swoosh', .8, 1.5 * r, hi=3000), L('transform-shrink', .3, .8)), 1, .85), T(lambda r: (L('laser_strong_stop', .9, .95 * r, on=True), L('space-swoosh', .5, .9 * r, at=.15), L('boom-hit-soft', 1)), 1, .88, 1.12))
    el('gravedad', T(lambda r: (L('laser_strong_hum', .6, r, dur=.2), L('whoosh-slow-medium', .8, 1.1 * r, hi=1500)), 1, .85), T(lambda k: (L('cinematic-slam-massive', 1.1, .9, on=True), L('bfh1_hit_02', .9, .7), L(ROCK[k], .4, .65, at=.06), L('metal-skimmer-whoosh', .6, .7, at=.12)), 0, 1, 2))
    el('sonido', T(lambda r: (L('compressed-air-whoosh', .8, 1.3 * r), L('laser_strong_quad_hum', .5, 1.6 * r, dur=.12)), 1, .88), T(lambda r: tuple(L('deep-bass-thump', 1 * .65 ** k, 1.3 * r, at=.02 + .12 * k, dur=.2) for k in range(4)) + tuple(L('bfh1_hit_06', .8 * .55 ** k, r, at=.02 + .12 * k, dur=.12) for k in range(4)), 1, .9, 1.1))
    el('tiempo', T(lambda r: (L('mechanical-ratchet-light', .7, r), L('reverse-whoosh-short-soft', .7, 1.2)), 1, 1.15), T(lambda r: (L('mechanical-latch-heavy', .8, .8 * r), L('faller-1s-strong', .7, 1.2 * r), L('boom-hit-medium', .9), *[L('time-stopwatch', .35 - .07 * k, r, at=.18 + .14 * k, dur=.05) for k in range(4)]), 1, .9, 1.1))
    el('vacio', T(lambda r: (L('reverse-whoosh-short-strong', 1, r, dur=.02),), 1.15, 1), T(lambda r: (L('reverse-whoosh-short-strong', .9, 2 * r, at=.07, dur=.01), L('boom-drop-soft', 1.1, r, at=.08, on=True), L('explosionCrunch_002', .5, .7, at=.08), L('metal-skimmer-whoosh', .5, .8, at=.2)), 1, .9, 1.1), at=.26)
    el('espiritu', T(lambda t: (L('eerie_wind', .9, 1.6, ini=t, dur=.25), L('breath', .8, .75)), 8, 15), T(lambda t, r: (L('eerie_wind', .8, 1.4, ini=t, at=.1, dur=.6), L('breath', .8, .6, at=.05), L('whoosh-slow-medium', .6, r, at=.1), L('boom-hit-soft', .9)), (29, 1), (12, .9), (20, 1.1)))
    return B
if __name__ == '__main__':
    index(sys.argv[1]); out, only = sys.argv[2], sys.argv[3:]; os.makedirs(out, exist_ok=True)
    for name, (count, make) in bank().items():
        if only and name not in only: continue
        for i in range(count):
            try: x = make(i)
            except KeyError as e: print('FALTA', name, e); break
            x = x * .9 / np.abs(x).max(); x = x if name.endswith('_loop') else filt(x, 32)
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', os.path.join(out, f'{name}_{i + 1}.wav' if count > 1 else f'{name}.wav')], input=x.astype(np.float32).tobytes(), check=True)
    print('listos en', out)
