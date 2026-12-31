"""Arma los gritos de los luchadores con grabaciones humanas CC0 (Warfork, en https://github.com/Robj1925/free-sfx-library).
Uso: python3 herramientas/gritos.py RUTA_A/warfork-cc0/sounds/players CARPETA_SALIDA, y después sonidos.py CARPETA_SALIDA --tal-cual (necesita librosa y soundfile)"""
import librosa, numpy as np, soundfile as sf, os, sys
W = sys.argv[1] + '/'; O = sys.argv[2]; os.makedirs(O, exist_ok=True); SR = 44100
M,F,P='male','female','padpork'
def g(who,name,rate=1.0,stretch=1.0):
    y,_=librosa.load(f'{W}{who}/{name}.ogg',sr=SR)
    y=librosa.resample(y,orig_sr=int(SR*rate),target_sr=SR)          # más lento = cuerpo más grande
    if stretch!=1: y=librosa.effects.time_stretch(y,rate=1/stretch)
    on=np.where(np.abs(y)>np.abs(y).max()*.02)[0]; return y[on[0]:on[-1]]
def out(n,y,power=False):
    y=y/np.abs(y).max()
    if power: # sube y aguanta, con un cuerpo grave debajo
        k=len(y); y=y*np.clip(np.linspace(.35,1.6,k),0,1); low=librosa.effects.pitch_shift(y,sr=SR,n_steps=-7); y=y+.45*low[:k]; y=np.tanh(1.6*y/np.abs(y).max())
    tail=int(.35*SR); w=np.zeros(len(y)+tail); w[:len(y)]=y
    for s,a in ((.047,.14),(.083,.11),(.131,.08),(.197,.06),(.29,.035)): i=int(s*SR); w[i:i+len(y)]+=y*a
    w[-3000:]*=np.linspace(1,0,3000); sf.write(f'{O}/{n}.wav',(w/np.abs(w).max()*.9).astype(np.float32),SR)
SETS={
 'heroe':(M,1.03,['jump_1','wj_2','dash_1','jump_2'],['wj_1','dash_2'],['pain25','pain50','pain75'],'death','falldeath'),
 'villano':(M,.86,['wj_2','jump_2','dash_1'],['dash_2','pain100'],['pain75','pain25','fall_2'],'death','falldeath'),
 'bruto':(M,.74,['dash_1','jump_1','wj_2'],['pain100','dash_2'],['pain50','pain75','fall_1'],'death','falldeath'),
 'heroina':(F,1.05,['jump_2','wj_1','wj_2','jump_1'],['dash_1','dash_2'],['pain25','pain50','pain75'],'death','falldeath'),
 'guerrera':(F,.88,['dash_1','jump_1','wj_2'],['dash_2','pain100'],['pain50','pain75','fall_1'],'death','falldeath')}
for v,(w,r,a,f,d,k,p) in SETS.items():
    for i,n in enumerate(a): out(f'{v}_ataque_{i+1}',g(w,n,r))
    for i,n in enumerate(f): out(f'{v}_fuerte_{i+1}',g(w,n,r*.97,1.25))
    for i,n in enumerate(d): out(f'{v}_dolor_{i+1}',g(w,n,r))
    out(f'{v}_derrota',g(w,k,r)); out(f'{v}_poder',g(w,p,r*(.8 if w==F else 1.08)),True)
