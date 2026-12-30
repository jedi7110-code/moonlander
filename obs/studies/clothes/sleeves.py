"""Hang the sleeves of both shirts on bones of their own, which do not turn with the arm.

  Blender -b --factory-startup --python studies/clothes/sleeves.py -- public/assets/obs/milo/clothes.bin

The sleeve hung on the upper arm's bone and was wrung like a wet cloth whenever the arm turned about its own length: washing his
hair he turns it by up to 180 degrees, and shoulder and sleeve looked crushed (seen by the user, 2026-12-28). A real sleeve stays
where the shoulder seam holds it and the arm turns inside. So there are two more bones to each side: `_arm_sleeve` points where
the arm points and takes over little of its turn, `_arm_cap` goes half of the way there and carries the top of the shoulder
(sleeveBones in milo-clothes.js moves them). Here the cloth is hung on them; standing, and with the arms forward and
out, it keeps the form it had. The file remembers that it was done (`sleeves` in the garment's head).
"""
import json,os,sys
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,unit,held,HELD
from finer import rewrite
TURN=.4                      # of the arm's turn (its sine), as in milo-clothes.js
PAST,EASE,WRAPS,LIFTED=3.04,.14,(3.93,4.71),(1.40,1.83) # past so far a raised arm takes its sleeve along: sleeveTurn in milo-clothes.js
PLACE=lambda side:np.array([side*.212,1.5,-.055]) # the middle of the arm's flesh at the shoulder in the bind pose: 5.5 cm behind the joint

def rotation(a,b):
    """The shortest turn that brings one direction to another."""
    v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def about(axis,angle):
    K=np.array([[0,-axis[2],axis[1]],[axis[2],0,-axis[0]],[-axis[1],axis[0],0]]);return np.eye(3)+np.sin(angle)*K+(1-np.cos(angle))*K@K
def half(R):
    angle=np.arccos(np.clip((np.trace(R)-1)/2,-1,1))
    if angle<1e-6:return np.eye(3)
    return about(np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]])/(2*np.sin(angle)),angle/2)
def sleeve_turn(angle,lift):
    """sleeveTurn in milo-clothes.js: how far the sleeve turns with an arm turned about its own length by `angle`, the way it
    turns when he reaches for the back of his head; `lift`, how far the arm is from hanging. (raised.py holds this against
    what the game does, in every moment of watch.json)"""
    t=(angle+np.pi/2)%(2*np.pi)-np.pi/2;little=TURN*np.sin(t)
    if t<=PAST:return little
    beyond=t-PAST;slope=TURN*np.cos(PAST);along=TURN*np.sin(PAST)+slope*beyond+(1-slope)*(beyond*beyond/(2*EASE) if beyond<EASE else beyond-EASE/2)
    step=lambda x,a,b:(lambda k:k*k*(3-2*k))(min(1,max(0,(x-a)/(b-a))))
    return little+(along-little)*(1-step(t,*WRAPS))*step(lift,*LIFTED)
def sleeve_bones(arm,place):
    """arm: the matrix of the upper arm in the frame of the chest. Gives those of sleeve and cap."""
    down=np.array([0,-1.,0]);R=arm[:3,:3];way=R@down;swing=rotation(down,way);T=swing.T@R;turn=np.arctan2(T[0,2],T[0,0]);side=1 if place[0]>0 else -1
    S=swing@about(np.array([0,1.,0]),side*sleeve_turn(side*turn,np.arccos(np.clip(-way[1]/np.linalg.norm(way),-1,1))));at=(arm@np.r_[place,1])[:3];out=[]
    for Q,to in((S,at),(half(S),(at+place)/2)):M=np.eye(4);M[:3,:3]=Q;M[:3,3]=to-Q@place;out.append(M)
    return out
