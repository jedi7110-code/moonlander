"""Lay the T-shirt's sleeves on the arm as it is.

  Blender -b --factory-startup --python studies/clothes/snug.py -- public/assets/obs/milo/clothes.bin

The sleeves had sunk into the arm, by up to 2 cm with the arm held forward. That was hidden by drawing the arm 2 cm thinner
inside the sleeve, and where the sleeve slid up, one saw flesh cut away (seen by the user, 2026-12-28: the shirt has to
lie on the skin without the flesh being hollowed out). Here the sleeve is moved out on to the whole arm, and drawn in to it where
it hung far off, in each stored pose (arms down, forward, out). The trunk stays, and with the arms down the shoulders too. Needs sleeves.py and finer.py before. The
file remembers that it was done (`snug` in the garment's head).
"""
import json,os,sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,held,HELD,ramp,unit
from sleeves import bones_held
from finer import rewrite
from drape_raised import Shirt,calm,arm_only
def lift(Y,shirt,arm,rounds=14,off=.0042):
    """Held forward, the front of the sleeve is folded into the arm, turned over in places: out of it the shortest way, and its
    neighbours along. By the arm alone: the skin of the chest is nearer there."""
    a,b=np.r_[shirt.pairs[:,0],shirt.pairs[:,1]],np.r_[shirt.pairs[:,1],shirt.pairs[:,0]];n=np.maximum(np.bincount(a,minlength=shirt.size),1)[:,None];near=lambda v:np.stack([np.bincount(a,v[b,j],shirt.size) for j in range(3)],1)/n
    Y=Y.copy();go=np.flatnonzero((shirt.kind==0)&(shirt.arm>.30));loose=(ramp((shirt.arm-.15)/.25)*(shirt.kind==0)*(1-ramp((shirt.P[:,1]-1.395)/.045)))[:,None] # (higher up the arm ends in the shoulder)
    # (the hem is a line: smoothed along itself, or single points of it stick out)
    ring=shirt.hem[a]&shirt.hem[b]&shirt.edge[a]&shirt.edge[b];m=np.maximum(np.bincount(a[ring],minlength=shirt.size),1)[:,None];along=lambda v:np.stack([np.bincount(a[ring],v[b[ring],j],shirt.size) for j in range(3)],1)/m
    for r in range(rounds):
        move=np.zeros_like(Y)
        for i in go:
            q,w,_,d=arm.find_nearest(Vector(Y[i]),.045)
            if q is not None:
                e=(Vector(Y[i])-q).dot(w)
                if e<off:move[i]=np.array(w)*(off-e)
        out=np.linalg.norm(move,axis=1)>1e-5
        for _ in range(4):move=np.where(out[:,None],.8*move+.2*near(move),near(move))
        Y+=move*loose*(.6 if r<rounds-2 else 1.);Y+=(near(Y)-Y)*.35*loose*(~shirt.edge)[:,None]*(r<rounds-3)
        for _ in range(2):Y+=(along(Y)-Y)*.5*shirt.hem[:,None];Y-=(along(Y)-Y)*.53*shirt.hem[:,None]
    return Y
def soothe(Y,shirt,rounds=24):
    """The gusset of the open shirt, crumpled in the armpit: smoothed, without a push from anywhere."""
    a,b=np.r_[shirt.pairs[:,0],shirt.pairs[:,1]],np.r_[shirt.pairs[:,1],shirt.pairs[:,0]];n=np.maximum(np.bincount(a,minlength=shirt.size),1)[:,None];near=lambda v:np.stack([np.bincount(a,v[b,j],shirt.size) for j in range(3)],1)/n
    pit=(ramp((shirt.arm-.04)/.14)*(1-ramp((shirt.arm-.70)/.22))*ramp((1.44-shirt.P[:,1])/.05)*(shirt.kind==0)*(~shirt.edge))[:,None];Y=Y.copy()
    for _ in range(rounds):Y+=(near(Y)-Y)*.6*pit;Y-=(near(Y)-Y)*.35*pit
    return Y
