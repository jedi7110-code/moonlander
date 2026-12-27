"""Let the sleeves end in an even hem.

  python3 studies/clothes/cuffs.py public/assets/obs/milo/clothes.bin

As draped, the cloth caught between arm and ribs when he lowered his arms: on the inside of the arm the hem ran
2.6 cm up and right after it 2.5 cm down, and looked torn (seen by the user, 2026-12-27). Here the hem of the
hanging sleeve is drawn into one smooth ring, and the cloth above it follows, less and less, over a hand's breadth.
The shapes with the arms forward and out keep their hems;
they are only moved off the arm where it touched them. The file remembers that it was done (`cuffs` in the
garment's head), so running it twice changes nothing.
"""
import heapq,json,os,struct,sys
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__))
REACH=.105                   # how far up the sleeve the cloth follows, in metres of cloth
THICK=.0032                  # the turned-in hem lies this far inside, as in pack.py
MOST=.010                    # deeper in than this is no touch but the fold of the armpit
CLEAR=dict(tee=.006,jacket=.007) # off the arm at least
SHELL,INSIDE=0,1
ramp=lambda v:(lambda c:c*c*(3-2*c))(np.clip(v,0,1))
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)

def views(head,data):
    c,t=head['count'],head['triangles'];at=0;view={}
    for name,kind,shape in [('index','<u2',(t,3)),('joints','u1',(c,4)),('weights','u1',(c,4)),('pattern','<i2',(c,3)),('rim','u1',(c,)),('part','u1',(c,)),('region','u1',(c,)),('flat','<i2',(c,2)),('seam','u1',(c,)),('rest','<i2',(c,3)),('normal','i1',(c,3))]+[
            e for k in head['poses'] for e in ((k,'<i2',(c,3)),(k+' normal','i1',(c,3)))]:
        a=np.frombuffer(data,kind,int(np.prod(shape)),at).reshape(shape);view[name]=a;at+=(a.nbytes+3)//4*4
    return view
def around(angle,values,waves,rounds=30):
    """Smooth values round a ring: a few waves, led by the many points and not by the few that stray."""
    A=np.stack([np.ones_like(angle)]+[f(k*angle) for k in range(1,waves+1) for f in(np.cos,np.sin)],1);w=np.ones(len(angle))
    for _ in range(rounds):
        fit=np.linalg.lstsq(A*w[:,None],values*w[:,None],rcond=None)[0];off=np.linalg.norm(values-A@fit,axis=1);w=1/np.sqrt(1+(off/.004)**2)
    return A@fit

# How the arms are held in each stored shape (export-body.mjs), as turns about x and, outward, z
HELD=dict(rest=(-.05,.14),forward=(np.radians(-88),0),aside=(np.radians(-6),np.radians(84)))
def held(shape,bones,joints,weights):
    """How each point is carried from the bind pose, arms 20.7 cm out, to a man standing with his arms so
    (figure-size.js: the shoulders, and ARM_HANG): only the arms move."""
    ahead,out=HELD[shape];M=np.tile(np.eye(4),(len(bones),1,1))
    for i,b in enumerate(bones):
        for letter,s in(('L',-1),('R',1)):
            if b.split()[-1].startswith(letter+'_') and 'leg' not in b and 'knee' not in b and 'boot' not in b:
                (cz,sz),(cx,sx)=[(np.cos(v),np.sin(v)) for v in(s*out,ahead)];turn=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
                M[i,:3,:3]=turn;M[i,:3,3]=np.array([s*.186,1.5,0])-turn@np.array([s*.207,1.5,0])
    return np.einsum('nk,nkab->nab',weights,M[joints])
carry=lambda M,p:np.einsum('nab,nb->na',M[:,:3,:3],p)+M[:,:3,3]
undo=lambda M,p:np.einsum('nab,nb->na',np.linalg.inv(M[:,:3,:3]),p-M[:,:3,3])

