# Modèles 3D originaux et simplifiés (formes extérieures seulement), dessinés pour Eden.
# Auteur : Tom Rougeaud. Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic).
import trimesh,numpy as np
from trimesh.visual.material import PBRMaterial as M
T=trimesh.transformations
acier=M(name='acier',baseColorFactor=[0.0303,0.0342,0.0415,1.],metallicFactor=.75,roughnessFactor=.42)
noir=M(name='noir',baseColorFactor=[0.0078,0.0084,0.0104,1.],metallicFactor=.6,roughnessFactor=.5)
vert=M(name='vert',baseColorFactor=[0.0738,0.0869,0.0446,1.],metallicFactor=.25,roughnessFactor=.68)
laiton=M(name='laiton',baseColorFactor=[0.4423,0.2590,0.0582,1.],metallicFactor=.85,roughnessFactor=.35)
bois=M(name='bois',baseColorFactor=[0.1636,0.0546,0.0152,1.],metallicFactor=0,roughnessFactor=.62)
def add(s,m,mat,p=(0,0,0),r=None):
    m=m.copy()
    if r is not None:
        for ang,ax in r: m.apply_transform(T.rotation_matrix(np.radians(ang),ax))
    m.apply_translation(p); m.unmerge_vertices() if len(m.faces)<40 else None
    m.visual=trimesh.visual.TextureVisuals(material=mat); s.add_geometry(m)
def boite(a,b,c,ch=.006):
    # boîte aux arêtes adoucies
    e=[a/2,b/2,c/2]; P=[]
    for x in(-1,1):
        for y in(-1,1):
            for z in(-1,1):
                for k in range(3):
                    q=[e[0]-ch,e[1]-ch,e[2]-ch]; q[k]+=ch; P.append([x*q[0],y*q[1],z*q[2]])
    return trimesh.convex.convex_hull(np.array(P))
def cyl(r,h,n=40): return trimesh.creation.cylinder(radius=r,height=h,sections=n)     # axe z
def tube(r,p,q,n=20): return trimesh.creation.cylinder(radius=r,segment=[p,q],sections=n)
def anneau(R,r): return trimesh.creation.torus(R,r,major_sections=40,minor_sections=12)
X=[(90,[0,1,0])]; Y=[(90,[1,0,0])]
# ---------- MG 08 sur son traîneau (canon vers +x), longueur totale environ 1,45 m
s=trimesh.Scene(); h=.62
add(s,cyl(.052,.62,56),vert,(.36,h,0),X)
for x in np.linspace(.09,.63,9): add(s,anneau(.0525,.0022),vert,(x,h,0),X)
for x in(.05,.67): add(s,cyl(.055,.022,56),noir,(x,h,0),X)
add(s,cyl(.012,.08),noir,(.71,h,0),X); add(s,cyl(.026,.05),noir,(.76,h,0),X); add(s,trimesh.creation.cone(.034,.05,sections=40),noir,(.80,h,0),[(-90,[0,1,0])])
add(s,boite(.46,.125,.085),acier,(-.19,h-.012,0)); add(s,boite(.44,.018,.09),noir,(-.19,h+.058,0)); add(s,boite(.10,.05,.12),laiton,(-.02,h+.012,0))
add(s,boite(.03,.11,.08),noir,(-.43,h-.01,0))
for z in(-.03,.03): add(s,tube(.011,(-.43,h-.045,z),(-.53,h-.06,z)),bois); add(s,tube(.013,(-.525,h-.085,z),(-.525,h+.03,z)),bois)
add(s,tube(.009,(-.525,h+.02,-.04),(-.525,h+.02,.04)),noir)
add(s,boite(.02,.10,.03),noir,(-.30,h+.105,0)); add(s,boite(.012,.04,.008),noir,(.60,h+.07,0)); add(s,cyl(.016,.03),laiton,(.10,h+.056,0),Y)
add(s,tube(.02,(.62,h-.05,0),(.62,h-.085,0)),laiton); add(s,cyl(.03,.012),noir,(-.10,h-.02,.05)); add(s,tube(.008,(-.10,h-.02,.05),(-.17,h+.02,.065)),noir)
# traîneau : berceau, patins, pieds
add(s,boite(.34,.035,.13),vert,(-.05,h-.10,0)); add(s,cyl(.03,.16),noir,(.06,h-.10,0))
for z in(-.17,.17):
    add(s,tube(.017,(.10,h-.11,z*.45),(.50,.03,z*1.25)),vert); add(s,tube(.017,(-.12,h-.12,z*.45),(-.62,.05,z)),vert)
    add(s,tube(.015,(-.62,.05,z),(.12,.13,z)),vert); add(s,tube(.015,(.12,.13,z),(.22,h-.27,z*.75)),vert); add(s,boite(.12,.016,.06),vert,(.52,.012,z*1.25)); add(s,boite(.10,.016,.05),vert,(-.65,.035,z))
    add(s,boite(.07,.05,.05),noir,(.12,h-.12,z*.42))
