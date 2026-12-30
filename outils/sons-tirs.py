"""
Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : découper et renforcer les enregistrements libres (CC0) d’OpenGameArt pour le jeu. À lancer dans le dossier qui contient les archives ouvertes.
"""
import importlib; globals().update(vars(importlib.import_module('sons-attaques'))); from scipy.signal import butter,sosfilt
import glob
A="arch/Prepared SFX Library/"
def sortir(y,nom,r=32000):
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(R),"-ac","1","-i","-","-ar",str(r),"-c:a","flac","-sample_fmt","s16","-compression_level","12","-map_metadata","-1",f"out/{nom}.flac"],input=y.astype(np.float32).tobytes(),check=True)
def tir(f,t,duree,nom,grave=.35):
    x=lire(f); s=x[int((t-.02)*R):int((t+duree)*R)].copy(); k=np.argmax(np.abs(s)>.25*np.abs(s[:int(.06*R)]).max()); s=s[max(0,k-int(.003*R)):]
    s=sosfilt(butter(2,45,'high',fs=R,output='sos'),s); s=s+grave*sosfilt(butter(2,170,'low',fs=R,output='sos'),s)*1.6
    T=np.arange(len(s))/R; s*=1+4*np.clip((T-.02)/.2,0,1)      # fait ressortir la résonance, trop faible sur un haut-parleur de téléphone
    s/=np.abs(s).max(); s=np.tanh(s*2.1)/np.tanh(2.1)*.92; n=len(s); q=int(.45*n); s[-q:]*=np.linspace(1,0,q)**2; s[:40]*=np.linspace(0,1,40); sortir(s,nom); return s
L=[("9mm1",A+"Walther PPQ/X_39P.wav",1.41,1.0),("9mm2",A+"Walther PPQ/X_39P.wav",6.458,1.0),("mosin1",A+"Mosin Nagant/M_21P.wav",1.036,1.5),("mosin2",A+"Mosin Nagant/M_21P.wav",5.03,1.5),("arisaka1",A+"Arisaka/E_25P.wav",.524,1.4),("arisaka2",A+"Arisaka/E_25P.wav",4.038,1.4),("pm1",A+"Carl Gustav M45/G_31P.wav",.31,.6),("pm2",A+"Carl Gustav M45/G_31P.wav",3.508,.6),("pm3",A+"Carl Gustav M45/G_31P.wav",6.742,.6),("sks1",A+"SKS/U_14P.wav",6.77,1.2),("sks2",A+"SKS/U_14P.wav",10.232,1.2),("ak1",A+"AK-47/C_28P.wav",.612,.7),("ak2",A+"AK-47/C_28P.wav",3.264,.7),("mg1",A+"Mosin Nagant/M_21P.wav",9.176,.45),("mg2",A+"Mosin Nagant/M_21P.wav",5.03,.45),("tikka1",A+"Tikka/W_29P.wav",.578,1.6),("tikka2",A+"Tikka/W_29P.wav",5.676,1.6)]
import os
for f in glob.glob("out/*.flac"): os.remove(f)
for n,f,t,d in L: s=tir(f,t,d,n); e=[20*np.log10(np.sqrt(np.mean(s[int(k*.1*R):int((k*.1+.1)*R)]**2))+1e-6) for k in range(4)]; print(n,"%.2fs"%(len(s)/R),[round(v) for v in e])
b=glob.glob(A+"Bersa/*.wav"); 
for i,f in enumerate(b): a=attaques(lire(f)); print(f[-9:],a); tir(f,a[0],.9,f"petit{i+1}")
def net(f,nom,dmax,vol=.85):
    x=lire(f); k=np.argmax(np.abs(x)>.08*np.abs(x).max()); x=x[max(0,k-200):][:int(dmax*R)]; x=x/np.abs(x).max()*vol; q=int(.2*len(x)); x[-q:]*=np.linspace(1,0,q); sortir(x,nom); print(nom,len(x)/R)
for i,n in enumerate((1,3,5,8)): net(f"bois/wood_impact/crack{n:02d}.mp3.flac",f"bois{i+1}",.8)
net("bois/wood_impact/impactwood05.mp3.flac","choc1",.5); net("bois/wood_impact/impactwood12.mp3.flac","choc2",.5)
net("reload.wav","recharge1",1.6); net("assaultriflereload1_0.wav","recharge2",1.6); net("gunreload1.wav","recharge3",1.6); net("shotguncock_0.wav","culasse",1.2); net("clipload2.wav","clic",.3)