def even(head,data):
    """head: a shirt's entry in the file, data: its bytes. Gives both back, changed."""
    if head.get('cuffs'):return head,data
    data=bytearray(data);view=views(head,data);tri=view['index'].astype(int);x=view['rest']/16000.;pattern=view['pattern']/16000.;part=view['part'];shell=part==SHELL
    # the pieces share their points along the seams
    _,to=np.unique(np.concatenate([np.round(pattern*16000),part[:,None]],1).astype(int),axis=0,return_inverse=True);to=to.ravel();size=to.max()+1
    many=np.bincount(to,minlength=size);mean=lambda a:np.stack([np.bincount(to,a[:,k],size)/many for k in range(a.shape[1])],1)
    X,P=mean(x),mean(pattern);kind=np.zeros(size,int);kind[to]=part;rim=np.full(size,255);np.minimum.at(rim,to,view['rim']);arm=np.zeros(size);arm[to]=view['region']/255.
    faces=to[tri];cloth=faces[(kind[faces]==SHELL).all(1)];links=[set() for _ in range(size)]
    for f in cloth:
        for i in f:links[i]|=set(f)-{i}
    body=json.load(open(os.path.join(HERE,'../../public/assets/obs/milo/body.json')));skin=np.array(body['positions']).reshape(-1,3);out=np.array(body['normals']).reshape(-1,3)
    if head['name']=='jacket':skin=skin+np.array(body['lean']).reshape(-1,3)*1e-5 # (the open shirt is Curtis', the slighter of the two)
    near=(np.array(body['armRegions'])>.3)&(skin[:,1]>1.18)&(skin[:,1]<1.42)
    # All of it is done on the man as he stands: cloth and skin do not hang on the same shares of arm and chest.
    names,J,W=[b['name'] for b in body['bones']],np.array(body['joints']).reshape(-1,4)[near],np.array(body['weights']).reshape(-1,4)[near];bare,way=skin[near],out[near]
    def arms(shape):S=held(shape,names,J,W);return carry(S,bare),unit(np.einsum('nab,nb->na',S[:,:3,:3],way))
    w=np.zeros((size,len(head['bones'])));one=np.zeros(size,int);one[to]=np.arange(len(to));np.add.at(w,(np.arange(size)[:,None],view['joints'][one]),view['weights'][one]/255.)
    cloth_on=lambda shape:held(shape,head['bones'],np.tile(np.arange(len(head['bones'])),(size,1)),w)
    hang=cloth_on('rest');skin,out=arms('rest');X=carry(hang,X);Y=X.copy();poses={k:mean(x+view[k]/16000.) for k in head['poses']};eased={k:p.copy() for k,p in poses.items()}
    def clear(p,by,skin=skin,out=out,level=(1,0,1)):
        """Points of the cloth moved out of the arm, level when it hangs, to `by` off it."""
        d=p[:,None]-skin[None];k=(d**2).sum(-1).argmin(1);off=((p-skin[k])*out[k]).sum(1);return p+unit(out[k]*level)*np.maximum(0,by-off)[:,None]
    for side in(-1,1):
        ring=np.flatnonzero((kind==SHELL)&(rim==0)&(arm>.75)&(X[:,0]*side>0));c=P[ring].mean(0);turn=np.arctan2(P[ring,2]-c[2],(P[ring,0]-c[0])*side)
        o=np.argsort(turn);ring=ring[o];step=np.linalg.norm(P[np.roll(ring,-1)]-P[ring],axis=1);turn=np.r_[0,np.cumsum(step)[:-1]]/step.sum()*2*np.pi
        goal=around(turn,X[ring],2);goal[:,1]=around(turn,X[ring][:,1:2],1)[:,0]
        # nowhere into the arm
        for _ in range(12):goal=clear(goal,CLEAR[head['name']]);goal=.6*goal+.2*(np.roll(goal,1,0)+np.roll(goal,-1,0))
        goal=clear(goal,CLEAR[head['name']])
        far=np.full(size,9.);far[ring]=0;heap=[(0.,i) for i in ring]
        while heap:
            s,i=heapq.heappop(heap)
            if s>far[i] or s>REACH:continue
            for j in links[i]:
                e=s+np.linalg.norm(P[i]-P[j])
                if e<far[j]:far[j]=e;heapq.heappush(heap,(e,j))
        free=np.flatnonzero((far>0)&(far<REACH));fixed=np.zeros(size,bool);fixed[ring]=True;follow=np.zeros((size,3));follow[ring]=goal-X[ring]
        a=np.array([i for i in free for _ in links[i]]);b=np.array([j for i in free for j in links[i]]);n=np.bincount(a,minlength=size)
        for _ in range(500):
            m=np.stack([np.bincount(a,follow[b,k],size) for k in range(3)],1);follow[free]=m[free]/n[free][:,None]
        Z=X+follow
        # The crumple itself, above the hem, is let out where the cloth had to go farthest.
        soft=ramp(np.linalg.norm(follow,axis=1)/.008)*ramp((REACH-far)/.05);soft[ring]=0
        for _ in range(60):
            m=np.stack([np.bincount(a,Z[b,k],size) for k in range(3)],1);Z[free]+=(m[free]/n[free][:,None]-Z[free])*(soft[free]*.5)[:,None]
        # and it lies outside the arm, more loosely the nearer to the hem
        def lay(Z,free,**on):
            for _ in range(6):
                q=clear(Z[free],CLEAR[head['name']]*ramp((REACH-far[free])/.06),**on);push=np.zeros((size,3));push[free]=q-Z[free];m=np.stack([np.bincount(a,push[b,k],size) for k in range(3)],1)
                Z[free]+=np.where(np.linalg.norm(push[free],axis=1)[:,None]>1e-5,push[free],.5*m[free]/np.maximum(n[free],1)[:,None])
        lay(Z,free)
        whole=np.flatnonzero(far<REACH)
        # With the arm up, only where the skin comes through, a few millimetres, and the cloth around goes along.
        for k in poses:
            M=cloth_on(k);skin_,out_=arms(k);p=carry(M,eased[k]);push=np.zeros((size,3));e=clear(p[whole],.003,skin=skin_,out=out_,level=1)-p[whole];long=np.linalg.norm(e,axis=1,keepdims=True);push[whole]=e*np.where(long>MOST,0,1)*ramp((REACH-far[whole])/.04)[:,None]
            for _ in range(24):
                m=np.stack([np.bincount(a,push[b,k_],size) for k_ in range(3)],1)[whole]/np.maximum(n[whole],1)[:,None]
                push[whole]=np.where(np.linalg.norm(m,axis=1,keepdims=True)>np.linalg.norm(push[whole],axis=1,keepdims=True),m,.75*push[whole]+.25*m)
            eased[k][whole]=undo(M,p+push)[whole]
        move=np.linalg.norm(Z-X,axis=1);Y=np.where((move>0)[:,None],Z,Y)
        print('  %s, side %+d: the hem ran over %.1f cm, now over %.1f cm; %d points moved, the farthest %.1f cm'%(head['name'],side,np.ptp(X[ring,1])*100,np.ptp(goal[:,1])*100,(move>1e-4).sum(),move.max()*100))
    def normals(p):
        n=np.cross(p[cloth[:,1]]-p[cloth[:,0]],p[cloth[:,2]]-p[cloth[:,0]]);s=np.zeros((size,3))
        for k in range(3):np.add.at(s,cloth[:,k],n)
        return unit(s)
    X,Y=undo(hang,X),undo(hang,Y);was,now=normals(X),normals(Y);moved=np.linalg.norm(Y-X,axis=1)>1e-5
    # The turned-in hem goes with the cloth it is made of.
    home={tuple(np.round(P[i]*16000).astype(int)):i for i in np.flatnonzero(kind==SHELL)};own=np.array([i if kind[i]==SHELL else home.get(tuple(np.round(P[i]*16000).astype(int)),-1) for i in range(size)])
    new=x.copy();n=view['normal']/127.;m=n.copy()
    for i in range(len(x)):
        g=to[i];h=own[g]
        if h<0 or not moved[h]:continue
        if part[i]==SHELL:new[i]=x[i]+Y[h]-X[h];m[i]=unit(n[i]+now[h]-was[h]);continue
        if part[i]==INSIDE:new[i]=Y[h]-now[h]*THICK;m[i]=-now[h] if n[i]@was[h]<0 else now[h]
    result={'rest':new*16000,'normal':m*127}
    for k in head['poses']:
        went=eased[k]-poses[k];turned=normals(eased[k])-normals(poses[k]);e=np.where((own[to]>=0)[:,None],went[own[to]],0);v=np.where((own[to]>=0)[:,None],turned[own[to]],0)
        v=np.where(((part==INSIDE)&((n*was[own[to]]).sum(1)<0))[:,None],-v,v);result[k]=view[k]-(new-x-e)*16000;result[k+' normal']=np.clip(view[k+' normal']-(m-n-v)*63,-127,127)
        print('   ',k,'moved off the arm by up to %.1f mm, %d points'%(np.linalg.norm(went,axis=1).max()*1000,(np.linalg.norm(went,axis=1)>2e-4).sum()))
    base=np.frombuffer(data,'u1').__array_interface__['data'][0];starts={k:v.__array_interface__['data'][0]-base for k,v in view.items()};kinds={k:v.dtype for k,v in view.items()};view.clear();done=bytearray(bytes(data))
    for k,a in result.items():raw=np.round(a).astype(kinds[k]).tobytes();done[starts[k]:starts[k]+len(raw)]=raw
    return dict(head,cuffs=1),bytes(done)

if __name__=='__main__':
    path=sys.argv[1];raw=open(path,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n];new=[];blob=b''
    for h,e in zip(heads,ends):
        part=raw[8+n+h['bytes']:8+n+e]
        if h['name']!='trousers':h,part=even(h,part)
        new.append(dict(h,bytes=len(blob)));blob+=part
    head=json.dumps(new).encode();head+=b' '*(-len(head)%4);open(path,'wb').write(b'CLTH'+struct.pack('<I',len(head))+head+blob);print('written',path,os.path.getsize(path))
