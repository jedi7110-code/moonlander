"""Give the T-shirt more points where it bends most: shoulders, armholes, sleeves.

  Blender -b --factory-startup --python studies/clothes/finer.py -- public/assets/obs/milo/clothes.bin

The shirts were draped with threads of 1.5 cm. With an arm raised high that is too coarse: the shoulder showed as a line with
corners (seen by the user, 2026-12-28). Here every thread there is halved, and the new points lie on the curve through the old
ones, in every stored shape. No old point moves. The file remembers that it was done (`finer` in the garment's head).
"""
import json,os,struct,sys
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,unit
SHELL,INSIDE,RIB=0,1,2

def finer(head,data):
    """head: the T-shirt's entry in the file, data: its bytes. Gives both back, changed."""
    if head.get('finer'):return head,data
    v=views(head,data);tri=v['index'].astype(int);c=head['count'];P=v['pattern']/16000.;part=v['part']
    fine=(np.abs(P[:,0])>.085)&(P[:,1]>1.275)&((part==SHELL)|(np.abs(P[:,0])>.17)) # (the collar keeps its points)
    # Threads are halved by place: both sides of a seam, and the hem with the cloth it is turned in from.
    _,at=np.unique(v['pattern'].astype(int),axis=0,return_inverse=True);at=at.ravel();ok=np.zeros(at.max()+1,bool);ok[at]=True
    np.logical_and.at(ok,at,fine)
    new={};made=[];out=[]
    def middle(a,b):
        k=(min(a,b),max(a,b))
        if k not in new:new[k]=c+len(made);made.append(k)
        return new[k]
    halve=lambda a,b:ok[at[a]] and ok[at[b]]
    x=v['rest']/16000.
    for t in tri:
        m=[halve(t[k],t[(k+1)%3]) for k in range(3)];n=sum(m)
        if n==0:out.append(t);continue
        q=[middle(t[k],t[(k+1)%3]) if m[k] else None for k in range(3)]
        if n==3:out+=[(t[0],q[0],q[2]),(q[0],t[1],q[1]),(q[2],q[1],t[2]),(q[0],q[1],q[2])]
        elif n==1:
            k=m.index(True);a,b,d=t[k],t[(k+1)%3],t[(k+2)%3];out+=[(a,q[k],d),(q[k],b,d)]
        else:
            k=m.index(False);a,b,d=t[k],t[(k+1)%3],t[(k+2)%3];p,r=q[(k+1)%3],q[(k+2)%3] # (b-d and d-a are halved)
            out+=[(d,r,p)]+([(a,b,p),(a,p,r)] if np.linalg.norm(x[a]-x[p])<np.linalg.norm(x[b]-x[r]) else [(a,b,r),(b,p,r)])
    E=np.array(made);a,b=E.T
    def curved(p,n):
        """The middle of a thread on the curve that leaves both its ends along the cloth."""
        d=p[b]-p[a];ta=d-n[a]*(d*n[a]).sum(1,keepdims=True);tb=d-n[b]*(d*n[b]).sum(1,keepdims=True);bow=(ta-tb)/8;l=np.linalg.norm(bow,axis=1,keepdims=True);most=(.12*(part[a]==SHELL)*(part[b]==SHELL))[:,None]*np.linalg.norm(d,axis=1,keepdims=True) # (the turned-in hem stays flat: bowed out, it came through the sleeve)
        return (p[a]+p[b])/2+bow*np.minimum(1,most/np.maximum(l,1e-9))
    raw={'rest':x,'normal':v['normal']/127.};N=unit(raw['normal']);mid=curved(x,N);res={}
    far=np.linalg.norm(mid-(x[a]+x[b])/2,axis=1);print('  %d threads halved, the new points %.1f mm off the straight line at most'%(len(E),far.max()*1000))
    add=lambda k,y,kind,scale:res.__setitem__(k,np.concatenate([v[k],np.clip(np.round(y*scale),np.iinfo(kind).min,np.iinfo(kind).max).astype(kind)]))
    add('rest',mid,'<i2',16000);add('normal',unit(N[a]+N[b]),'i1',127)
    for k in head['poses']:
        s=v[k]/16000.;t=v[k+' normal']/63.;q=curved(x+s,unit(raw['normal']+t));add(k,q-mid,'<i2',16000);add(k+' normal',unit(unit(raw['normal'][a]+t[a])+unit(raw['normal'][b]+t[b]))-unit(N[a]+N[b]),'i1',63)
    # bones: the four that carry the two ends most
    w=np.zeros((len(E),len(head['bones'])));W=v['weights']/255.;J=v['joints']
    for e in(a,b):np.add.at(w,(np.arange(len(E))[:,None],J[e]),W[e]/2)
    top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw/=tw.sum(1,keepdims=True);quant=np.round(tw*255).astype(int);quant[:,0]+=255-quant.sum(1);res['joints']=np.concatenate([J,np.where(tw>0,top,top[:,:1]).astype('u1')]);res['weights']=np.concatenate([v['weights'],quant.astype('u1')])
    for k in('pattern','rim','region','flat','seam'):m=(v[k][a].astype(float)+v[k][b])/2;res[k]=np.concatenate([v[k],np.round(m).astype(v[k].dtype)])
    res['part']=np.concatenate([part,np.minimum(part[a],part[b])]) # (a triangle of the hem's edge joins the two)
    res['index']=np.array(out).astype('<u2');order=['index','joints','weights','pattern','rim','part','region','flat','seam','rest','normal']+[e for k in head['poses'] for e in(k,k+' normal')]
    head=dict(head,count=c+len(E),triangles=len(out),finer=1);blob=b''
    for k in order:r=res[k].tobytes();blob+=r+b'\0'*(-len(r)%4)
    print('  points %d -> %d, triangles %d -> %d'%(c,head['count'],len(tri),len(out)));return head,blob

def rewrite(path,name,change):
    raw=open(path,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n];new=[];blob=b''
    for h,e in zip(heads,ends):
        part=raw[8+n+h['bytes']:8+n+e]
        if h['name']==name:h,part=change(h,part)
        new.append(dict(h,bytes=len(blob)));blob+=part
    head=json.dumps(new).encode();head+=b' '*(-len(head)%4);open(path,'wb').write(b'CLTH'+struct.pack('<I',len(head))+head+blob);print('written',path,os.path.getsize(path))
if __name__=='__main__':rewrite(sys.argv[sys.argv.index('--')+1],'tee',finer)