def snug(head,data):
    if head.get('snug'):return head,data
    shirt=Shirt(head,data);view=shirt.view;to=shirt.to;body=json.load(open(os.path.join(HERE,'../../public/assets/obs/milo/body.json')));jacket=head['name']=='jacket';skin=np.array(body['positions']).reshape(-1,3)+(np.array(body['lean']).reshape(-1,3)*1e-5 if jacket else 0);off,most=(.0060,.020) if jacket else (.0042,.012);J=np.array(body['joints']).reshape(-1,4);W=np.array(body['weights']).reshape(-1,4);W=W/W.sum(1,keepdims=True);names=[b['name'] for b in body['bones']]
    F=np.array(body['indices']).reshape(-1,3);y=skin[F];F=F[(y[:,:,1]>1.15).all(1)&(np.abs(y[:,:,0])<.30).all(1)];arms=arm_only(F,skin,np.array(body['armRegions'])).tolist();F=F.tolist();lead=np.arange(shirt.size);own=np.flatnonzero(shirt.kind==0)
    for i in np.flatnonzero(shirt.kind!=0):lead[i]=own[((shirt.P[own]-shirt.P[i])**2).sum(1).argmin()]
    HELD['across']=(np.radians(-86),np.radians(-28))
    HELD['half']=(np.radians(-43),0) # (half of the way to straight ahead: from rest and forward alone the sleeve cut through the arm there)
    c=head['count'];done={};light={}
    def faces_to(Y,B,d):
        """Which way the cloth faces now, carried back to the bind pose, and how much of that counts: all of it where it was moved by 3 mm."""
        f=np.cross(Y[shirt.cloth[:,1]]-Y[shirt.cloth[:,0]],Y[shirt.cloth[:,2]]-Y[shirt.cloth[:,0]]);z=np.zeros_like(Y)
        for j in range(3):np.add.at(z,shirt.cloth[:,j],f)
        return unit(np.einsum('nba,nb->na',B,unit(z)))[lead],ramp(np.linalg.norm(d,axis=1)/.003)[:,None]
    for k in ['rest']+[p for p in head['poses'] if p in HELD]+['half']:
        B=np.einsum('nk,nkab->nab',shirt.w,bones_held(k,head['bones'])[view['joints']])[shirt.one];x=done['rest'][0]+(done['forward'][0]-done['rest'][0])*.5 if k=='half' else shirt.X if k=='rest' else shirt.X+shirt.shape[k];p=np.einsum('nab,nb->na',B[:,:3,:3],x)+B[:,:3,3]
        S=held(k,names,J,W);flesh=(np.einsum('nab,nb->na',S[:,:3,:3],skin)+S[:,:3,3]).tolist();tree=BVHTree.FromPolygons(flesh,F);front=k in('forward','half');arm=front and BVHTree.FromPolygons(flesh,arms);Y=lift(p,shirt,arm,off=off) if front else p
        mask=ramp((shirt.arm-(.35 if k=='rest' else .04))/(.35 if k=='rest' else .20))[:,None] # (hanging, the shoulders lie well as they are)
        if k=='aside' and not jacket:mask=np.maximum(mask,(ramp((shirt.P[:,1]-1.17)/.05)*ramp((shirt.P[:,2]+.01)/.04)*ramp((1.44-shirt.P[:,1])/.06)*(shirt.kind==0))[:,None]) # (there was a dent in the left breast)
        # With an arm up the line from the collar over the shoulder, and the back behind the armpit, ran in steps.
        x_,y_=np.abs(shirt.P[:,0]),shirt.P[:,1];trunk=(ramp((x_-.045)/.035)*np.where(shirt.P[:,2]<-.03,ramp((y_-1.20)/.06),ramp((y_-1.40)/.05))*(shirt.kind==0)*(shirt.arm<.9))[:,None]*(k!='rest')
        if not jacket:mask=np.maximum(mask,trunk) # (the open shirt hangs from its yoke, and well)
        for _ in range(4):Y=Y+(calm(Y,shirt,tree,rounds=12 if k=='rest' else 24,off=off,most=most)-Y)*mask
        if front:Y=lift(Y,shirt,arm,off=off) # (once more: calmed, it had gone back in)
        if front and jacket:Y=soothe(Y,shirt)
        d=np.einsum('nab,nb->na',np.linalg.inv(B[:,:3,:3]),(Y-p))
        if k=='forward': # the same shape serves when he reaches across his chest: out of the arm there as well
            C=np.einsum('nk,nkab->nab',shirt.w,bones_held('across',head['bones'])[view['joints']])[shirt.one];S=held('across',names,J,W);there=np.einsum('nab,nb->na',C[:,:3,:3],x+d)+C[:,:3,3]
            d=d+np.einsum('nab,nb->na',np.linalg.inv(C[:,:3,:3]),lift(there,shirt,BVHTree.FromPolygons((np.einsum('nab,nb->na',S[:,:3,:3],skin)+S[:,:3,3]).tolist(),arms),off=off)-there)
        d=d[lead];done[k]=(x+d,d);light[k]=faces_to(np.einsum('nab,nb->na',B[:,:3,:3],x+d)+B[:,:3,3],B[:,:3,:3],d);print('  %-8s the sleeve moved by up to %.1f mm, half of it by more than %.1f'%(k,np.linalg.norm(Y-p,axis=1).max()*1000,np.median(np.linalg.norm(Y-p,axis=1)[shirt.arm>.7])*1000))
    keep=(view['part']!=2)|(shirt.arm[to]>.5);r=done['rest'][1][to]*keep[:,None];blob=bytearray(bytes(data));res={'rest':view['rest']/16000.+r};starts={}
    for k in done:
        if k not in('rest','half'):res[k]=view[k]/16000.+(done[k][1][to]-done['rest'][1][to])*keep[:,None]
    base=np.frombuffer(data,'u1').__array_interface__['data'][0]
    for k,v in res.items():at=view[k].__array_interface__['data'][0]-base;raw=np.round(v*16000).astype('<i2').tobytes();blob[at:at+len(raw)]=raw
    # Half way `forward` counts half and `half` in full, straight ahead `forward` in full and .45 of `half` is left (poseCloth in milo-clothes.js).
    FULL=1/(1-.45/2);half_way=done['half'][1][to]*keep[:,None]*FULL;res['forward']=res['forward']-half_way*.45
    for k in('forward',):at=view[k].__array_interface__['data'][0]-base;raw=np.round(res[k]*16000).astype('<i2').tobytes();blob[at:at+len(raw)]=raw
    d=np.round(half_way*16000).astype('<i2').tobytes();blob+=d+b'\0'*(-len(d)%4)
    # the light: at rest, and what each shape adds to that
    n0=view['normal']/127.;inner=np.where((view['part']!=0)&((n0*light['rest'][0][to]).sum(1)<0),-1,1)[:,None]
    def turned(k,had):f,w=light[k];w=w[to]*keep[:,None];return unit(had*(1-w)+f[to]*inner*w)
    rest=turned('rest',n0);total={k:turned(k,unit(n0+view[k+' normal']/63.)) for k in done if k not in('rest','half')};total['half']=turned('half',unit(rest+(total['forward']-rest)*.5))
    half=(total['half']-rest-(total['forward']-rest)*.5)*FULL;put=lambda k,v,scale:(lambda at,raw:blob.__setitem__(slice(at,at+len(raw)),raw))(view[k].__array_interface__['data'][0]-base,np.clip(np.round(v*scale),-127,127).astype('i1').tobytes())
    put('normal',rest,127)
    for k in total:
        if k!='half':put(k+' normal',total[k]-rest-(half*.45 if k=='forward' else 0),63)
    m=np.clip(np.round(half*63),-127,127).astype('i1').tobytes();blob+=m+b'\0'*(-len(m)%4)
    return dict(head,poses=head['poses']+['half'],snug=1),bytes(blob)
if __name__=='__main__':
    for shirt in('tee','jacket'):rewrite(sys.argv[sys.argv.index('--')+1],shirt,snug)
