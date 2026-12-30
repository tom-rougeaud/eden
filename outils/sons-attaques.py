"""
Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : repérer le départ de chaque coup de feu dans un enregistrement.
"""
import subprocess,numpy as np,glob,os
R=44100
def lire(f): return np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar",str(R),"-f","f32le","-"],capture_output=True).stdout,np.float32).copy()
def attaques(x,seuil=.25,ecart=.05):
    e=np.abs(x); k=int(.002*R); m=np.array([e[i:i+k].max() for i in range(0,len(e)-k,k)]); r=[];d=-99
    for i in range(4,len(m)):
        if m[i]>seuil*m.max() and m[i]>3*m[i-4:i-1].mean() and (i-d)*.002>ecart: r.append(round(i*.002,3)); d=i
    return r
if __name__=="__main__":
    for f in sorted(glob.glob("arch/*/*/*.wav"))+glob.glob("tabasco/sounds/*.wav"):
        d=f.split('/')[-2]
        if d in("1911","Arisaka","Carl Gustav M45","Mosin Nagant","PPSh","SKS","Walther PPQ","Smith & Wesson 642","sounds","AK-47","Tikka"):
            x=lire(f); a=attaques(x); print(d,f.split('/')[-1],"%.1fs"%(len(x)/R),"pic %.2f"%abs(x).max(),len(a),a[:14])