def share(weights,joints,bones):
    """weights over the old bones -> the full table over the old and the four new ones"""
    names=bones+[f'Milo skin {l}_arm_{k}' for l in 'LR' for k in('sleeve','cap')];w=np.zeros((len(weights),len(names)));elbows=[[i for i,b in enumerate(bones) if b.startswith(f'Milo skin {l}_elbow')] for l in 'LR']; # (the open shirt's sleeve reaches to the elbow, and bends with it)
    np.add.at(w,(np.arange(len(weights))[:,None],joints),weights);w/=w.sum(1,keepdims=True)
    for l in 'LR':
        own=[i for i,b in enumerate(bones) if b.startswith(f'Milo skin {l}_') and not b.endswith('leg')];a=w[:,own].sum(1);sleeve,cap=names.index(f'Milo skin {l}_arm_sleeve'),names.index(f'Milo skin {l}_arm_cap')
        rest=np.setdiff1d(np.arange(len(names)),own+[sleeve,cap]);trunk=w[:,rest].sum(1);on=a>0;keep=np.where(on,np.maximum(0,1-2*a)/np.maximum(trunk,1e-9),1);bent=[i for i in elbows['LR'.index(l)] if any('support' in b for b in bones)];e=np.minimum(w[:,bent].sum(1),np.maximum(0,2*a-1)) if bent else 0
        w[:,rest]*=keep[:,None];w[:,np.setdiff1d(own,bent)]=0;w[:,cap]=1-np.abs(2*a-1);w[:,sleeve]=np.maximum(0,2*a-1)-e
    return names,w/w.sum(1,keepdims=True)
def bones_held(shape,names):
    M=held(shape,[b.replace(' support','') for b in names],np.arange(len(names))[:,None],np.ones((len(names),1)))
    for l,s in(('L',-1),('R',1)):
        if f'Milo skin {l}_arm_sleeve' in names:
            arm=held(shape,[f'Milo skin {l}_arm'],np.zeros((1,1),int),np.ones((1,1)))[0];M[names.index(f'Milo skin {l}_arm_sleeve')],M[names.index(f'Milo skin {l}_arm_cap')]=sleeve_bones(arm,PLACE(s))
    return M
def on_sleeves(head,data):
    if head.get('sleeves'):return head,data
    v=views(head,data);poses=[k for k in head['poses'] if k in HELD];names,w=share(v['weights']/255.,v['joints'],head['bones'])
    top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw/=tw.sum(1,keepdims=True);q=np.round(tw*255).astype(int);q[:,0]+=255-q.sum(1);tw=q/255.
    old=v['weights']/255.;old=old/old.sum(1,keepdims=True);res={k:v[k] for k in('index','pattern','rim','part','region','flat','seam')};back={}
    for k in ['rest']+poses:
        A=np.einsum('nk,nkab->nab',old,bones_held(k,head['bones'])[v['joints']]);B=np.einsum('nk,nkab->nab',tw,bones_held(k,names)[top]);x=v['rest']/16000.+(0 if k=='rest' else v[k]/16000.);n=v['normal']/127.+(0 if k=='rest' else v[k+' normal']/63.)
        p=np.einsum('nab,nb->na',A[:,:3,:3],x)+A[:,:3,3];m=unit(np.einsum('nab,nb->na',A[:,:3,:3],n));back[k]=(np.einsum('nab,nb->na',np.linalg.inv(B[:,:3,:3]),p-B[:,:3,3]),unit(np.einsum('nba,nb->na',B[:,:3,:3],m)))
    used=np.unique(top[q>0]);index=np.searchsorted(used,np.where(q>0,top,used[0]));res['joints']=index.astype('u1');res['weights']=q.astype('u1');r,m=back['rest'];res['rest']=np.round(r*16000).astype('<i2');res['normal']=np.round(m*127).astype('i1')
    for k in poses:res[k]=np.round((back[k][0]-r)*16000).astype('<i2');res[k+' normal']=np.clip(np.round((back[k][1]-m)*63),-127,127).astype('i1')
    print('  standing, the points moved in the bind pose by %.1f mm at most; the shapes reach %s cm'%(np.abs(r-v['rest']/16000.).max()*1000,{k:'%.1f'%(np.linalg.norm(back[k][0]-r,axis=1).max()*100) for k in poses}))
    blob=b''
    for k in ['index','joints','weights','pattern','rim','part','region','flat','seam','rest','normal']+[e for k in poses for e in(k,k+' normal')]:b=res[k].tobytes();blob+=b+b'\0'*(-len(b)%4)
    return dict(head,bones=[names[i] for i in used],poses=poses,sleeves=1),blob
if __name__=='__main__':
    for shirt in('tee','jacket'):rewrite(sys.argv[sys.argv.index('--')+1],shirt,on_sleeves)