for x,y in((-.55,.06),(-.25,.095),(.10,.13)): add(s,tube(.012,(x,y,-.17),(x,y,.17)),vert)
a=trimesh.creation.annulus(.17,.20,.014,sections=48); add(s,a,laiton,(-.05,h-.20,0)); add(s,tube(.012,(-.05,h-.40,0),(-.05,h-.10,0)),noir); add(s,cyl(.045,.02),noir,(-.20,h-.30,.03)); add(s,tube(.012,(-.05,h-.40,0),(-.05,.10,0)),noir)
s.export('modeles/mg08.glb')
# ---------- MG 81 (canon vers +x), longueur totale environ 0,96 m
s=trimesh.Scene(); h=.2
add(s,cyl(.0115,.50),noir,(.31,h,0),X)
for x in np.linspace(.10,.52,15): add(s,anneau(.0135,.0025),acier,(x,h,0),X)
add(s,cyl(.017,.06),acier,(.545,h,0),X); add(s,cyl(.021,.03),noir,(.575,h,0),X); add(s,cyl(.021,.08),acier,(.05,h,0),X)
add(s,boite(.34,.062,.05),acier,(-.16,h-.006,0)); add(s,boite(.15,.034,.066),noir,(-.10,h+.034,0)); add(s,boite(.03,.05,.048),noir,(-.345,h-.006,0)); add(s,cyl(.02,.045),noir,(-.38,h,0),X)
add(s,boite(.05,.03,.10),noir,(-.10,h+.006,0)); add(s,boite(.10,.012,.03),noir,(-.24,h+.034,0))
p=boite(.042,.13,.034,.009); add(s,p,noir,(-.30,h-.095,0),[(-14,[0,0,1])])
add(s,trimesh.creation.torus(.026,.0035,major_sections=32,minor_sections=10),noir,(-.243,h-.06,0)); add(s,tube(.003,(-.243,h-.036,0),(-.249,h-.068,0)),acier)
add(s,anneau(.03,.0025),noir,(-.29,h+.085,0),X); add(s,anneau(.012,.0018),noir,(-.29,h+.085,0),X); add(s,tube(.0035,(-.29,h+.03,0),(-.29,h+.056,0)),noir)
for d in((0,1),(1,0)): add(s,tube(.0014,(-.29,h+.085-.03*d[0],-.03*d[1]),(-.29,h+.085+.03*d[0],.03*d[1])),noir)
add(s,tube(.003,(.52,h+.01,0),(.52,h+.075,0)),noir); add(s,trimesh.creation.icosphere(2,.005),laiton,(.52,h+.077,0))
# bande de cartouches décorative
for k in range(9):
    t=k/8; y=h+.012-.11*t**1.6; z=.05+.05*np.sin(t*1.9)
    add(s,cyl(.0055,.045,16),laiton,(-.10,y,z),X); add(s,trimesh.creation.cone(.0055,.018,sections=16),acier,(-.0775,y,z),X)
s.export('modeles/mg81.glb'); print('ok')
