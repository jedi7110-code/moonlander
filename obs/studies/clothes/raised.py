"""Give the T-shirt its shapes for arms raised higher than the shoulder, from the moments draped by drape_raised.py.

  Blender -b --factory-startup --python studies/clothes/raised.py -- WORK public/assets/obs/milo/clothes.bin

The shirt was draped with the arms down, straight ahead and out, no higher. Above that it was only turned with the bones: cloth
sank into arm and ribs, and was crushed at shoulder and armpit (seen by the user, 2026-12-28). drape_raised.py drapes it over the
raised arm in the moments of raised.json; here three shapes are made of them, raised ahead (`up`), out at the side (`upAside`)
and out and back (`upBack`): what the shirt must add so that all those moments come as near to the draped cloth as three shapes
can, lie outside the skin, and are smooth. Needs sleeves.py and finer.py before. The file remembers it by the names of
the shapes; run again, it makes them anew.
"""
import json,os,sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,unit,ramp
from finer import rewrite
from drape_raised import Shirt,Man,calm,arm_only,half_,SHELL
NEW=('up','upAside','upBack')
OFF,ROUNDS,EVEN=.0025,3,.25    # off the skin at least; how many times it is moved out of it; how strongly neighbours go together

def without(head,data):
    old=[k for k in head['poses'] if k in NEW];c=head['count'];return dict(head,poses=[k for k in head['poses'] if k not in NEW]),data[:len(data)-len(old)*((c*6+3)//4*4+(c*3+3)//4*4)]
def raised(work):
    def change(head,data):
        head,data=without(head,data);shirt=Shirt(head,data);moments=json.load(open(work+'/raised.json'));man=Man(moments);size=shirt.size;P=shirt.P;cloth=shirt.cloth
        a,b=np.r_[shirt.pairs[:,0],shirt.pairs[:,1]],np.r_[shirt.pairs[:,1],shirt.pairs[:,0]];n=np.maximum(np.bincount(a,minlength=size),1);near=lambda v:np.stack([np.bincount(a,v[b,j],size) for j in range(v.shape[1])],1)/n[:,None]
        free=ramp((P[:,1]-1.15)/.10);free[shirt.kind!=SHELL]=0;free*=np.maximum(ramp((shirt.arm-.02)/.25),ramp((np.abs(P[:,0])-.06)/.14)) # (the middle of chest and back stays: moved along, it drew out the print)
        slim=man.slim();scenes=[];arm=arm_only(man.F,man.skin,man.region).tolist() # (of the skin only the arm is drawn: chest and shoulders are left out under the shirt)
        for k,m in enumerate(moments['moments']):
            u=np.array([m['ahead'],m['out'],m['back']]);S=man.bones(m);place,M=man.cloth(shirt,S,man.shares(S));R=M[:,:3,:3];back=np.linalg.inv(R);path=f'{work}/raise-{k}.npz';want=None
            if os.path.exists(path):want=np.einsum('nab,nb->na',back,np.load(path)['Y']-place) # what it has to add, in the bind pose
            scenes.append(dict(k=k,m=m,u=u,place=place,R=R,back=back,want=want,own=P[:,0]*m['side']>0,all=BVHTree.FromPolygons(man.body(S,slim).tolist(),man.F.tolist()),tree=BVHTree.FromPolygons(man.body(S,slim).tolist(),arm)))
        draped=[s for s in scenes if s['want'] is not None]
        # The shirt is cut alike on both sides: what one sleeve does the other does in the mirror.
        flip=np.array([-1,1,1]);tree=BVHTree.FromPolygons(P.tolist(),cloth.tolist());at=np.zeros((size,3),int);by=np.zeros((size,3))
        bent=lambda s,turn:shirt.X+sum(shirt.shape[k]*(w*half_(P,side*turn))[:,None] for k,side,w in man.shares(man.bones(s['m'])) if k in shirt.shape)
        for s in draped:s['base'],s['mirrored']=bent(s,1),bent(s,-1) # (its finished form, not how far it moved: the two sleeves do not hang quite alike)
        for i in np.flatnonzero(shirt.kind==SHELL):
            q,_,f,_=tree.find_nearest(Vector(P[i]*flip));t=cloth[f];A=np.stack([P[t[0]],P[t[1]],P[t[2]]],1);b_=np.clip(np.linalg.lstsq(np.r_[A,np.ones((1,3))*.1],np.r_[np.array(q),.1],rcond=None)[0],0,1);at[i]=t;by[i]=b_/b_.sum()
        # each point by itself: the three shapes that come nearest to all the moments, the less the less a shape is used
        def solve():
            A=np.zeros((size,3,3));B=np.zeros((size,3,3));I=np.eye(3)*.04
            for s in draped:s['other']=((s['want']+s['base'])[at]*by[:,:,None]).sum(1)*flip-s['mirrored'];A+=np.outer(s['u'],s['u'])[None]*s['own'][:,None,None];B+=np.einsum('k,nj->nkj',s['u'],s['want']*(s['own']*free)[:,None]);own=~s['own']&(np.abs(P[:,0])>1e-4);A+=np.outer(s['u'],s['u'])[None]*own[:,None,None];B+=np.einsum('k,nj->nkj',s['u'],s['other']*(own*free)[:,None])
            D=np.linalg.solve(A+I,B).transpose(1,0,2)
            for k in range(3):
                for _ in range(2):D[k]+=(near(D[k])-D[k])*(EVEN*(free>0))[:,None]
            return D
        now=lambda s:s['place']+np.einsum('nab,nb->na',s['R'],np.einsum('s,snk->nk',s['u'],D))
        # What the shapes make of the moments has lumps where the folds of one moment meet those of another: it is calmed, and
        # the shapes are found again for that.
        # From here on the moments that were not draped count as well, each with what the shapes make of it.
        D=solve();print('  draped:',len(draped),'of',len(scenes),'moments')
        for s in scenes:
            if s['want'] is None and s['u'].sum()>.28:s['want']=np.einsum('nab,nb->na',s['back'],now(s)-s['place']);s['base'],s['mirrored']=bent(s,1),bent(s,-1);draped.append(s)
        for _ in range(3):
            for s in draped:s['want']=np.einsum('nab,nb->na',s['back'],calm(now(s),shirt,s['all'],rounds=44,off=.0070,most=.0105)-s['place'])
            D=solve()
        def normals(p):
            f=np.cross(p[cloth[:,1]]-p[cloth[:,0]],p[cloth[:,2]]-p[cloth[:,0]]);z=np.zeros((size,3))
            for k in range(3):np.add.at(z,cloth[:,k],f)
            return unit(z)
        def skin(s,Y,by):
            out=np.zeros((size,3));deep=np.zeros(size);face=normals(Y)
            for i in np.flatnonzero(s['own']&(free>.02)&(P[:,1]>1.2)&(shirt.arm>.4)):
                q,m,_,_=s['tree'].find_nearest(Vector(Y[i]),.02)
                if q is None or np.dot(m,face[i])<.35:continue # (in the armpit the skin itself is folded: only skin that faces the way the cloth does counts)
                e=(Vector(Y[i])-q).dot(m)
                if e<by:out[i]=np.array(m)*(by-e);deep[i]=max(0,-e)
            return out,deep
        def report(label):
            print('  '+label)
            for s in scenes:
                Y=now(s);deep=skin(s,Y,0)[1];d=np.linalg.norm(Y-(s['place']+np.einsum('nab,nb->na',s['R'],s['want'])),axis=1)[s['own']&(free>.5)] if s['want'] is not None else None
                print('    %2d %-26s %5.1f s u %s in the skin %3d, deepest %4.1f mm; from the draped cloth %s'%(s['k'],s['m']['motion'],s['m']['t'],' '.join('%.2f'%v for v in s['u']),(deep>.002).sum(),deep.max()*1000,'-' if d is None else 'median %.1f mm, 95%% %.1f'%(np.median(d)*1000,np.percentile(d,95)*1000)))
        report('fitted')
        for r in range(ROUNDS):
            total=np.zeros((3,size,3));share=np.full((3,size),.15)
            for s in scenes:
                if s['want'] is None and s['u'].sum()<.2:continue
                if r%3==0 or r>ROUNDS-4:s['push']=skin(s,now(s),OFF)[0]
                else:s['push']=s['push']*.6
                go=np.einsum('nab,nb->na',s['back'],s['push'])*free[:,None];hit=(np.abs(s['push']).max(1)>1e-5)*3+s['own']*.3
                for k in range(3):total[k]+=go*s['u'][k]*3;share[k]+=s['u'][k]*s['u'].sum()*hit
            move=total/share[:,:,None]*.6
            for k in range(3):
                # what moves takes its neighbours along
                for _ in range(3):move[k]=np.where(np.linalg.norm(move[k],axis=1,keepdims=True)>1e-6,.7*move[k]+.3*near(move[k]),.6*near(move[k]))
                D[k]+=move[k]*(free>0)[:,None]
        report('moved out of the skin')
        # The turned-in hem goes with the cloth it is made of, the collar stays.
        kind=shirt.kind;shell=np.flatnonzero(kind==SHELL);lead=np.arange(size)
        for i in np.flatnonzero(kind!=SHELL):lead[i]=shell[((P[shell]-P[i])**2).sum(1).argmin()]
        # Which way each point faces in those moments, against what the stored directions make of it.
        v=shirt.view;plain=shirt.mean(v['normal']/127.);lean={k:shirt.mean(v[k+' normal']/63.) for k in head['poses']};left=np.zeros((size,3,3));right=np.zeros((size,3,3))
        for s in scenes:
            S=man.bones(s['m']);have=plain+sum(lean[k]*(w*half_(P,side))[:,None] for k,side,w in man.shares(S) if k in lean);want=unit(np.einsum('nba,nb->na',s['R'],normals(now(s))));long=np.clip(np.linalg.norm(have,axis=1),.6,1.2)[:,None]
            much=s['u'].sum()**4;left+=np.outer(s['u'],s['u'])[None]*(s['own']*much)[:,None,None];right+=np.einsum('k,nj->nkj',s['u'],(want*long-have)*(s['own']*np.minimum(1,free*4)*much)[:,None]) # (above all where the arm is highest: the folds are deepest there)
        N=np.linalg.solve(left+np.eye(3)*.03,right).transpose(1,0,2);to=shirt.to;facing=normals(shirt.X);inner=np.where((v['part']!=SHELL)&(((v['normal']/127.)*facing[lead[to]]).sum(1)<0),-1,1);keep=(v['part']==SHELL)|(P[to][:,1]<1.45);blob=bytes(data)
        for k in range(3):
            d=np.clip(np.round(D[k][lead[to]]*keep[:,None]*16000),-32767,32767).astype('<i2').tobytes();m=np.clip(np.round(N[k][lead[to]]*(inner*keep)[:,None]*63),-127,127).astype('i1').tobytes();blob+=d+b'\0'*(-len(d)%4)+m+b'\0'*(-len(m)%4)
        print('  the farthest a point goes: %.1f cm'%(np.linalg.norm(D,axis=2).max()*100));return dict(head,poses=head['poses']+list(NEW)),blob
    return change
if __name__=='__main__':
    work,path=sys.argv[sys.argv.index('--')+1:][:2]
    rewrite(path,'tee',raised(work)) # (Curtis raises his arms on the ladder only: his open shirt needs no such shapes)
